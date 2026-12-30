"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { WITHDRAWAL_PATH } from "@/config/legal";
import { api, ApiError } from "@/lib/api";
import { Notice, Spinner } from "./ui";

interface Product {
  code: string;
  name: string;
  description: string;
  type: "ONE_TIME" | "SUBSCRIPTION";
  priceHaler: number;
  features: string[];
}

interface Billing {
  isGuest?: boolean;
  isAdmin?: boolean;
  contactEmail: string;
  products: Product[];
  balance: number;
  subscription: null | {
    productName: string;
    currentPeriodEnd: string;
    /** Konec včetně měsíců zaplacených předem */
    paidUntil: string | null;
    productCode: string;
    unlocksUsed: number;
    unlocksPerPeriod: number | null;
  };
  orders: { id: string; number: string; productName: string; amountHaler: number; status: string; createdAt: string; paidAt: string | null; paymentMethod: string }[];
  invoices: { id: string; number: string; issuedAt: string; totalHaler: number; canceled: boolean }[];
  ledger: { id: string; delta: number; reason: string; note: string | null; createdAt: string }[];
  payments: { available: boolean; reason?: string };
  bank: { available: boolean; reason?: string };
}

const ORDER_STATUS: Record<string, string> = { PENDING: "čeká na platbu", PAID: "zaplaceno", CANCELED: "zrušeno", FAILED: "chyba", REFUNDED: "vráceno" };
const REASON: Record<string, string> = { PURCHASE: "nákup", UNLOCK: "odemčení analýzy", REFUND: "vrácení platby", ADJUSTMENT: "úprava" };
const czk = (h: number) => `${(h / 100).toLocaleString("cs-CZ")} Kč`;

/** Zahájí platbu: kartou → přesměrování na platební bránu, převodem → stránka s platebními údaji. */
export async function startPayment(
  productCode: string,
  projectId?: string | null,
  extra?: { email?: string; acceptLiability?: boolean; method?: "CARD" | "BANK" },
) {
  const r = await api<{ redirect: string }>("/api/billing/order", {
    body: { productCode, projectId: projectId ?? null, ...(extra ?? {}) },
  });
  window.location.href = r.redirect;
}

export function BillingPanel() {
  const [b, setB] = useState<Billing | null>(null);
  const [msg, setMsg] = useState<{ tone: "ok" | "error"; text: string } | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const load = () => api<Billing>("/api/billing").then(setB);
  useEffect(() => {
    load().catch(() => setMsg({ tone: "error", text: "Údaje se nepodařilo načíst." }));
  }, []);

  if (!b) return <div className="mt-6"><Spinner /></div>;

  // měsíc stejného tarifu lze prodloužit předem, jiný tarif až po skončení současného
  const isExtension = (p: Product) => p.type === "SUBSCRIPTION" && b.subscription?.productCode === p.code;
  const otherTariff = (p: Product) => p.type === "SUBSCRIPTION" && b.subscription != null && b.subscription.productCode !== p.code;

  return (
    <div className="mt-6 space-y-10">
      {msg && <Notice tone={msg.tone}>{msg.text}</Notice>}
      {b.isAdmin && (
        <Notice tone="ok" title="Účet správce">
          Jako správce služby odemykáte dokumentaci analýz bez platby a bez odečtu kreditů.
        </Notice>
      )}
      {!b.payments.available &&
        (b.bank.available ? (
          <Notice tone="info" title="Platební brána již brzy">
            Platbu kartou spouštíme již brzy. Zatím analýzu i balíček zaplatíte QR kódem z bankovní aplikace (ideálně okamžitou platbou). Kredity připíšeme,
            jakmile platbu uvidíme na účtu, a doklad vám přijde e-mailem.
          </Notice>
        ) : (
          <Notice tone="warning" title="Platba je dočasně nedostupná">
            {b.payments.reason}
          </Notice>
        ))}

      <section className="grid gap-4 sm:grid-cols-2">
        <div className="panel p-5">
          <p className="text-sm text-ink-soft">Zůstatek kreditů</p>
          <p className="type-wide mt-1 text-4xl font-bold">{b.balance}</p>
          <p className="mt-1 text-sm text-ink-soft">1 kredit = odemčení dokumentace jedné analýzy</p>
        </div>
        <div className="panel p-5">
          <p className="text-sm text-ink-soft">Měsíční přístup</p>
          {b.subscription ? (
            <>
              <p className="mt-1 text-lg font-semibold">{b.subscription.productName}</p>
              <p className="text-sm">
                Zaplaceno do {new Date(b.subscription.paidUntil ?? b.subscription.currentPeriodEnd).toLocaleDateString("cs-CZ")}, samo se neobnovuje
              </p>
              <p className="text-sm">
                Využito tento měsíc: {b.subscription.unlocksUsed}
                {b.subscription.unlocksPerPeriod != null ? ` z ${b.subscription.unlocksPerPeriod}` : ""} analýz
              </p>
            </>
          ) : (
            <p className="mt-1 text-ink-soft">Nemáte zaplacený měsíc.</p>
          )}
        </div>
      </section>

      <section>
        <h2 className="text-xl">Koupit</h2>
        <div className="mt-4 grid gap-px overflow-hidden rounded-md border border-line bg-line sm:grid-cols-2 lg:grid-cols-4">
          {b.products.map((p) => (
            <div key={p.code} className="flex flex-col bg-sheet p-5">
              <h3 className="text-base">{p.name}</h3>
              <p className="type-wide mt-2 text-2xl font-bold">
                {czk(p.priceHaler)}
                {p.type === "SUBSCRIPTION" && <span className="text-sm font-normal text-muted"> na měsíc</span>}
              </p>
              <ul className="mt-3 flex-1 space-y-1 text-sm text-ink-soft">
                {(p.features ?? []).map((f) => (
                  <li key={f}>{f}</li>
                ))}
              </ul>
              {b.isGuest ? (
                <div className="mt-4 flex flex-col gap-2">
                  <p className="text-sm text-ink-soft">Bez registrace se analýza kupuje přímo v ní: vyplňte ji a zaplaťte v posledním kroku „Výsledek a dokumentace“.</p>
                  <Link className="btn btn-primary" href="/app">
                    Přejít k analýzám
                  </Link>
                </div>
              ) : (
                <div className="mt-4 flex flex-col gap-2">
                  {(b.payments.available || !b.bank.available) && (
                  <button
                    className="btn btn-primary"
                    disabled={!b.payments.available || busy != null || otherTariff(p)}
                    onClick={async () => {
                      setBusy(p.code);
                      setMsg(null);
                      try {
                        await startPayment(p.code, null, { method: "CARD" });
                      } catch (e) {
                        setMsg({ tone: "error", text: e instanceof ApiError ? e.message : "Platbu se nepodařilo zahájit." });
                        setBusy(null);
                      }
                    }}
                  >
                    {busy === p.code
                      ? "Přesměrovávám…"
                      : !b.payments.available
                        ? "Platba online – již brzy"
                        : isExtension(p)
                          ? "Prodloužit online"
                          : "Zaplatit online"}
                  </button>
                  )}
                  {b.bank.available && (
                    <button
                      className={b.payments.available ? "btn btn-secondary" : "btn btn-primary"}
                      disabled={busy != null || otherTariff(p)}
                      onClick={async () => {
                        setBusy(p.code + ":bank");
                        setMsg(null);
                        try {
                          await startPayment(p.code, null, { method: "BANK" });
                        } catch (e) {
                          setMsg({ tone: "error", text: e instanceof ApiError ? e.message : "Objednávku se nepodařilo založit." });
                          setBusy(null);
                        }
                      }}
                    >
                      {busy === p.code + ":bank" ? "Zakládám…" : "Převodem na účet"}
                    </button>
                  )}
                  {otherTariff(p) && <p className="text-xs text-ink-soft">Lze koupit po skončení současného tarifu.</p>}
                </div>
              )}
            </div>
          ))}
        </div>
        <p className="mt-3 text-sm text-muted">
          Jednorázovou analýzu můžete koupit i přímo u konkrétního projektu – po zaplacení se odemkne automaticky. Online zaplatíte kartou, QR kódem nebo přes svou banku. Při převodu na účet kredit nebo měsíc připíšeme po
          přijetí platby. Měsíc se sám neobnovuje; když ho prodloužíte dřív, další se přičte na konec. Odesláním objednávky se zavazujete k platbě podle{" "}
          <Link className="link" href="/pravni/obchodni-podminky" target="_blank">
            obchodních podmínek
          </Link>
          ; spotřebitel může do 14 dnů{" "}
          <Link className="link" href={WITHDRAWAL_PATH}>
            odstoupit od smlouvy
          </Link>
          .
        </p>
      </section>

      <section>
        <h2 className="text-xl">Objednávky</h2>
        {b.orders.length === 0 ? (
          <p className="mt-2 text-ink-soft">Zatím žádné objednávky.</p>
        ) : (
          <div className="panel mt-3 overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-line text-left text-ink-soft">
                  <th className="px-4 py-2">Číslo</th>
                  <th className="px-4 py-2">Produkt</th>
                  <th className="px-4 py-2 text-right">Částka</th>
                  <th className="px-4 py-2">Stav</th>
                  <th className="px-4 py-2">Datum</th>
                </tr>
              </thead>
              <tbody>
                {b.orders.map((o) => (
                  <tr key={o.id} className="border-b border-line-soft last:border-0">
                    <td className="px-4 py-2 font-mono text-xs">
                      {o.paymentMethod === "BANK" ? (
                        <Link className="link" href={`/app/objednavky/${o.id}`}>
                          {o.number}
                        </Link>
                      ) : (
                        o.number
                      )}
                    </td>
                    <td className="px-4 py-2">{o.productName}</td>
                    <td className="px-4 py-2 text-right">{czk(o.amountHaler)}</td>
                    <td className="px-4 py-2">
                      {ORDER_STATUS[o.status] ?? o.status}
                      {o.paymentMethod === "BANK" ? " (převod)" : ""}
                    </td>
                    <td className="px-4 py-2">{new Date(o.createdAt).toLocaleString("cs-CZ", { dateStyle: "short", timeStyle: "short" })}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section>
        <h2 className="text-xl">Doklady</h2>
        {b.invoices.length === 0 ? (
          <p className="mt-2 text-ink-soft">Doklady se vystaví automaticky po přijetí platby.</p>
        ) : (
          <ul className="mt-3 divide-y divide-line-soft text-sm">
            {b.invoices.map((i) => (
              <li key={i.id} className="flex flex-wrap items-center justify-between gap-2 py-1.5">
                <span>
                  Faktura {i.number} – {new Date(i.issuedAt).toLocaleDateString("cs-CZ")}
                  {i.canceled ? " (stornováno)" : ""}
                </span>
                <span className="flex items-center gap-3">
                  {czk(i.totalHaler)}
                  <a className="link" href={`/api/invoices/${i.id}`} target="_blank" rel="noopener">
                    PDF
                  </a>
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section>
        <h2 className="text-xl">Pohyby kreditů</h2>
        {b.ledger.length === 0 ? (
          <p className="mt-2 text-ink-soft">Zatím žádné pohyby.</p>
        ) : (
          <ul className="mt-3 divide-y divide-line-soft text-sm">
            {b.ledger.map((l) => (
              <li key={l.id} className="flex justify-between py-1.5">
                <span>
                  {new Date(l.createdAt).toLocaleDateString("cs-CZ")} – {REASON[l.reason] ?? l.reason}
                  {l.note ? ` (${l.note})` : ""}
                </span>
                <span className={l.delta > 0 ? "text-ok" : "text-ink"}>{l.delta > 0 ? `+${l.delta}` : l.delta}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
