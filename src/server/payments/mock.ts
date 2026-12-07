/**
 * Simulovaná platební brána – POUZE pro vývoj a automatické testy (PAYMENTS_MODE=mock).
 * Chová se jako Comgate: identifikátory ve tvaru XXXX-XXXX-XXXX, opakované platby strhává obchodník
 * (chargeRecurring), vrácení platby stav platby nemění.
 * V produkci ji konfigurace nedovolí zapnout (viz src/server/config.ts).
 */
import { randomInt } from "node:crypto";
import { GatewayError, type CreatePaymentParams, type CreatedPayment, type PaymentGateway, type PaymentState, type PaymentStatus, type RecurringChargeParams } from "./gateway";

interface MockPayment {
  id: string;
  state: PaymentState;
  amountHaler: number;
  orderNumber: string;
  label: string;
  initRecurring: boolean;
  parentId?: string;
  refundedHaler: number;
  returnUrl: string;
  notifyUrl: string;
}

const g = globalThis as unknown as { __mockPayments?: Map<string, MockPayment>; __mockNextRecurring?: PaymentState | "ERROR" };
const store = (g.__mockPayments ??= new Map());

const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ0123456789";
function transId() {
  const part = () => Array.from({ length: 4 }, () => ALPHABET[randomInt(0, ALPHABET.length)]).join("");
  return `${part()}-${part()}-${part()}`;
}

export class MockGateway implements PaymentGateway {
  provider = "MOCK" as const;
  constructor(private readonly appUrl: string) {}

  async createPayment(p: CreatePaymentParams): Promise<CreatedPayment> {
    const id = transId();
    store.set(id, {
      id,
      state: "CREATED",
      amountHaler: p.amountHaler,
      orderNumber: p.orderNumber,
      label: p.label,
      initRecurring: !!p.initRecurring,
      refundedHaler: 0,
      returnUrl: p.returnUrl,
      notifyUrl: p.notifyUrl,
    });
    return { id, gwUrl: `${this.appUrl}/platba/mock-brana?id=${id}`, state: "CREATED" };
  }

  async getStatus(id: string): Promise<PaymentStatus> {
    const p = store.get(id);
    if (!p) throw new GatewayError("Platba neexistuje", 404);
    return { id: p.id, state: p.state, amountHaler: p.amountHaler, currency: "CZK", orderNumber: p.orderNumber, test: true, raw: { ...p, mock: true } };
  }

  async chargeRecurring(r: RecurringChargeParams): Promise<{ id: string; state: PaymentState }> {
    const parent = store.get(r.initRecurringId);
    if (!parent || !parent.initRecurring || parent.state !== "PAID") throw new GatewayError("Opakovaná platba není založena", 400, 1400);
    const next = g.__mockNextRecurring ?? "PAID";
    if (next === "ERROR") throw new GatewayError("Platbu se nepodařilo strhnout (simulace)", 400, 1400);
    const id = transId();
    store.set(id, {
      id,
      state: next,
      amountHaler: r.amountHaler,
      orderNumber: r.orderNumber,
      label: r.label,
      initRecurring: false,
      parentId: parent.id,
      refundedHaler: 0,
      returnUrl: parent.returnUrl,
      notifyUrl: parent.notifyUrl,
    });
    return { id, state: next };
  }

  async refund(id: string, amountHaler: number): Promise<void> {
    const p = store.get(id);
    if (!p) throw new GatewayError("Platba neexistuje", 404);
    if (p.state !== "PAID") throw new GatewayError("Vrátit lze jen zaplacenou platbu", 400, 1400);
    if (p.refundedHaler + amountHaler > p.amountHaler) throw new GatewayError("Částka převyšuje platbu", 400, 1400);
    p.refundedHaler += amountHaler; // jako u Comgate: stav platby zůstává PAID
  }

  /* --- Ovládání simulace (testy, stránka /platba/mock-brana) --- */

  static get(id: string) {
    return store.get(id);
  }

  static setState(id: string, state: "PAID" | "CANCELED" | "CREATED") {
    const p = store.get(id);
    if (!p) throw new GatewayError("Platba neexistuje", 404);
    p.state = state;
    return p;
  }

  /** Výsledek příštího stržení opakované platby (testy). */
  static setNextRecurring(state: PaymentState | "ERROR" | null) {
    g.__mockNextRecurring = state ?? undefined;
  }
}
