/**
 * Klient platební brány Comgate – REST API v2.0 (https://apidoc.comgate.cz/api/rest/).
 *
 * - Autentizace: hlavička „Authorization: Basic base64(merchant:secret)“, tělo JSON.
 * - Volání musí jít ze serveru z IP adresy povolené v Klientském portálu (Propojení obchodu → IP adresy).
 * - Push notifikace (URL pro předání výsledku) obsahuje merchant a secret – ověřujeme je, ale stav platby
 *   se vždy zjišťuje dotazem GET /v2.0/payment/transId/{transId}.json (doporučení Comgate).
 * - Opakované platby: první platba s initRecurring=true, další strhává obchodník přes POST /v2.0/recurring.json.
 * - Klíče se čtou pouze ze serverových proměnných prostředí.
 */
import { timingSafeEqual } from "node:crypto";
import {
  GatewayError,
  PAYMENT_ID_RE,
  type CreatePaymentParams,
  type CreatedPayment,
  type PaymentGateway,
  type PaymentState,
  type PaymentStatus,
  type RecurringChargeParams,
} from "./gateway";

export interface ComgateConfig {
  merchant: string;
  secret: string;
  /** Testovací platby (parametr test=true) – režim PAYMENTS_MODE=sandbox. */
  test: boolean;
  /** Platební metody (parametr method), výchozí ALL = výběr plátce ze zapnutých metod. */
  methods?: string;
  /** Pro testy lze podstrčit vlastní fetch. */
  fetchImpl?: typeof fetch;
  baseUrl?: string;
}

export const COMGATE_BASE = "https://payments.comgate.cz/v2.0";

interface ComgateResponse {
  code?: number | string;
  message?: string;
}

/** Comgate stav → sjednocený stav aplikace. */
export function mapComgateState(s: string | undefined): PaymentState {
  switch ((s ?? "").toUpperCase()) {
    case "PAID":
      return "PAID";
    case "CANCELLED":
    case "CANCELED":
      return "CANCELED";
    case "AUTHORIZED":
      return "AUTHORIZED";
    default:
      return "CREATED"; // PENDING
  }
}

const bool = (v: unknown) => v === true || v === "true" || v === 1 || v === "1";

export class ComgateGateway implements PaymentGateway {
  provider = "COMGATE" as const;
  private readonly fetch: typeof fetch;
  private readonly base: string;

  constructor(private readonly cfg: ComgateConfig) {
    this.fetch = cfg.fetchImpl ?? fetch;
    this.base = cfg.baseUrl ?? COMGATE_BASE;
  }

  private get auth() {
    return `Basic ${Buffer.from(`${this.cfg.merchant}:${this.cfg.secret}`).toString("base64")}`;
  }

  private async call<T extends ComgateResponse>(method: "GET" | "POST" | "DELETE", path: string, body?: Record<string, unknown>): Promise<T> {
    let res: Response;
    try {
      res = await this.fetch(`${this.base}${path}`, {
        method,
        headers: {
          Accept: "application/json",
          Authorization: this.auth,
          ...(body ? { "Content-Type": "application/json" } : {}),
        },
        body: body ? JSON.stringify(body) : undefined,
        signal: AbortSignal.timeout(20_000),
      });
    } catch (e) {
      throw new GatewayError(`Comgate ${method} ${safePath(path)} – brána nedostupná (${e instanceof Error ? e.name : "chyba"})`);
    }
    let data: T | null = null;
    try {
      data = (await res.json()) as T;
    } catch {
      /* tělo není JSON */
    }
    const code = data?.code != null ? Number(data.code) : res.ok ? 0 : undefined;
    if (!res.ok || code !== 0) {
      // zpráva brány neobsahuje citlivé údaje; heslo ani tělo požadavku nelogujeme
      const msg = data?.message ? String(data.message).slice(0, 200) : "";
      throw new GatewayError(`Comgate ${method} ${safePath(path)} selhal (HTTP ${res.status}, code ${code ?? "?"}) ${msg}`.trim(), res.status, code);
    }
    return data as T;
  }

  async createPayment(p: CreatePaymentParams): Promise<CreatedPayment> {
    const body: Record<string, unknown> = {
      test: this.cfg.test,
      price: p.amountHaler,
      curr: "CZK",
      label: p.label.slice(0, 16),
      refId: p.orderNumber,
      method: p.initRecurring ? "CARD_ALL" : (this.cfg.methods ?? "ALL"),
      email: p.payerEmail,
      fullName: (p.payerName || p.payerEmail).slice(0, 100),
      country: "CZ",
      lang: "cs",
      category: "OTHER",
      delivery: "ELECTRONIC_DELIVERY",
      url_paid: p.returnUrl,
      url_cancelled: p.returnUrl,
      url_pending: p.returnUrl,
    };
    if (p.initRecurring) body.initRecurring = true;
    const d = await this.call<ComgateResponse & { transId?: string; redirect?: string }>("POST", "/payment.json", body);
    if (!d.transId || !d.redirect || !PAYMENT_ID_RE.test(d.transId)) throw new GatewayError("Comgate nevrátil identifikátor platby.");
    return { id: d.transId, gwUrl: d.redirect, state: "CREATED" };
  }

  async getStatus(id: string): Promise<PaymentStatus> {
    if (!PAYMENT_ID_RE.test(id)) throw new GatewayError("Neplatné ID platby");
    const d = await this.call<
      ComgateResponse & { transId?: string; status?: string; price?: number | string; curr?: string; refId?: string; test?: boolean | string }
    >("GET", `/payment/transId/${encodeURIComponent(id)}.json`);
    return {
      id: d.transId ?? id,
      state: mapComgateState(d.status),
      amountHaler: Number(d.price),
      currency: d.curr ?? "",
      orderNumber: d.refId ?? "",
      test: bool(d.test),
      raw: d,
    };
  }

  async chargeRecurring(p: RecurringChargeParams): Promise<{ id: string; state: PaymentState }> {
    if (!PAYMENT_ID_RE.test(p.initRecurringId)) throw new GatewayError("Neplatné ID platby");
    const d = await this.call<ComgateResponse & { transId?: string }>("POST", "/recurring.json", {
      test: this.cfg.test,
      price: p.amountHaler,
      curr: "CZK",
      label: p.label.slice(0, 16),
      refId: p.orderNumber,
      initRecurringId: p.initRecurringId,
    });
    if (!d.transId || !PAYMENT_ID_RE.test(d.transId)) throw new GatewayError("Comgate nevrátil identifikátor opakované platby.");
    return { id: d.transId, state: "CREATED" };
  }

  async refund(id: string, amountHaler: number, refId?: string): Promise<void> {
    if (!PAYMENT_ID_RE.test(id)) throw new GatewayError("Neplatné ID platby");
    await this.call("POST", "/refund.json", { transId: id, amount: amountHaler, test: this.cfg.test, ...(refId ? { refId } : {}) });
  }

  /** Ověří, že push notifikace pochází od Comgate pro náš obchod (merchant + secret). */
  verifyNotification(f: { merchant?: unknown; secret?: unknown }): boolean {
    return typeof f.merchant === "string" && typeof f.secret === "string" && f.merchant === this.cfg.merchant && safeEqual(f.secret, this.cfg.secret);
  }
}

function safeEqual(a: string, b: string): boolean {
  const ab = Buffer.from(a);
  const bb = Buffer.from(b);
  return ab.length === bb.length && timingSafeEqual(ab, bb);
}

function safePath(path: string) {
  return path.replace(/transId\/[^/.]+/, "transId/{id}");
}
