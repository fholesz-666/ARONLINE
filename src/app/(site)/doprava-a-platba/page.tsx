import type { Metadata } from "next";
import Link from "next/link";
import { COMGATE, PAYMENT_PAGE_PATH } from "@/config/comgate";
import { COMGATE_NOTE, PCI_NOTE } from "@/config/recurrence";
import { getSettings } from "@/server/services/settings";

export const metadata: Metadata = {
  title: "Doprava a platba",
  description: "Jak zaplatit analýzu rizika LPS: platební karta, platební tlačítko banky přes bránu Comgate nebo bankovní převod. Dokumenty dodáme elektronicky a zdarma.",
  alternates: { canonical: PAYMENT_PAGE_PATH },
};
export const dynamic = "force-dynamic";

const tel = (s: string) => `tel:${s.replace(/\s+/g, "")}`;

export default async function PaymentPage() {
  const { operator, bank } = await getSettings();
  return (
    <article className="mx-auto max-w-4xl px-4 py-12">
      <h1 className="text-3xl">Doprava a platba</h1>
      <p className="mt-3 max-w-[70ch] text-ink-soft">
        Dokumenty dostanete elektronicky, poštou nic neposíláme. Online platby zajišťuje platební brána{" "}
        <a className="link" href={COMGATE.url} target="_blank" rel="noopener">
          Comgate
        </a>
        .
      </p>

      <h2 className="mt-10 text-xl" id="doprava">
        Dodání
      </h2>
      <ul className="mt-3 list-disc space-y-2 pl-5 text-ink-soft">
        <li>Dodání je zdarma. Dokumentaci v PDF a DOCX stáhnete přímo v aplikaci.</li>
        <li>Po platbě kartou nebo tlačítkem banky se odemkne hned po potvrzení platby, obvykle během několika sekund.</li>
        {bank.enabled && <li>Po bankovním převodu ji odemkneme, jakmile platba dorazí na účet.</li>}
      </ul>

      <h2 className="mt-10 text-xl" id="platba">
        Způsoby platby
      </h2>
      <div className="mt-4 grid gap-4 md:grid-cols-2">
        <section className="panel p-5">
          <h3 className="text-lg">Platební karta</h3>
          <p className="mt-1 text-sm text-ink-soft">Visa, Mastercard, Apple Pay a Google Pay</p>
          <ol className="mt-3 list-decimal space-y-1.5 pl-5 text-ink-soft">
            <li>Po odeslání objednávky vás přesměrujeme na zabezpečenou stránku Comgate.</li>
            <li>Vyplníte číslo karty, platnost a kód CVV/CVC, nebo zvolíte Apple Pay či Google Pay.</li>
            <li>Platbu potvrdíte způsobem, který používá vaše banka, například v mobilní aplikaci.</li>
            <li>Vrátíte se na ARONLINE a dokumentaci si stáhnete.</li>
          </ol>
          <p className="mt-3 text-sm">
            <a className="link" href={COMGATE.cardHelpUrl} target="_blank" rel="noopener">
              Více o platbách kartou
            </a>
          </p>
        </section>
        <section className="panel p-5">
          <h3 className="text-lg">Platební tlačítko banky</h3>
          <p className="mt-1 text-sm text-ink-soft">Online převod z vašeho bankovnictví</p>
          <ol className="mt-3 list-decimal space-y-1.5 pl-5 text-ink-soft">
            <li>Na stránce Comgate zvolíte bankovní převod a svou banku, nebo QR platbu.</li>
            <li>Přihlásíte se do internetového bankovnictví, nebo v mobilu načtete QR kód. Platební příkaz už je vyplněný.</li>
            <li>Příkaz jen potvrdíte, údaje neměňte.</li>
            <li>Po potvrzení platby bankou se dokumentace odemkne.</li>
          </ol>
          <p className="mt-3 text-sm">
            <a className="link" href={COMGATE.bankHelpUrl} target="_blank" rel="noopener">
              Více o bankovních převodech
            </a>
          </p>
        </section>
        {bank.enabled && (
          <section className="panel p-5 md:col-span-2">
            <h3 className="text-lg">Převod přímo na náš účet</h3>
            <p className="mt-2 text-ink-soft">
              Jednorázovou analýzu a balíček zaplatíte i QR kódem nebo běžným převodem na účet provozovatele. Tato platba nejde přes Comgate. Uveďte variabilní symbol
              z objednávky, podle něj platbu přiřadíme.
            </p>
          </section>
        )}
      </div>

      <h2 className="mt-10 text-xl" id="comgate">
        Poskytovatel platební brány
      </h2>
      <p className="mt-3 max-w-[70ch] text-ink-soft">
        {COMGATE_NOTE} {PCI_NOTE}
      </p>
      <div className="mt-4 grid gap-4 md:grid-cols-2">
        <section className="panel p-5">
          <h3 className="text-lg">Dotaz nebo reklamace k platbě</h3>
          <address className="mt-2 not-italic text-ink-soft">
            {COMGATE.name}
            <br />
            {COMGATE.address}
            <br />
            E-mail:{" "}
            <a className="link" href={`mailto:${COMGATE.email}`}>
              {COMGATE.email}
            </a>
            <br />
            Telefon:{" "}
            <a className="link" href={tel(COMGATE.phone)}>
              {COMGATE.phone}
            </a>
          </address>
        </section>
        <section className="panel p-5">
          <h3 className="text-lg">Dotaz k objednávce nebo dokumentu</h3>
          <address className="mt-2 not-italic text-ink-soft">
            {operator.name}
            <br />
            E-mail:{" "}
            <a className="link" href={`mailto:${operator.email}`}>
              {operator.email}
            </a>
            {operator.phone && (
              <>
                <br />
                Telefon:{" "}
                <a className="link" href={tel(operator.phone)}>
                  {operator.phone}
                </a>
              </>
            )}
          </address>
        </section>
      </div>
      <p className="mt-8 text-sm text-muted">
        Související: <Link className="link" href="/cenik">ceník</Link> · <Link className="link" href="/pravni/obchodni-podminky">obchodní podmínky</Link> ·{" "}
        <Link className="link" href="/pravni/reklamace">reklamace</Link>
      </p>
    </article>
  );
}
