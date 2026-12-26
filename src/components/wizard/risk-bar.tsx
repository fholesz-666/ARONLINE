"use client";

import { useMemo } from "react";
import { calculateScenario } from "@/core/risk/methodologies/csn-en-62305-2-ed2/calculate";
import { zEd2Input } from "@/core/risk/methodologies/csn-en-62305-2-ed2/schema";
import { fmtRisk } from "@/core/util/format";
import { calcOf } from "./use-project";
import type { ProjectData } from "@/domain/project";

const ORDER = ["L1", "L2", "L3", "L4"] as const;

/** „17×“, „1,7×“ – kolikrát riziko převyšuje přípustnou hodnotu. */
export function timesText(ratio: number): string {
  return `${ratio.toLocaleString("cs-CZ", { maximumFractionDigits: ratio >= 10 ? 0 : 1 })}×`;
}

/**
 * Pruh u spodního okraje průvodce: průběžný výsledek stejným výpočtem jako na serveru.
 * Dokud chybí povinné údaje, žádné číslo se neodhaduje – jen se řekne, kolik jich zbývá.
 */
export function RiskBar({ data, issueCount, children }: { data: ProjectData; issueCount: number; children: React.ReactNode }) {
  const worst = useMemo(() => {
    if (issueCount > 0) return null;
    const parsed = zEd2Input.safeParse(calcOf(data));
    if (!parsed.success) return null;
    try {
      const { risks } = calculateScenario(parsed.data, "designed");
      const all = ORDER.flatMap((k) => (risks[k] ? [{ key: k, ...risks[k]! }] : []));
      return all.sort((a, b) => b.total / b.tolerable - a.total / a.tolerable)[0] ?? null;
    } catch {
      return null;
    }
  }, [data, issueCount]);

  // bez zadaného vedení je výsledek předčasný – nikdy se neukazuje jako „vyhovuje“
  const noLines = (calcOf(data).lines ?? []).length === 0;
  const tone = worst && !(noLines && !worst.exceeds) ? (worst.exceeds ? "bg-bad" : "bg-ok") : "bg-ink";
  return (
    <div className={`sticky bottom-0 z-[900] text-white ${tone}`} data-testid="risk-bar">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-x-6 gap-y-2 px-4 py-3">
        <div className="min-w-0" aria-live="polite">
          {worst ? (
            <>
              <p className="text-lg leading-tight font-bold sm:text-xl">
                R{worst.key.slice(1)} = {fmtRisk(worst.total)}
              </p>
              <p className="text-sm">
                {worst.exceeds
                  ? `Průběžně: ${timesText(worst.total / worst.tolerable)} přípustná hodnota ${fmtRisk(worst.tolerable)}`
                  : noLines
                    ? "Zatím bez přívodních vedení – výsledek není úplný"
                    : `Průběžně vyhovuje, přípustná hodnota je ${fmtRisk(worst.tolerable)}`}
              </p>
            </>
          ) : (
            <p className="text-[0.95rem]">
              Do výpočtu zbývá doplnit údaje: <strong>{issueCount}</strong>
            </p>
          )}
        </div>
        <div className="flex gap-2">{children}</div>
      </div>
    </div>
  );
}
