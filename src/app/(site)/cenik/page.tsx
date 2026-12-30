import type { Metadata } from "next";
import Link from "next/link";
import { FvsolPromo } from "@/components/fvsol";
import { getPublicProducts, PricingTable } from "@/components/pricing";
import { PCI_NOTE, recurrenceTerms } from "@/config/recurrence";
import { paymentsAvailable } from "@/server/payments/service";
import { getProduct } from "@/server/services/billing";
import { VV_PRODUCT_CODE } from "@/config/pricing";
import { getSettings } from "@/server/services/settings";

export const metadata: Metadata = {
  title: "Ceník analýzy rizika LPS – od 149 Kč",
  description: "Ceny analýzy rizika ochrany před bleskem: jednorázová analýza 149 Kč i bez registrace, balíček 20 analýz, předplatné pro projektanty a firmy.",
  alternates: { canonical: "/cenik" },
};
export const dynamic = "force-dynamic";

export default async function PricingPage() {
  const products = await getPublicProducts();
  const { operator, texts, bank } = await getSettings();
  const vat = operator.vatPayer;
  const vv = await getProduct(VV_PRODUCT_CODE).catch(() => null);
  const cardAvailable = paymentsAvailable().available;
  const subs = products.filter((p) => p.type === "SUBSCRIPTION");
  return (
    <div className="mx-auto max-w-6xl px-4 py-12">
      <h1 className="text-3xl">Ceník a podmínky tarifů</h1>
      <p className="mt-3 max-w-[70ch] text-ink-soft">
        {texts.pricingIntro} Registrace, vyplnění analýzy, výpočet a náhled výsledku jsou zdarma. Jednorázovou analýzu můžete koupit i bez registrace
        (pokračovat jako host); balíčky a předplatné vyžadují účet.
      </p>
      <div className="mt-8">
        <PricingTable products={products} />
        {vv?.active && (
          <p className="mt-3 text-sm text-ink-soft">
            Protokol o určení vnějších vlivů je zdarma, verze Profi (vlastní logo, bez patičky, DOCX) stojí {(vv.priceHaler / 100).toLocaleString("cs-CZ")} Kč.{" "}
            <Link className="link" href="/vnejsi-vlivy">
              Vyplnit protokol
            </Link>
          </p>
        )}
      </div>

      <section className="panel mt-10 p-6" id="jak-objednat">
        <h2 className="text-xl">Jak objednat</h2>
        <ol className="mt-3 list-decimal space-y-2 pl-5 text-ink-soft">
          <li>
            <strong>Jednorázová analýza:</strong> zvolte{" "}
            <Link className="link" href="/prihlaseni?host=1">
              Pokračovat jako host
            </Link>{" "}
            (nebo se přihlaste), vyplňte údaje o objektu a zobrazte si výsledek. V posledním kroku „Výsledek a dokumentace“ zaplatíte a stáhnete PDF a DOCX.
          </li>
          <li>
            <strong>Balíček a předplatné:</strong>{" "}
            <Link className="link" href="/registrace?next=/app/predplatne">
              založte si účet
            </Link>
            , potvrďte e-mail a objednejte v sekci Předplatné a kredity.
          </li>
          <li>
            <strong>Dodání:</strong> elektronicky a bez poplatku – po platbě kartou obvykle během několika sekund, po platbě převodem po připsání na účet.
          </li>
        </ol>
      </section>

      <div className="mt-10">
        <FvsolPromo context="cenik" />
      </div>

      <div className="mt-12 grid gap-10 md:grid-cols-2">
        <section>
          <h2 className="text-xl">Co znamená jedna analýza</h2>
          <ul className="mt-3 list-disc space-y-2 pl-5 text-ink-soft">
            <li>Jedna analýza = jeden objekt (jedna budova na jedné adrese nebo parcele).</li>
            <li>Bez registrace (jako host) lze koupit jen jednorázovou analýzu; přístup k ní je vázán na prohlížeč, dokud si nedokončíte účet.</li>
            <li>Po odemčení můžete výpočet téhož objektu dál upravovat a dokumentaci stahovat opakovaně bez dalšího poplatku.</li>
            <li>Adresa, poloha a parcela odemčeného projektu se už nedají změnit. Pro jiný objekt vytvořte kopii projektu – ta se odemyká samostatně.</li>
            <li>Kredity z balíčku nemají omezenou platnost a sdílí je celý pracovní prostor.</li>
          </ul>
        </section>
        <section>
          <h2 className="text-xl">Předplatné</h2>
          <ul className="mt-3 list-disc space-y-2 pl-5 text-ink-soft">
            <li>Předplatné se platí kartou formou opakované platby a obnovuje se automaticky každý měsíc ve stejné výši.</li>
            <li>Zrušit ho můžete kdykoli v sekci Předplatné a kredity. Platí do konce zaplaceného období.</li>
            <li>Měsíční limit analýz se počítá od data aktivace. Nevyčerpané analýzy se nepřevádějí. Po vyčerpání limitu můžete použít kredity.</li>
            <li>Firemní předplatné umožňuje pozvat do pracovního prostoru další kolegy.</li>
          </ul>
        </section>
        <section>
          <h2 className="text-xl">Platby</h2>
          <ul className="mt-3 list-disc space-y-2 pl-5 text-ink-soft">
            {cardAvailable ? (
              <li>
                Platební kartou nebo tlačítkem banky zaplatíte přes platební bránu Comgate. Kredit se připíše po potvrzení platby, obvykle během několika sekund. Průběh platby
                a kontakty najdete na stránce{" "}
                <Link className="link" href="/doprava-a-platba">
                  Doprava a platba
                </Link>
                .
              </li>
            ) : (
              <li>
                <strong>Platební brána již brzy.</strong> Platbu kartou a platebními tlačítky bank připravujeme.
              </li>
            )}
            {bank.enabled && (
              <li>
                Jednorázovou analýzu a balíček zaplatíte QR kódem v bankovní aplikaci (bankovní převod, ideálně okamžitá platba). Kredit se připíše po přijetí platby na
                účet.
              </li>
            )}
            <li>Ke každé platbě se automaticky vystaví doklad (faktura), najdete ho v aplikaci a pošleme ho e-mailem.</li>
            <li>Ceny jsou konečné{vat ? " včetně DPH" : ", provozovatel není plátcem DPH"}.</li>
          </ul>
        </section>
        <section>
          <h2 className="text-xl">Co v ceně není</h2>
          <ul className="mt-3 list-disc space-y-2 pl-5 text-ink-soft">
            <li>Návrh vnější a vnitřní ochrany před bleskem (jímače, svody, uzemnění, SPD) – ten je předmětem projektové dokumentace.</li>
            <li>Ověření vstupních údajů – za správnost zadaných a převzatých hodnot odpovídá zpracovatel.</li>
          </ul>
        </section>
      </div>
      {subs.length > 0 && (
        <section className="mt-12" id="opakovane-platby">
          <h2 className="text-xl">Parametry opakované platby (předplatné)</h2>
          <div className="mt-4 grid gap-4 md:grid-cols-2">
            {subs.map((p) => (
              <div key={p.code} className="panel p-4 text-sm">
                <p className="font-semibold">{p.name}</p>
                <dl className="mt-2 grid gap-x-3 gap-y-1 sm:grid-cols-[10rem_1fr]">
                  {recurrenceTerms({ productName: p.name, priceHaler: Math.round(p.priceCzk * 100), periodMonths: 1, contactEmail: operator.email }).map((t) => (
                    <div key={t.label} className="contents">
                      <dt className="text-ink-soft">{t.label}</dt>
                      <dd>{t.value}</dd>
                    </div>
                  ))}
                </dl>
              </div>
            ))}
          </div>
          <p className="mt-3 max-w-[80ch] text-sm text-ink-soft">{PCI_NOTE} Souhlas s opakovanou platbou udělujete zaškrtnutím před platbou; založení opakované platby vám potvrdíme e-mailem.</p>
        </section>
      )}
      <p className="mt-10 text-sm text-muted">
        Podrobné podmínky najdete v{" "}
        <Link className="link" href="/pravni/obchodni-podminky">
          obchodních podmínkách
        </Link>
        .
      </p>
    </div>
  );
}
