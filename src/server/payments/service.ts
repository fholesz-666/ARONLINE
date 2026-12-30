/**
 * Objednávky a zpracování plateb.
 *
 * Bezpečnostní zásady:
 * - Kredit / měsíční přístup se aplikuje POUZE po stavu PAID zjištěném dotazem na API brány.
 * - Notifikace i návrat z brány jen spouští `syncPayment` – samy nic nepřipisují.
 * - Řádek platby se zamyká (SELECT … FOR UPDATE) a `fulfilledAt` + unikátní klíče v kreditní
 *   knize brání dvojímu připsání při souběžných nebo opakovaných notifikacích.
 * - Kontroluje se shoda částky, měny a čísla objednávky (Comgate refId); v ostrém režimu se odmítnou testovací platby.
 * - Měsíční přístup (typ SUBSCRIPTION) je jednorázová platba na jedno období. Sám se neobnovuje, další nákup
 *   naváže na konec běžícího období. Před koncem přijde upozornění (`remindExpiringAccess`, plánovaná úloha).
 */
import { randomInt } from "node:crypto";
import { GUEST_EMAIL_DOMAIN } from "../services/auth";
import { and, desc, eq, gt, gte, isNull, lte, ne, sql } from "drizzle-orm";
import { audit } from "../audit";
import { getConfig } from "../config";
import { getDb, type Tx } from "../db";
import { renderInvoicePdf } from "../documents/invoice-pdf";
import { VV_PRODUCT_CODE } from "@/config/pricing";
import { creditLedger, invoices, orders, paymentEvents, payments, projects, projectUnlocks, subscriptions, users, vvProtocols } from "../db/schema";
import { WITHDRAWAL_PATH } from "@/config/legal";
import { badRequest, conflict, forbidden, notFound } from "../http";
import { errorMeta, log } from "../log";
import { mails, sendMail } from "../mail";
import { commerceAllowed, getProduct, getUnlock, grantCredits, unlockProjectTx } from "../services/billing";
import { billingSnapshot, invoiceFileName, issueInvoiceTx, type InvoiceParty } from "../services/invoices";
import { getSettings } from "../services/settings";
import { requireProjectAccess } from "../services/workspace";
import { ComgateGateway } from "./comgate";
import { GatewayError, shortLabel, type PaymentGateway, type PaymentStatus } from "./gateway";
import { MockGateway } from "./mock";

let gatewayOverride: PaymentGateway | null = null;
let comgateSingleton: ComgateGateway | null = null;

/** Pro testy: podstrčení brány. */
export function setGatewayForTests(g: PaymentGateway | null) {
  gatewayOverride = g;
}

export function getGateway(): PaymentGateway {
  if (gatewayOverride) return gatewayOverride;
  const c = getConfig();
  if (c.PAYMENTS_MODE === "mock") return new MockGateway(c.APP_URL);
  return getComgate();
}

/** Klient Comgate (i pro ověření push notifikací). */
export function getComgate(): ComgateGateway {
  const c = getConfig();
  if (!c.comgateConfigured) throw new GatewayError("Platební brána Comgate není nakonfigurována.");
  comgateSingleton ??= new ComgateGateway({
    merchant: c.COMGATE_MERCHANT!,
    secret: c.COMGATE_SECRET!,
    test: c.PAYMENTS_MODE !== "production",
    methods: c.COMGATE_METHODS,
  });
  return comgateSingleton;
}

/**
 * Jsou platby kartou dostupné? Protokol VV (`productCode` = VV_PREMIUM) nezávisí na ověření
 * výpočetního jádra analýzy rizika, proto se u něj tato podmínka nekontroluje.
 */
export function paymentsAvailable(productCode?: string): { available: boolean; reason?: string } {
  const gate = productCode === VV_PRODUCT_CODE ? { allowed: true as const, reason: undefined } : commerceAllowed();
  if (!gate.allowed) return { available: false, reason: gate.reason };
  const c = getConfig();
  if (c.PAYMENTS_MODE !== "mock" && !c.comgateConfigured) {
    return { available: false, reason: "Platební brána zatím není nakonfigurována." };
  }
  return { available: true };
}

function orderNumber(): string {
  const d = new Date();
  const ymd = `${d.getUTCFullYear()}${String(d.getUTCMonth() + 1).padStart(2, "0")}${String(d.getUTCDate()).padStart(2, "0")}`;
  return `AR${ymd}-${String(randomInt(0, 1_000_000)).padStart(6, "0")}`;
}

function addMonths(date: Date, months: number): Date {
  const d = new Date(date);
  const day = d.getUTCDate();
  d.setUTCMonth(d.getUTCMonth() + months);
  if (d.getUTCDate() < day) d.setUTCDate(0); // konec měsíce
  return d;
}

/** Testovací platba (režim sandbox) – nevystavuje se k ní daňový doklad z ostré číselné řady. */
const isTestCardPayment = (p: { provider: string }) => p.provider === "COMGATE" && getConfig().PAYMENTS_MODE === "sandbox";

export interface CreateOrderInput {
  workspaceId: string;
  userId: string;
  userEmail: string;
  emailVerified: boolean;
  /** Host bez registrace – smí koupit jen jednorázovou analýzu ke konkrétnímu projektu. */
  isGuest?: boolean;
  productCode: string;
  projectId?: string | null;
  /** Protokol o určení vnějších vlivů (jen u produktu VV_PREMIUM) */
  vvProtocolId?: string | null;
}

/** Jediný produkt analýzy rizika dostupný bez registrace. */
export const GUEST_PRODUCT_CODE = "SINGLE";

/** Společné kontroly objednávky (karta i převod). */
async function validateOrder(input: CreateOrderInput) {
  if (input.productCode === VV_PRODUCT_CODE || input.vvProtocolId) {
    return validateVvOrder(input);
  }
  if (input.isGuest) {
    if (input.productCode !== GUEST_PRODUCT_CODE) {
      throw forbidden("Balíčky a měsíční přístup vyžadují registraci. Jako host lze zakoupit jen jednorázovou analýzu.");
    }
    if (!input.projectId) throw badRequest("Jednorázová analýza se kupuje ke konkrétnímu projektu.");
    if (!input.userEmail || input.userEmail.endsWith("@" + GUEST_EMAIL_DOMAIN)) {
      throw badRequest("Zadejte e-mail pro doklad o platbě.", [{ path: "email", message: "Zadejte e-mail" }]);
    }
  } else if (!input.emailVerified) {
    throw forbidden("Před platbou prosím potvrďte svůj e-mail (odkaz v registračním e-mailu).");
  }
  const product = await getProduct(input.productCode);
  if (!product || !product.active) throw notFound("Produkt není dostupný.");
  if (product.type === "SUBSCRIPTION") {
    if (input.projectId) throw badRequest("Měsíční přístup se nekupuje k projektu.");
    // stejný tarif lze prodloužit kdykoli předem; jiný až po skončení zaplaceného období
    const other = await getDb().query.subscriptions.findFirst({
      where: and(
        eq(subscriptions.workspaceId, input.workspaceId),
        eq(subscriptions.status, "ACTIVE"),
        gt(subscriptions.currentPeriodEnd, new Date()),
        ne(subscriptions.productCode, product.code),
      ),
      orderBy: (t, o) => [o.desc(t.currentPeriodEnd)],
    });
    if (other) {
      throw conflict(`Máte zaplacený jiný tarif do ${other.currentPeriodEnd!.toLocaleDateString("cs-CZ")}. Tento můžete koupit po jeho skončení.`);
    }
  }
  if (input.projectId) {
    const project = await requireProjectAccess(input.userId, input.workspaceId, input.projectId);
    if (project.giftedAt) throw conflict("Tuto analýzu máte zdarma. Odemkněte ji v posledním kroku, platit nemusíte.");
    if (await getUnlock(input.projectId)) throw conflict("Projekt je již odemčen.");
  }
  return product;
}

/** Placená verze protokolu VV – kupuje se vždy ke konkrétnímu protokolu, i bez registrace. */
async function validateVvOrder(input: CreateOrderInput) {
  if (input.productCode !== VV_PRODUCT_CODE || !input.vvProtocolId) {
    throw badRequest("Placená verze protokolu se kupuje ke konkrétnímu protokolu.");
  }
  if (input.projectId) throw badRequest("Objednávka protokolu nesmí být vázána na projekt analýzy.");
  if (!input.userEmail || input.userEmail.endsWith("@" + GUEST_EMAIL_DOMAIN)) {
    throw badRequest("Zadejte e-mail pro doklad o platbě.", [{ path: "email", message: "Zadejte e-mail" }]);
  }
  const protocol = await getDb().query.vvProtocols.findFirst({
    where: eq(vvProtocols.id, input.vvProtocolId),
    columns: { id: true, premiumAt: true },
  });
  if (!protocol) throw notFound("Protokol nebyl nalezen.");
  if (protocol.premiumAt) throw conflict("Protokol už je v placené verzi.");
  const product = await getProduct(VV_PRODUCT_CODE);
  if (!product || !product.active) throw notFound("Placená verze protokolu není dostupná.");
  return product;
}

function productSnapshot(product: NonNullable<Awaited<ReturnType<typeof getProduct>>>) {
  return {
    code: product.code,
    name: product.name,
    type: product.type,
    priceHaler: product.priceHaler,
    credits: product.credits,
    periodMonths: product.periodMonths,
    unlocksPerPeriod: product.unlocksPerPeriod,
    maxMembers: product.maxMembers,
  };
}

export async function createOrder(input: CreateOrderInput): Promise<{ orderId: string; gwUrl: string }> {
  const avail = paymentsAvailable(input.productCode);
  if (!avail.available) throw forbidden(avail.reason);
  const product = await validateOrder(input);
  const c = getConfig();
  const db = getDb();
  const [order] = await db
    .insert(orders)
    .values({
      number: orderNumber(),
      workspaceId: input.workspaceId,
      userId: input.userId,
      productCode: product.code,
      productSnapshot: productSnapshot(product),
      amountHaler: product.priceHaler,
      projectId: input.projectId ?? null,
      vvProtocolId: input.vvProtocolId ?? null,
      paymentMethod: "CARD",
      billing: await billingSnapshot(input.workspaceId, input.userId, input.userEmail),
    })
    .returning();

  const gw = getGateway();
  try {
    const billing = order.billing as InvoiceParty | null;
    const created = await gw.createPayment({
      orderNumber: order.number,
      amountHaler: order.amountHaler,
      label: shortLabel(product.name),
      payerEmail: billing?.email || input.userEmail,
      payerName: billing?.name || billing?.company || input.userEmail,
      // Comgate za ${id} a ${refId} dosadí identifikátor platby a číslo objednávky
      returnUrl: `${c.APP_URL}/platba/navrat?id=\${id}&refId=\${refId}`,
      notifyUrl: `${c.APP_URL}/api/payments/notify`,
    });
    await db.insert(payments).values({
      orderId: order.id,
      provider: gw.provider,
      providerPaymentId: created.id,
      state: created.state,
      amountHaler: order.amountHaler,
    });
    await audit("order.create", { userId: input.userId, workspaceId: input.workspaceId, meta: { order: order.number, product: product.code } });
    return { orderId: order.id, gwUrl: created.gwUrl };
  } catch (e) {
    await db.update(orders).set({ status: "FAILED" }).where(eq(orders.id, order.id));
    log.error("payment_create_failed", { order: order.number, ...errorMeta(e) });
    throw new GatewayError("Platbu se nepodařilo založit. Zkuste to prosím později.");
  }
}

/* ------------------------------------------------------------------ */
/* Platba bankovním převodem                                          */
/* ------------------------------------------------------------------ */

/** Je platba převodem k dispozici? (nezávisí na platební bráně) */
export async function bankTransferAvailable(): Promise<{ available: boolean; reason?: string }> {
  const gate = commerceAllowed();
  if (!gate.allowed) return { available: false, reason: gate.reason };
  const s = await getSettings();
  if (!s.bank.enabled) return { available: false, reason: "Platba převodem není zapnutá." };
  if (!s.bank.accountValid) return { available: false, reason: "Číslo účtu pro platbu převodem není nastaveno." };
  return { available: true };
}

/** Variabilní symbol: 10 číslic (RR + 8 náhodných), unikátní. */
function variableSymbol(): string {
  const yy = String(new Date().getUTCFullYear() % 100).padStart(2, "0");
  return `${yy}${String(randomInt(0, 100_000_000)).padStart(8, "0")}`;
}

/**
 * Objednávka s úhradou převodem. Kredit / odemčení se připíše až po potvrzení přijetí platby správcem.
 */
export async function createBankOrder(input: CreateOrderInput): Promise<{ orderId: string }> {
  if (input.productCode === VV_PRODUCT_CODE || input.vvProtocolId) {
    throw badRequest("Placenou verzi protokolu lze zaplatit jen kartou přes platební bránu.");
  }
  const avail = await bankTransferAvailable();
  if (!avail.available) throw forbidden(avail.reason);
  const product = await validateOrder(input);
  const settings = await getSettings();
  const db = getDb();
  let order: typeof orders.$inferSelect | undefined;
  for (let attempt = 0; attempt < 5 && !order; attempt++) {
    const rows = await db
      .insert(orders)
      .values({
        number: orderNumber(),
        workspaceId: input.workspaceId,
        userId: input.userId,
        productCode: product.code,
        productSnapshot: productSnapshot(product),
        amountHaler: product.priceHaler,
        projectId: input.projectId ?? null,
        paymentMethod: "BANK",
        variableSymbol: variableSymbol(),
        billing: await billingSnapshot(input.workspaceId, input.userId, input.userEmail),
      })
      .onConflictDoNothing()
      .returning();
    order = rows[0];
  }
  if (!order) throw conflict("Objednávku se nepodařilo založit, zkuste to prosím znovu.");
  await audit("order.create", { userId: input.userId, workspaceId: input.workspaceId, meta: { order: order.number, product: product.code, method: "BANK" } });
  const c = getConfig();
  const due = new Date(Date.now() + settings.bank.dueDays * 86_400_000);
  await sendMail(
    mails.bankTransferInstructions(input.userEmail, {
      orderNumber: order.number,
      productName: product.name,
      amount: `${(order.amountHaler / 100).toLocaleString("cs-CZ")} Kč`,
      account: settings.bank.account,
      iban: settings.bank.iban,
      vs: order.variableSymbol!,
      due: due.toLocaleDateString("cs-CZ"),
      link: `${c.APP_URL}/app/objednavky/${order.id}`,
    }),
  );
  return { orderId: order.id };
}

/**
 * Správce potvrdí přijetí platby převodem → připíše kredit / odemkne projekt a vystaví doklad.
 * Idempotentní: u již zaplacené objednávky nic neprovede.
 */
export async function confirmBankPayment(orderId: string, adminUserId: string, paidAt = new Date()) {
  const db = getDb();
  const result = await db.transaction(async (tx) => {
    const [order] = await tx.select().from(orders).where(eq(orders.id, orderId)).for("update").limit(1);
    if (!order) throw notFound("Objednávka nebyla nalezena.");
    if (order.paymentMethod !== "BANK") throw badRequest("Objednávka není hrazena převodem.");
    if (order.status === "PAID") return { order, fulfilment: null };
    if (order.status !== "PENDING" && order.status !== "CANCELED") throw conflict("Objednávku v tomto stavu nelze potvrdit.");
    const [payment] = await tx
      .insert(payments)
      .values({
        orderId: order.id,
        provider: "BANK",
        providerPaymentId: `bank:${order.number}`,
        state: "PAID",
        amountHaler: order.amountHaler,
      })
      .returning();
    const fulfilment = await fulfil(tx, payment, order);
    await tx.update(payments).set({ fulfilledAt: new Date() }).where(eq(payments.id, payment.id));
    await tx.update(orders).set({ paidAt }).where(eq(orders.id, order.id));
    await audit("admin.bank_payment_confirmed", { userId: adminUserId, workspaceId: order.workspaceId, meta: { order: order.number } }, tx);
    return { order, fulfilment };
  });
  if (result.fulfilment) await notifyPaid(result.order, result.fulfilment);
  return { alreadyPaid: result.fulfilment == null };
}

/** Zrušení nezaplacené objednávky (správce nebo zákazník). */
export async function cancelPendingOrder(orderId: string, actor: { userId: string; workspaceId?: string; isAdmin: boolean }) {
  const db = getDb();
  const order = await db.query.orders.findFirst({ where: eq(orders.id, orderId) });
  if (!order || (!actor.isAdmin && order.workspaceId !== actor.workspaceId)) throw notFound("Objednávka nebyla nalezena.");
  if (order.status !== "PENDING") throw conflict("Zrušit lze jen nezaplacenou objednávku.");
  await db.update(orders).set({ status: "CANCELED" }).where(and(eq(orders.id, orderId), eq(orders.status, "PENDING")));
  await audit(actor.isAdmin ? "admin.order_canceled" : "order.canceled", { userId: actor.userId, workspaceId: order.workspaceId, meta: { order: order.number } });
}

export type SyncSource = "notify" | "return" | "poll" | "mock";

/**
 * Zjistí autoritativní stav platby z brány a promítne ho do objednávky, kreditů a měsíčního přístupu.
 * Bezpečné pro opakované i souběžné volání.
 */
export async function syncPayment(providerPaymentId: string, source: SyncSource) {
  const gw = getGateway();
  let status: PaymentStatus;
  const db = getDb();
  try {
    status = await gw.getStatus(providerPaymentId);
  } catch (e) {
    await db.insert(paymentEvents).values({
      provider: gw.provider,
      providerPaymentId,
      source,
      error: e instanceof Error ? e.message.slice(0, 300) : "error",
    });
    throw e;
  }

  // V ostrém režimu se testovací platba nikdy nezapočítá
  if (getConfig().PAYMENTS_MODE === "production" && status.test) {
    log.warn("payment_test_in_production", { source });
    await db.insert(paymentEvents).values({ provider: gw.provider, providerPaymentId, source, error: "test_payment_in_production" });
    return null;
  }

  const result = await db.transaction(async (tx) => {
    const payment = await lockPayment(tx, gw.provider, providerPaymentId);

    if (!payment) return { kind: "unknown" as const };

    const order = payment.orderId ? await tx.query.orders.findFirst({ where: eq(orders.id, payment.orderId) }) : undefined;
    if (!order) return { kind: "unknown" as const };

    // Kontrola částky, měny a čísla objednávky
    if (status.currency !== "CZK" || status.amountHaler !== order.amountHaler || status.orderNumber !== order.number) {
      log.error("payment_mismatch", { order: order.number, source });
      await tx.insert(paymentEvents).values({ provider: gw.provider, providerPaymentId, source, error: "amount_or_order_mismatch" });
      return { kind: "mismatch" as const, order };
    }

    // vrácení provádí aplikace (Comgate stav po vrácení nemění) – zapsaný stav vrácení se nepřepisuje
    const refundedLocally = payment.state === "REFUNDED" || payment.state === "PARTIALLY_REFUNDED";
    await tx
      .update(payments)
      .set({ state: refundedLocally && status.state === "PAID" ? payment.state : status.state, lastStatus: status.raw as object })
      .where(eq(payments.id, payment.id));

    let fulfilledNow = false;
    let fulfilment: Fulfilment | null = null;
    if (status.state === "PAID" && !payment.fulfilledAt) {
      fulfilment = await fulfil(tx, payment, order);
      await tx.update(payments).set({ fulfilledAt: new Date() }).where(eq(payments.id, payment.id));
      fulfilledNow = true;
    } else if (status.state === "CANCELED" && order.status === "PENDING") {
      await tx.update(orders).set({ status: "CANCELED" }).where(eq(orders.id, order.id));
    }

    await tx.insert(paymentEvents).values({
      provider: gw.provider,
      providerPaymentId,
      source,
      stateAfter: status.state,
    });
    return { kind: "ok" as const, order, state: status.state, fulfilledNow, fulfilment };
  });

  if (result.kind === "ok" && result.fulfilledNow && result.fulfilment) {
    await notifyPaid(result.order, result.fulfilment);
  }
  return result;
}

/** E-mail o přijaté platbě s dokladem v příloze (u měsíčního přístupu i s obdobím). Chyby jen loguje. */
async function notifyPaid(order: typeof orders.$inferSelect, f: Fulfilment) {
  try {
    const db = getDb();
    const user = await db.query.users.findFirst({ where: eq(users.id, order.userId) });
    const billingEmail = (order.billing as InvoiceParty | null)?.email;
    const to = billingEmail || user?.email;
    if (!to) return;
    const snap = order.productSnapshot as { name: string };
    const inv = f.invoiceId ? await db.query.invoices.findFirst({ where: eq(invoices.id, f.invoiceId) }) : undefined;
    const nextStep = order.vvProtocolId
      ? "Protokol si stáhněte bez patičky, s logem a ve Wordu přes odkaz, který jste dostali po jeho vytvoření."
      : f.period
        ? `Přístup platí od ${f.period.from.toLocaleDateString("cs-CZ")} do ${f.period.to.toLocaleDateString("cs-CZ")}. Sám se neobnovuje, nic dalšího vám nestrhneme. Před koncem vám pošleme upozornění.`
        : undefined;
    // potvrzení podle § 1837 písm. l) a poučení o odstoupení (text na trvalém nosiči)
    const withdrawal =
      order.projectId || order.vvProtocolId
        ? "Potvrzujeme, že jste před zaplacením požádali o okamžité zpřístupnění digitálního obsahu a vzali na vědomí, že tím u této objednávky zaniká právo odstoupit od smlouvy ve 14denní lhůtě (§ 1837 písm. l) občanského zákoníku). Práva z vadného plnění tím nejsou dotčena."
        : `Jste-li spotřebitel, můžete od smlouvy odstoupit do 14 dnů od jejího uzavření, a to zde: ${getConfig().APP_URL}${WITHDRAWAL_PATH}`;
    const mail = mails.paymentReceived(to, order.number, snap.name, `${(f.amountHaler / 100).toLocaleString("cs-CZ")} Kč`, inv?.number, nextStep, withdrawal);
    if (inv) {
      mail.attachments = [{ filename: invoiceFileName(inv), content: await renderInvoicePdf(inv), contentType: "application/pdf" }];
    }
    await sendMail(mail);
  } catch (e) {
    log.error("payment_mail_failed", { order: order.number, ...errorMeta(e) });
  }
}

async function lockPayment(tx: Tx, provider: "COMGATE" | "MOCK", providerPaymentId: string) {
  const rows = await tx
    .select()
    .from(payments)
    .where(and(eq(payments.provider, provider), eq(payments.providerPaymentId, providerPaymentId)))
    .for("update")
    .limit(1);
  return rows[0] ?? null;
}

interface Snapshot {
  code: string;
  name: string;
  type: "ONE_TIME" | "SUBSCRIPTION";
  credits: number | null;
  periodMonths: number | null;
}

export interface Fulfilment {
  invoiceId: string | null;
  amountHaler: number;
  /** Zaplacené období měsíčního přístupu */
  period: { from: Date; to: Date } | null;
}

async function fulfil(tx: Tx, payment: typeof payments.$inferSelect, order: typeof orders.$inferSelect): Promise<Fulfilment> {
  const snap = order.productSnapshot as Snapshot;
  const now = new Date();
  if (snap.type === "ONE_TIME") {
    if ((snap.credits ?? 0) > 0) {
      await grantCredits(tx, {
        workspaceId: order.workspaceId,
        amount: snap.credits ?? 0,
        key: `payment:${payment.provider}:${payment.providerPaymentId}`,
        orderId: order.id,
        paymentId: payment.id,
        note: snap.name,
      });
    }
    await tx.update(orders).set({ status: "PAID", paidAt: now }).where(eq(orders.id, order.id));
    if (order.vvProtocolId) {
      // placená verze protokolu VV – idempotentní (zachová datum první platby)
      await tx
        .update(vvProtocols)
        .set({ premiumAt: now })
        .where(and(eq(vvProtocols.id, order.vvProtocolId), isNull(vvProtocols.premiumAt)));
      // zaplacený protokol se uloží do účtu kupujícího (jen registrovaný uživatel, ne host)
      const buyer = await tx.query.users.findFirst({ where: eq(users.id, order.userId), columns: { isGuest: true } });
      if (buyer && !buyer.isGuest) {
        await tx
          .update(vvProtocols)
          .set({ userId: order.userId })
          .where(and(eq(vvProtocols.id, order.vvProtocolId), isNull(vvProtocols.userId)));
      }
    }
    if (order.projectId) {
      const projectId = order.projectId;
      try {
        // vnořená transakce = savepoint; při chybě zůstane kredit připsán a projekt lze odemknout ručně
        await tx.transaction((sp) => unlockProjectTx(sp, { workspaceId: order.workspaceId, projectId, userId: order.userId }));
      } catch (e) {
        log.warn("auto_unlock_failed", { order: order.number, ...errorMeta(e) });
      }
    }
    await audit("order.paid", { userId: order.userId, workspaceId: order.workspaceId, meta: { order: order.number } }, tx);
    const inv = isTestCardPayment(payment) ? null : await issueInvoiceTx(tx, { order, payment, paidAt: now });
    return { invoiceId: inv?.id ?? null, amountHaler: payment.amountHaler, period: null };
  }

  // Měsíční přístup: jednorázová platba na jedno období, navazuje na konec posledního zaplaceného
  await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${"access:" + order.workspaceId}))`);
  const last = await tx.query.subscriptions.findFirst({
    where: and(eq(subscriptions.workspaceId, order.workspaceId), eq(subscriptions.status, "ACTIVE"), gt(subscriptions.currentPeriodEnd, now)),
    orderBy: (t, o) => [o.desc(t.currentPeriodEnd)],
  });
  const from = last?.currentPeriodEnd ?? now;
  const period = { from, to: addMonths(from, snap.periodMonths ?? 1) };
  await tx.insert(subscriptions).values({
    workspaceId: order.workspaceId,
    productCode: snap.code,
    status: "ACTIVE",
    orderId: order.id,
    parentProviderPaymentId: payment.providerPaymentId,
    provider: payment.provider,
    currentPeriodStart: period.from,
    currentPeriodEnd: period.to,
  });
  await tx.update(orders).set({ status: "PAID", paidAt: now }).where(eq(orders.id, order.id));
  await audit("subscription.activated", { userId: order.userId, workspaceId: order.workspaceId, meta: { order: order.number } }, tx);
  const inv = isTestCardPayment(payment) ? null : await issueInvoiceTx(tx, { order, payment, paidAt: now, period });
  return { invoiceId: inv?.id ?? null, amountHaler: payment.amountHaler, period };
}

/**
 * Po vrácení platby za jednorázovou analýzu se dokumentace znovu uzamkne (reklamační řád, čl. 5) a kredit
 * spotřebovaný odemčením se vyrovná, aby zákazníkovi nezůstal záporný zůstatek a mohl analýzu koupit znovu.
 */
async function relockProject(tx: Tx, projectId: string, paymentId: string) {
  const unlock = await tx.query.projectUnlocks.findFirst({ where: and(eq(projectUnlocks.projectId, projectId), eq(projectUnlocks.source, "CREDIT")) });
  if (!unlock) return;
  await tx.delete(projectUnlocks).where(eq(projectUnlocks.id, unlock.id));
  if (unlock.ledgerEntryId) {
    // uvolnění klíče „unlock:<projekt>“ pro případné nové odemčení
    await tx.update(creditLedger).set({ idempotencyKey: `unlock:${projectId}:refunded:${paymentId}` }).where(eq(creditLedger.id, unlock.ledgerEntryId));
    await grantCredits(tx, {
      workspaceId: unlock.workspaceId,
      amount: 1,
      key: `relock:${paymentId}`,
      paymentId,
      reason: "ADJUSTMENT",
      note: "Zrušení odemčení po vrácení platby",
    });
  }
  await tx.update(projects).set({ objectLockedAt: null }).where(eq(projects.id, projectId));
}

async function handleRefund(tx: Tx, payment: typeof payments.$inferSelect, order: typeof orders.$inferSelect, state: string) {
  const snap = order.productSnapshot as Snapshot;
  if (state === "REFUNDED") {
    await tx.update(orders).set({ status: "REFUNDED" }).where(eq(orders.id, order.id));
  }
  if (order.vvProtocolId && state === "REFUNDED") {
    await tx.update(vvProtocols).set({ premiumAt: null }).where(eq(vvProtocols.id, order.vvProtocolId));
  }
  if (snap.type === "ONE_TIME" && state === "REFUNDED" && (snap.credits ?? 0) > 0) {
    // odebrání kreditů (zůstatek může jít do mínusu, pokud byly spotřebovány)
    await grantCredits(tx, {
      workspaceId: order.workspaceId,
      amount: -(snap.credits ?? 0),
      key: `refund:${payment.provider}:${payment.providerPaymentId}`,
      orderId: order.id,
      paymentId: payment.id,
      reason: "REFUND",
      note: "Vrácení platby",
    });
    if (order.projectId) await relockProject(tx, order.projectId, payment.id);
  }
  if (snap.type === "SUBSCRIPTION") {
    await tx
      .update(subscriptions)
      .set({ status: "EXPIRED", currentPeriodEnd: new Date() })
      .where(eq(subscriptions.parentProviderPaymentId, payment.providerPaymentId));
  }
  await audit("order.refunded", { userId: order.userId, workspaceId: order.workspaceId, meta: { order: order.number, state } }, tx);
}

/* ------------------------------------------------------------------ */
/* Upozornění na konec měsíčního přístupu                              */
/* ------------------------------------------------------------------ */

/** Kolik dní před koncem se posílá upozornění s odkazem na prodloužení. */
export const REMIND_DAYS = 5;

/**
 * Upozorní e-mailem na blížící se konec měsíčního přístupu (volá plánovaná úloha).
 * Každé období jen jednou; kdo už má zaplacené další období, upozornění nedostane.
 */
export async function remindExpiringAccess(now = new Date()): Promise<{ sent: number; failed: number }> {
  const db = getDb();
  const due = await db.query.subscriptions.findMany({
    where: and(
      eq(subscriptions.status, "ACTIVE"),
      isNull(subscriptions.reminderSentAt),
      gt(subscriptions.currentPeriodEnd, now),
      lte(subscriptions.currentPeriodEnd, new Date(now.getTime() + REMIND_DAYS * 86_400_000)),
    ),
    limit: 200,
  });
  let sent = 0;
  let failed = 0;
  for (const sub of due) {
    try {
      const next = await db.query.subscriptions.findFirst({
        where: and(eq(subscriptions.workspaceId, sub.workspaceId), eq(subscriptions.status, "ACTIVE"), gt(subscriptions.currentPeriodEnd, sub.currentPeriodEnd!)),
      });
      if (next) continue;
      // zabrání dvojímu odeslání při souběžném spuštění úlohy
      const [claimed] = await db
        .update(subscriptions)
        .set({ reminderSentAt: now })
        .where(and(eq(subscriptions.id, sub.id), isNull(subscriptions.reminderSentAt)))
        .returning({ id: subscriptions.id });
      if (!claimed) continue;
      const order = sub.orderId ? await db.query.orders.findFirst({ where: eq(orders.id, sub.orderId) }) : undefined;
      const user = order ? await db.query.users.findFirst({ where: eq(users.id, order.userId) }) : undefined;
      const to = (order?.billing as InvoiceParty | null)?.email || user?.email;
      if (!order || !to) continue;
      const product = await getProduct(sub.productCode);
      const name = product?.name ?? (order.productSnapshot as { name: string }).name;
      const price = product?.active ? `${(product.priceHaler / 100).toLocaleString("cs-CZ")} Kč` : null;
      const ok = await sendMail(mails.accessEnding(to, name, sub.currentPeriodEnd!.toLocaleDateString("cs-CZ"), price));
      if (ok) sent++;
      else {
        // nedoručeno (např. výpadek pošty) – příští běh to zkusí znovu
        await db.update(subscriptions).set({ reminderSentAt: null }).where(eq(subscriptions.id, sub.id));
        failed++;
      }
    } catch (e) {
      failed++;
      log.error("access_reminder_failed", { subscription: sub.id, ...errorMeta(e) });
    }
  }
  return { sent, failed };
}

/**
 * Dohledá výsledek plateb, které zůstaly nevyřízené (např. nedoručená push notifikace).
 * Bere platby kartou starší 10 minut a mladší 7 dní.
 */
export async function syncPendingPayments(now = new Date()): Promise<{ checked: number; failed: number }> {
  const db = getDb();
  const gw = getGateway();
  const rows = await db
    .select({ id: payments.providerPaymentId })
    .from(payments)
    .where(
      and(
        eq(payments.provider, gw.provider),
        eq(payments.state, "CREATED"),
        lte(payments.createdAt, new Date(now.getTime() - 10 * 60_000)),
        gte(payments.createdAt, new Date(now.getTime() - 7 * 86_400_000)),
      ),
    )
    .orderBy(desc(payments.createdAt))
    .limit(100);
  let failed = 0;
  for (const r of rows) {
    try {
      await syncPayment(r.id, "poll");
    } catch {
      failed++;
    }
  }
  return { checked: rows.length, failed };
}

/* ------------------------------------------------------------------ */
/* Vrácení platby kartou (správce)                                     */
/* ------------------------------------------------------------------ */

/**
 * Vrátí celou platbu kartou přes API brány a promítne vrácení do aplikace (odebrání kreditů,
 * ukončení měsíčního přístupu, zrušení placené verze protokolu). Comgate stav platby po vrácení nemění,
 * proto se stav REFUNDED zapisuje zde. Doklad je potřeba stornovat v sekci Doklady.
 */
export async function refundCardPayment(orderId: string, adminUserId: string, paymentId?: string) {
  const db = getDb();
  const gw = getGateway();
  const order = await db.query.orders.findFirst({ where: eq(orders.id, orderId) });
  if (!order) throw notFound("Objednávka nebyla nalezena.");
  if (order.paymentMethod !== "CARD") throw badRequest("Vrácení přes bránu je jen u plateb kartou. Platbu převodem vraťte převodem z účtu.");
  const payment = await db.query.payments.findFirst({
    where: and(
      eq(payments.orderId, order.id),
      eq(payments.provider, gw.provider),
      paymentId ? eq(payments.id, paymentId) : eq(payments.state, "PAID"),
    ),
    orderBy: (t, o) => [o.desc(t.createdAt)],
  });
  if (!payment || !payment.fulfilledAt) throw notFound("Zaplacená platba kartou nebyla nalezena.");
  if (payment.state === "REFUNDED") throw conflict("Platba už byla vrácena.");
  try {
    await gw.refund(payment.providerPaymentId, payment.amountHaler, order.number);
  } catch (e) {
    log.error("refund_failed", { order: order.number, ...errorMeta(e) });
    throw new GatewayError(`Platbu se nepodařilo vrátit u platební brány${e instanceof GatewayError && e.code ? ` (kód ${e.code})` : ""}.`);
  }
  await db.transaction(async (tx) => {
    const locked = await lockPayment(tx, gw.provider, payment.providerPaymentId);
    if (!locked || locked.state === "REFUNDED") return;
    await tx.update(payments).set({ state: "REFUNDED" }).where(eq(payments.id, locked.id));
    await handleRefund(tx, locked, order, "REFUNDED");
    await tx.insert(paymentEvents).values({ provider: gw.provider, providerPaymentId: payment.providerPaymentId, source: "admin_refund", stateAfter: "REFUNDED" });
    await audit("admin.payment_refunded", { userId: adminUserId, workspaceId: order.workspaceId, meta: { order: order.number, amountHaler: payment.amountHaler } }, tx);
  });
  return { ok: true, amountHaler: payment.amountHaler };
}

export async function listOrders(workspaceId: string) {
  return getDb().query.orders.findMany({
    where: eq(orders.workspaceId, workspaceId),
    orderBy: (t, { desc }) => [desc(t.createdAt)],
    limit: 100,
  });
}
