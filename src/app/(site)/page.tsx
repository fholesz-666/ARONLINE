import Link from "next/link";
import { AddressStart } from "@/components/address-start";
import { SampleBars } from "@/components/home-sections";
import { SamplePhoto } from "@/components/sample-photo";
import { getCurrent } from "@/server/auth/session";
import { VvMark } from "@/components/vv/chrome";
import { RESULT_DISCLAIMER } from "@/config/liability";
import { OPERATOR } from "@/config/operator";
import { getPublicProducts, PricingTable } from "@/components/pricing";
import { getSettings } from "@/server/services/settings";
import { getVerificationSummary } from "@/core/risk/methodologies/csn-en-62305-2-ed2/verification";
import { JsonLd } from "@/components/json-ld";
import { SITE_URL } from "@/config/site";

export const dynamic = "force-dynamic";
export const metadata = { alternates: { canonical: "/" } };

const AUTO_DATA = ["Obrys, délka a šířka budovy (RÚIAN)", "Odhad výšky z výškopisu ČÚZK", "Okolní stavby a součinitel polohy CD", "Bouřkové dny Td z mapy ČR"];
const YOUR_DATA = ["Provedení a délka přípojek podle správce sítě", "Požární riziko podle PBŘ", "Počty osob a doba pobytu", "Třída LPS, SPD a další opatření"];

export default async function HomePage() {
  const products = await getPublicProducts();
  const v = getVerificationSummary();
  const single = products.find((p) => p.code === "SINGLE");
  const { texts, operator } = await getSettings();
  const loggedIn = await getCurrent()
    .then((c) => c != null)
    .catch(() => false);
  return (
    <>
      <JsonLd
        data={[
          {
            "@context": "https://schema.org",
            "@type": "SoftwareApplication",
            name: "ARONLINE – analýza rizika LPS",
            applicationCategory: "BusinessApplication",
            operatingSystem: "Web",
            inLanguage: "cs",
            url: SITE_URL,
            description:
              "Online výpočet analýzy rizika ochrany před bleskem (LPS) podle ČSN EN 62305-2 s dokumentací v PDF a DOCX.",
            offers: products.map((p) => ({
              "@type": "Offer",
              name: p.name,
              price: p.priceCzk,
              priceCurrency: "CZK",
            })),
            provider: { "@type": "Organization", name: "FVSOL – Filip Holesz", url: "https://fvsol.cz", email: OPERATOR.email },
          },
          {
            "@context": "https://schema.org",
            "@type": "Organization",
            name: "FVSOL",
            url: "https://fvsol.cz",
            email: OPERATOR.projectEmail,
            founder: { "@type": "Person", name: "Filip Holesz" },
            knowsAbout: ["ochrana před bleskem", "analýza rizika LPS", "fotovoltaické elektrárny", "ČSN EN 62305"],
          },
        ]}
      />
      <section className="relative bg-ink text-white">
        <SamplePhoto crop="wide" eager className="h-[260px] sm:h-[340px] lg:h-[680px] 2xl:h-[800px]" />
        <p className="absolute top-0 right-0 bg-ink/90 px-3 py-1.5 text-xs text-white lg:top-auto lg:bottom-0">
          Ukázka: radnice Jablonec nad Nisou. Ortofoto a výšky © ČÚZK
        </p>
        <div className="mx-auto max-w-6xl lg:pointer-events-none lg:absolute lg:inset-0 lg:flex lg:items-center lg:px-4">
          <div className="bg-ink px-4 py-8 sm:px-8 lg:pointer-events-auto lg:w-[27.5rem] lg:rounded-md lg:py-9">
            <h1 className="type-wide text-[2.1rem] leading-[1.07] font-extrabold text-balance text-white sm:text-[2.55rem]">{texts.homeTitle}</h1>
            <p className="mt-4 mb-6 text-[#d6dfec]">{texts.homeLead}</p>
            <AddressStart loggedIn={loggedIn} />
            <p className="mt-4 text-[0.95rem] text-[#d6dfec]">
              {texts.homeNote}
              {single ? ` Jedna analýza ${single.priceCzk} Kč.` : ""}
            </p>
          </div>
        </div>
      </section>

      <section id="priklad" className="bg-sheet">
        <div className="mx-auto grid max-w-6xl items-center gap-x-16 gap-y-9 px-4 py-16 lg:grid-cols-[1fr_1.45fr]">
          <div>
            <h2 className="type-wide text-[1.8rem] sm:text-[2.2rem]">Radnici ochrání až LPS třídy II</h2>
            <p className="mt-4">Všechny varianty vidíte najednou a vyberete tu, kterou dáte do projektu. Zelené vyhovují, svislá čára je přípustné riziko.</p>
            <p className="mt-3 text-[0.95rem] text-muted">Přípojky, požární riziko a 150 osob jsou v ukázce zvolené. Skutečné posouzení budovy by vycházelo z její dokumentace.</p>
          </div>
          <SampleBars />
        </div>
      </section>

      <section id="dokument" className="bg-signal">
        <div className="mx-auto grid max-w-6xl items-center gap-x-16 gap-y-10 px-4 py-16 lg:grid-cols-[1.2fr_1fr]">
          <div className="flex items-start gap-4 sm:gap-6">
            {/* eslint-disable @next/next/no-img-element */}
            <img src="/ukazka/strana-1.webp" alt="Titulní strana ukázkové dokumentace" width={700} height={990} loading="lazy" className="w-1/2 min-w-0 bg-white shadow-[0_10px_28px_rgba(20,33,61,0.3)]" />
            <img src="/ukazka/strana-2.webp" alt="Strana ukázkové dokumentace s výsledky a závěrem" width={700} height={990} loading="lazy" className="mt-10 w-1/2 min-w-0 bg-white shadow-[0_10px_28px_rgba(20,33,61,0.3)]" />
            {/* eslint-enable @next/next/no-img-element */}
          </div>
          <div>
            <h2 className="type-wide text-[1.8rem] sm:text-[2.2rem]">Hotová dokumentace s vaším razítkem</h2>
            <p className="mt-4">Vstupy se zdroji, vzorce s dosazenými čísly a závěr s třídou LPS a LPL. DOCX si upravíte ve Wordu.</p>
            <div className="mt-6 flex flex-wrap gap-3">
              <a className="btn btn-dark px-5 py-3" href="/ukazka/analyza-rizika-ukazka.pdf" target="_blank" rel="noopener">
                Otevřít ukázku v PDF
              </a>
              <a className="btn bg-white px-5 py-3 text-ink hover:bg-paper" href="/ukazka/analyza-rizika-ukazka.docx" download>
                Stáhnout DOCX
              </a>
            </div>
          </div>
        </div>
      </section>

      <section className="bg-sheet">
        <div className="mx-auto max-w-6xl px-4 py-16">
          <h2 className="type-wide text-[1.8rem] sm:text-[2.2rem]">Co načteme a co doplníte</h2>
          <div className="mt-8 grid gap-x-16 gap-y-10 md:grid-cols-2">
            {[
              { title: "Načteme z veřejných dat", items: AUTO_DATA, line: "border-auto" },
              { title: "Doplníte vy", items: YOUR_DATA, line: "border-signal" },
            ].map((g) => (
              <div key={g.title}>
                <h3 className={`border-b-4 pb-3 text-lg ${g.line}`}>{g.title}</h3>
                <ul className="divide-y divide-line-soft">
                  {g.items.map((i) => (
                    <li key={i} className="py-3">
                      {i}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
          <p className="mt-8 max-w-[80ch] text-ink-soft">
            Vzorce a tabulky jsou porovnané s textem ČSN EN 62305-2 ed. 2 včetně změny Z1, {v.verified} z {v.total} položek. {RESULT_DISCLAIMER}{" "}
            <Link href="/metodika" className="link">
              Jak výpočet ověřujeme
            </Link>
          </p>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-4 py-16" id="cenik">
        <h2 className="type-wide text-[1.8rem] sm:text-[2.2rem]">Platíte až za dokument</h2>
        <p className="mt-3 max-w-[70ch] text-ink-soft">
          {texts.pricingIntro} Ceny jsou konečné{operator.vatPayer ? " včetně DPH" : ", provozovatel není plátcem DPH"}. Platit můžete kartou online nebo bankovním převodem.
        </p>
        <div className="mt-8">
          <PricingTable products={products} />
        </div>
        <p className="mt-4 text-sm">
          <Link href="/cenik" className="link">
            Podmínky tarifů a plateb
          </Link>
        </p>
      </section>

      <section className="mx-auto grid max-w-6xl gap-4 px-4 md:grid-cols-2">
        <Link href="/vnejsi-vlivy" className="flex items-center gap-5 rounded-md bg-[#0b3b36] p-6 text-white no-underline hover:bg-[#0f4a43]">
          <VvMark className="h-14 w-14 shrink-0" />
          <span>
            <span className="block text-xl font-bold">Protokol o určení vnějších vlivů</span>
            <span className="mt-1 block text-[0.95rem] text-[#c9ebe5]">Zdarma, bez registrace a s PDF ihned.</span>
          </span>
        </Link>
        <a
          href="https://fvsol.cz/?utm_source=aronline&utm_medium=web&utm_campaign=sluzby"
          rel="noopener"
          className="flex items-center gap-5 rounded-md bg-ink p-6 text-white no-underline hover:bg-[#22335a]"
        >
          <span>
            <span className="block text-xl font-bold">Projekt hromosvodu nebo FVE</span>
            <span className="mt-1 block text-[0.95rem] text-[#d6dfec]">Ukázala analýza, že je ochrana potřeba? Navrhne ji fvsol.cz.</span>
          </span>
        </a>
      </section>
    </>
  );
}
