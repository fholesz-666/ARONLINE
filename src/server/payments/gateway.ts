/**
 * Rozhraní platební brány. Implementace: Comgate (testovací i ostrý režim) a Mock (jen vývoj a testy).
 *
 * Stavy plateb jsou sjednocené: CREATED (založená / čeká – Comgate PENDING), PAID, CANCELED,
 * AUTHORIZED (předautorizace – v aplikaci se nepoužívá) a REFUNDED / PARTIALLY_REFUNDED
 * (vrácení provádí aplikace sama přes API brány; Comgate stav platby po vrácení nemění).
 */
export type PaymentState = "CREATED" | "PAID" | "CANCELED" | "AUTHORIZED" | "REFUNDED" | "PARTIALLY_REFUNDED";

/** Identifikátor platby u brány (Comgate „transId“, např. AB12-CD34-EF56). */
export const PAYMENT_ID_RE = /^[A-Za-z0-9-]{4,64}$/;

export interface CreatePaymentParams {
  /** Číslo objednávky – u Comgate parametr refId. */
  orderNumber: string;
  amountHaler: number;
  /** Krátký popis produktu (Comgate „label“, 1–16 znaků). */
  label: string;
  payerEmail: string;
  /** Jméno plátce (Comgate „fullName“ – povinné). */
  payerName: string;
  /** Adresa návratu z brány (Comgate doplní ${id} a ${refId}). */
  returnUrl: string;
  /** Adresa pro předání výsledku na pozadí (push notifikace). */
  notifyUrl: string;
  /** Založit opakovanou platbu – aplikace ji teď nepoužívá (měsíční přístup se sám neobnovuje). */
  initRecurring?: boolean;
}

export interface CreatedPayment {
  id: string;
  gwUrl: string;
  state: PaymentState;
}

export interface PaymentStatus {
  id: string;
  state: PaymentState;
  amountHaler: number;
  currency: string;
  orderNumber: string;
  /** Testovací platba (Comgate „test“). */
  test?: boolean;
  raw: unknown;
}

export interface RecurringChargeParams {
  /** transId první platby založené s initRecurring. */
  initRecurringId: string;
  orderNumber: string;
  amountHaler: number;
  label: string;
}

export interface PaymentGateway {
  provider: "COMGATE" | "MOCK";
  createPayment(p: CreatePaymentParams): Promise<CreatedPayment>;
  getStatus(id: string): Promise<PaymentStatus>;
  /** Další platba předplatného (strhává obchodník – Comgate /recurring). Vrací novou platbu. */
  chargeRecurring(p: RecurringChargeParams): Promise<{ id: string; state: PaymentState }>;
  /** Vrácení (části) zaplacené platby. */
  refund(id: string, amountHaler: number, refId?: string): Promise<void>;
}

export class GatewayError extends Error {
  constructor(
    message: string,
    public status?: number,
    /** Kód chyby brány (Comgate „code“). */
    public code?: number,
  ) {
    super(message);
    this.name = "GatewayError";
  }
}

/** Krátký popis platby do 16 znaků (Comgate „label“). */
export function shortLabel(name: string): string {
  const s = name.replace(/\s+/g, " ").trim().slice(0, 16).trim();
  return s || "ARONLINE";
}
