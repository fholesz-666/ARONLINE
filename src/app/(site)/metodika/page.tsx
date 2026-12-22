import type { Metadata } from "next";
import { getVerificationSummary, listVerificationItems, NORMATIVE_DATA_HASH } from "@/core/risk/methodologies/csn-en-62305-2-ed2/verification";
import { CORE_VERSION } from "@/core/risk";
import { METHODOLOGIES } from "@/core/risk/registry";

export const metadata: Metadata = {
  title: "Metodika výpočtu rizika podle ČSN EN 62305-2",
  description: "Jak ARONLINE počítá riziko úderu blesku: tabulky a rovnice ČSN EN 62305-2 ed. 2, stav ověření a porovnání s programem Prozik.",
  alternates: { canonical: "/metodika" },
};

const STATUS: Record<string, string> = { unverified: "Neověřeno", verified: "Ověřeno", rejected: "Zamítnuto – k opravě" };

export default function MethodologyPage() {
  const items = listVerificationItems();
  const s = getVerificationSummary();
  return (
    <div className="mx-auto max-w-6xl px-4 py-12">
      <h1 className="text-3xl">Metodika a stav ověření výpočtu</h1>

      <section className="mt-8 grid gap-6 md:grid-cols-2">
        {Object.values(METHODOLOGIES).map((m) => (
          <div key={m.id} className="panel p-5">
            <h2 className="text-lg">{m.title}</h2>
            <p className="mt-1 text-sm text-ink-soft">{m.norm}</p>
            <p className="mt-3 text-sm">
              Stav:{" "}
              <strong className={m.status === "implemented" ? "text-ok" : "text-bad"}>
                {m.status === "implemented" ? "implementováno" : "neimplementováno"}
              </strong>
              {m.effectiveFrom && <> · účinnost od {new Date(m.effectiveFrom).toLocaleDateString("cs-CZ")}</>}
              {m.usableUntil && <> · použitelné do {new Date(m.usableUntil).toLocaleDateString("cs-CZ")}</>}
            </p>
            <ul className="mt-3 list-disc space-y-1.5 pl-5 text-sm text-ink-soft">
              {m.notes.map((n) => (
                <li key={n}>{n}</li>
              ))}
            </ul>
          </div>
        ))}
      </section>

      <section className="mt-10" id="rozdily">
        <h2 className="text-xl">Rozdíly proti programu OEZ Prozik</h2>
        <p className="mt-2 max-w-[75ch] text-ink-soft">
          Porovnali jsme výsledek s protokolem programu Prozik 2.60 pro skutečnou stavbu mateřské školy. Celkové riziko R1 se lišilo o 0,2 %, což odpovídá zaokrouhlení NG v protokolu.
          Rozdíly mohou vzniknout v těchto bodech:
        </p>
        <ul className="mt-3 max-w-[75ch] list-disc space-y-1.5 pl-5 text-ink-soft">
          <li>
            <strong>Hustota úderů NG z bouřkových dnů:</strong> příloha A normy uvádí NG ≈ 0,1 · Td (výchozí v ARONLINE), Prozik používá NG = 0,04 · Td<sup>1,25</sup> podle
            ČSN 33 2000-4-443. V aplikaci lze zvolit obojí.
          </li>
          <li>
            <strong>Vedení s vícenásobně uzemněným vodičem PEN:</strong> ARONLINE počítá CLI = 0,2 podle tab. B.4, Prozik v porovnávaném protokolu použil 1. Projeví se u složky RZ.
          </li>
          <li>
            <strong>Stíněný vnitřní kabel:</strong> KS3 = 0,0001 platí podle tab. B.5 jen při pospojování stínění na obou koncích.
          </li>
        </ul>
      </section>

      <section className="mt-10">
        <h2 className="text-xl">Ověření normových tabulek a vzorců</h2>
        <p className="mt-2 max-w-[75ch] text-ink-soft">
          Hodnoty součinitelů a pravděpodobností i čísla rovnic byly 20. 10. 2026 porovnány s textem ČSN EN 62305-2 ed. 2 (únor 2013) včetně změny Z1
          (říjen 2025). Výpočet byl dále porovnán s protokoly programu OEZ Prozik. Výsledek aplikace je přesto orientační odhad – kontrolu vstupů a výsledku
          provádí zpracovatel s odpovídající kvalifikací (viz obchodní podmínky).
        </p>
        <p className="mt-3 text-sm">
          Ověřeno <strong>{s.verified}</strong> z {s.total} · verze jádra {CORE_VERSION} · otisk normativních dat <code>{NORMATIVE_DATA_HASH}</code>
        </p>
        <div className="mt-5 overflow-x-auto">
          <table className="table-tech bg-sheet">
            <thead>
              <tr>
                <th>Položka</th>
                <th>Odkaz do normy</th>
                <th>Veřejný zdroj</th>
                <th>Stav</th>
              </tr>
            </thead>
            <tbody>
              {items.map((i) => (
                <tr key={i.id}>
                  <td>
                    <span className="font-semibold">{i.symbol}</span> – {i.kind === "table" ? i.title : <span className="text-ink-soft">{i.title}</span>}
                  </td>
                  <td className="whitespace-nowrap">{i.normRef}</td>
                  <td>
                    {i.publicSources.length
                      ? i.publicSources.map((p) => (
                          <a key={p.title} href={p.url} className="link block" rel="noopener">
                            {p.title}
                            {p.locator ? `, ${p.locator}` : ""}
                          </a>
                        ))
                      : "–"}
                  </td>
                  <td className={i.verification.status === "verified" ? "text-ok" : "text-bad"}>{STATUS[i.verification.status]}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
