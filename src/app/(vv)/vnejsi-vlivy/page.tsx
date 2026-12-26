import type { Metadata } from "next";
import Link from "next/link";
import { BUILDING_PATH, SamplePhoto } from "@/components/sample-photo";
import { VvPromoStrip } from "@/components/vv/chrome";
import { VV_PRODUCT_CODE } from "@/config/pricing";
import { SITE_URL } from "@/config/site";
import { evaluateSpace } from "@/core/vv/evaluate";
import { presetValues, VV_PRESETS } from "@/core/vv/presets";
import { getProduct } from "@/server/services/billing";

export const metadata: Metadata = {
  title: { absolute: "Protokol o určení vnějších vlivů online zdarma | VV online" },
  description:
    "Vyplňte protokol o určení vnějších vlivů podle ČSN 33 2000-5-51 ed. 3 online a zdarma. Komise, prostory, předvolby typických místností, vyhodnocení a doporučená opatření. PDF ihned.",
  alternates: { canonical: `${SITE_URL}/vnejsi-vlivy` },
  openGraph: {
    title: "Protokol o určení vnějších vlivů online zdarma",
    description: "Formulář pro komisi podle ČSN 33 2000-5-51 ed. 3 – PDF ihned a zdarma.",
    url: `${SITE_URL}/vnejsi-vlivy`,
  },
};

export const dynamic = "force-dynamic";

async function premiumPrice(): Promise<number> {
  try {
    const p = await getProduct(VV_PRODUCT_CODE);
    if (p?.active) return p.priceHaler / 100;
  } catch {
    /* výchozí cena */
  }
  return 99;
}

const STEPS: [string, string][] = [
  ["Objekt", "Stavba, adresa, objednatel a evidenční číslo."],
  ["Komise", "Předseda a členové s profesí. Každý na konci potvrdí."],
  ["Prostory", "Typ prostoru předvyplní vlivy, komise je upraví podle skutečnosti."],
  ["PDF ihned", "Vyhodnocení, opatření, krytí IP a podpisové řádky."],
];

/** Ukázka: předvolby vyhodnocené stejným kódem jako protokol. */
const EXAMPLES = ["normal", "bathroom", "boiler", "pv-roof"].map((id) => {
  const preset = VV_PRESETS.find((p) => p.id === id)!;
  return { id, label: preset.label, ev: evaluateSpace(presetValues(id)) };
});

/** Popisky prostorů v leteckém snímku (souřadnice snímku, viz SamplePhoto). */
const TAGS = [
  { id: "outdoor", title: "Střecha", x: 22, y: -84 },
  { id: "normal", title: "Kanceláře", x: 52, y: 22 },
  { id: "outdoor", title: "Náměstí", x: -128, y: 140 },
].map((t) => ({ ...t, ev: evaluateSpace(presetValues(t.id)) }));

function RoofTags() {
  return (
    <>
      <path d={BUILDING_PATH} fill="#f2b705" fillOpacity="0.12" stroke="#0b3b36" strokeWidth="7" strokeLinejoin="round" />
      <path d={BUILDING_PATH} fill="none" stroke="#ffd02e" strokeWidth="4" strokeLinejoin="round" />
      {TAGS.map((t) => (
        <g key={t.title} transform={`translate(${t.x} ${t.y})`}>
          <rect width="150" height="46" rx="5" fill={t.ev.normal ? "#1b7a48" : "#c62828"} stroke="#fff" strokeWidth="2" />
          <text x="10" y="19" fill="#fff" fontSize="14" fontWeight="700">
            {t.title}
          </text>
          <text x="10" y="36" fill="#fff" fontSize="12.5">
            {t.ev.normal ? "normální vlivy" : ["AA", "AD", "AQ"].map((k) => t.ev.abnormal.find((r) => r.influence.id === k)?.value).filter(Boolean).join(", ")}
          </text>
        </g>
      ))}
    </>
  );
}

const FAQ: [string, string][] = [
  [
    "Kdo vnější vlivy určuje?",
    "Komise složená z odborníků (projektant, revizní technik, zástupce investora nebo provozovatele, technolog). VV online je formulář – za určení odpovídá komise, každý její člen to na konci potvrdí.",
  ],
  [
    "Podle jaké normy?",
    "Kódy, meze a příznak normálního vlivu vycházejí z ČSN 33 2000-5-51 ed. 3 + Z1 + Z2, příloha ZA (tabulka ZA.1), včetně národních poznámek pro AD1, AE1 a BC2.",
  ],
  [
    "Co znamená abnormální prostor?",
    "Alespoň jeden posuzovaný vliv není považován za normální. U každého takového vlivu protokol uvede doporučené opatření a souhrnně minimální krytí IP.",
  ],
  [
    "Jak se k protokolu vrátím?",
    "Po vytvoření dostanete na e-mail odkaz. Přes něj protokol znovu stáhnete nebo upravíte. Profi protokoly najdete i po přihlášení v Moje protokoly.",
  ],
];

export default async function VvLandingPage() {
  const price = await premiumPrice();
  return (
    <>
      <section className="relative bg-[var(--vv-deep)] text-white">
        <SamplePhoto crop="wide" eager overlay={<RoofTags />} className="h-[260px] sm:h-[340px] lg:h-[660px] 2xl:h-[800px]" />
        <p className="absolute top-0 right-0 bg-[#0b3b36]/90 px-3 py-1.5 text-xs text-white lg:top-auto lg:bottom-0">Ilustrační ukázka, předvolby prostor. Ortofoto © ČÚZK</p>
        <div className="mx-auto max-w-6xl lg:pointer-events-none lg:absolute lg:inset-0 lg:flex lg:items-center lg:px-4">
          <div className="bg-[var(--vv-deep)] px-4 py-8 sm:px-8 lg:pointer-events-auto lg:w-[28.5rem] lg:rounded-md lg:py-9">
            <h1 className="type-wide text-[2.1rem] leading-[1.07] font-extrabold text-balance text-white sm:text-[2.55rem]">Protokol o vnějších vlivech za pět minut</h1>
            <p className="mt-4 text-[#c9ebe5]">
              Vyberete typ prostoru a hodnoty se předvyplní podle normy. Komise je projde, aplikace doplní opatření a minimální krytí IP.
            </p>
            <Link href="/vnejsi-vlivy/novy" className="vv-btn vv-btn-primary mt-6 h-14 w-full text-lg">
              Vyplnit protokol zdarma
            </Link>
            <p className="mt-4 text-[0.95rem] text-[#c9ebe5]">Bez registrace. ČSN 33 2000-5-51 ed. 3 + Z1 + Z2.</p>
          </div>
        </div>
      </section>

      <section className="bg-white">
        <div className="mx-auto max-w-6xl px-4 py-16">
          <h2 className="type-wide text-[1.8rem] text-[#0b3b36] sm:text-[2.2rem]">Každý prostor má hned verdikt</h2>
          <p className="mt-3 max-w-[65ch] text-ink-soft">Předvolby jsou výchozí návrh. Komise je posoudí a upraví podle skutečnosti.</p>
          <ul className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {EXAMPLES.map(({ id, label, ev }) => (
              <li key={id} className="flex flex-col overflow-hidden rounded-md bg-[var(--vv-bg)]">
                <p className={`px-5 py-3 text-lg font-bold text-white ${ev.normal ? "bg-ok" : "bg-bad"}`}>{ev.normal ? "Normální" : "Abnormální"}</p>
                <div className="flex flex-1 flex-col gap-3 p-5">
                  <h3 className="text-lg">{label}</h3>
                  <p className="flex-1 text-[0.95rem] text-ink-soft">
                    {ev.normal ? "Žádný vliv nevyžaduje zvláštní opatření." : `Nejsou normální: ${ev.abnormal.map((r) => r.value).join(", ")}`}
                  </p>
                  <p>
                    Minimální krytí <strong className="text-xl">{ev.minIp}</strong>
                  </p>
                </div>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section id="jak-to-funguje" className="scroll-mt-4 bg-signal text-[#0b3b36]">
        <div className="mx-auto max-w-6xl px-4 py-16">
          <h2 className="type-wide text-[1.8rem] sm:text-[2.2rem]">Čtyři kroky do hotového protokolu</h2>
          <ol className="mt-8 grid gap-x-8 gap-y-7 sm:grid-cols-2 lg:grid-cols-4">
            {STEPS.map(([t, d], i) => (
              <li key={t} className="border-t-4 border-[#0b3b36] pt-4">
                <h3 className="text-lg">
                  {i + 1}. {t}
                </h3>
                <p className="mt-1.5">{d}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section className="bg-white">
        <div className="mx-auto grid max-w-6xl items-start gap-x-16 gap-y-8 px-4 py-16 lg:grid-cols-[1fr_1.6fr]">
          <div>
            <h2 className="type-wide text-[1.8rem] text-[#0b3b36] sm:text-[2.2rem]">{VV_PRESETS.length} předvoleb prostor</h2>
            <p className="mt-4 text-ink-soft">Kódy, meze a normální hodnoty podle tabulky ZA.1 ČSN 33 2000-5-51 ed. 3 včetně českých poznámek k AD1, AE1 a BC2.</p>
          </div>
          <ul className="flex flex-wrap gap-2.5">
            {VV_PRESETS.map((p) => (
              <li key={p.id} className={`rounded-sm px-4 py-2.5 font-semibold ${p.id.startsWith("pv-") ? "bg-[#0f766e] text-white" : "bg-[#d3ebe6] text-[#0b3b36]"}`}>
                {p.label}
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-4 py-16">
        <h2 className="type-wide text-[1.8rem] text-[#0b3b36] sm:text-[2.2rem]">Zdarma, nebo Profi</h2>
        <div className="mt-8 grid overflow-hidden rounded-md md:grid-cols-2">
          <div className="flex flex-col gap-3.5 bg-[#d3ebe6] p-7">
            <h3 className="text-xl">Zdarma</h3>
            <p className="text-[2.4rem] leading-none font-extrabold">0 Kč</p>
            <ul className="list-disc space-y-1.5 pl-5">
              <li>Až 60 prostor a 9 členů komise v jednom protokolu</li>
              <li>Vyhodnocení, doporučená opatření a krytí IP</li>
              <li>PDF ihned a odkaz pro pozdější úpravy</li>
              <li>Jemný vodoznak a patička, PDF zamčené proti úpravám</li>
            </ul>
            <Link href="/vnejsi-vlivy/novy" className="vv-btn vv-btn-dark mt-auto">
              Vyplnit zdarma
            </Link>
          </div>
          <div className="flex flex-col gap-3.5 bg-[#0f766e] p-7 text-white">
            <h3 className="text-xl">Profi</h3>
            <p className="text-[2.4rem] leading-none font-extrabold">{price} Kč</p>
            <ul className="list-disc space-y-1.5 pl-5">
              <li>Bez vodoznaku, reklamní patičky a zámku</li>
              <li>Vaše logo v záhlaví protokolu</li>
              <li>Editovatelný Word (DOCX)</li>
              <li>Uložení do účtu (Moje protokoly)</li>
            </ul>
            <p className="text-sm">Profi se kupuje k hotovému protokolu – kartou, nebo kreditem z účtu.</p>
            <Link href="/vnejsi-vlivy/novy" className="vv-btn vv-btn-primary mt-auto">
              Vyplnit a odemknout Profi
            </Link>
          </div>
        </div>
      </section>

      <section className="bg-white">
        <div className="mx-auto max-w-6xl px-4 py-16">
          <h2 className="type-wide text-[1.8rem] text-[#0b3b36] sm:text-[2.2rem]">Časté otázky</h2>
          <dl className="mt-8 grid gap-x-16 gap-y-8 md:grid-cols-2">
            {FAQ.map(([q, a]) => (
              <div key={q}>
                <dt className="text-lg font-bold">{q}</dt>
                <dd className="mt-1.5 text-ink-soft">{a}</dd>
              </div>
            ))}
          </dl>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-4 pt-14">
        <h2 className="text-2xl text-[#0b3b36]">Co dál po protokolu</h2>
        <div className="mt-5">
          <VvPromoStrip campaign="landing-dole" />
        </div>
      </section>
    </>
  );
}
