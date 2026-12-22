"use client";

import { provenanceLabel } from "@/domain/provenance-labels";
import { Notice, OriginBadge } from "../../ui";
import { STEPS, stepForPath, type StepProps } from "../wizard";

export function StepReview({ data, update, issues, go }: StepProps) {
  const lineNames = new Map(((data.calc.lines as { id: string; name: string }[] | undefined) ?? []).map((l) => [l.id, l.name]));
  const prov = Object.entries(data.provenance).filter(([, m]) => m.origin !== "manual" || m.quality === "estimated" || !m.confirmed);
  const unconfirmed = prov.filter(([, m]) => !m.confirmed);

  return (
    <div className="space-y-8">
      {issues.length > 0 ? (
        <Notice tone="error" title={`Chybí nebo jsou chybné údaje (${issues.length})`}>
          <ul className="mt-1 list-disc space-y-0.5 pl-5">
            {issues.slice(0, 30).map((i) => (
              <li key={i.path + i.message}>
                <button className="link" onClick={() => go(stepForPath(i.path))}>
                  {STEPS.find((s) => s.slug === stepForPath(i.path))?.title}
                </button>
                : {i.message}
              </li>
            ))}
          </ul>
        </Notice>
      ) : (
        <Notice tone="ok">Všechny údaje potřebné pro výpočet jsou vyplněné.</Notice>
      )}

      <section>
        <div className="flex flex-wrap items-end justify-between gap-2">
          <h3 className="text-lg">Převzaté a předvyplněné údaje</h3>
          {unconfirmed.length > 0 && (
            <button
              className="btn btn-secondary px-3 py-1.5 text-sm"
              onClick={() =>
                update((d) => {
                  for (const [k] of unconfirmed) d.provenance[k] = { ...d.provenance[k], confirmed: true };
                })
              }
            >
              Potvrdit vše ({unconfirmed.length})
            </button>
          )}
        </div>
        <p className="mt-1 text-sm text-ink-soft">
          Potvrzením stvrzujete, že jste hodnotu ověřili. Nepotvrzené údaje se v dokumentu vypíší v upozorněních.
        </p>
        {prov.length === 0 ? (
          <p className="mt-3 text-ink-soft">Všechny údaje jste zadali ručně.</p>
        ) : (
          <div className="panel mt-3 overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-line text-left text-ink-soft">
                  <th className="px-3 py-2">Údaj</th>
                  <th className="px-3 py-2">Původ</th>
                  <th className="px-3 py-2">Zdroj</th>
                  <th className="px-3 py-2">Potvrzeno</th>
                </tr>
              </thead>
              <tbody>
                {prov.map(([k, m]) => (
                  <tr key={k} className="border-b border-line-soft last:border-0">
                    <td className="px-3 py-2">{provenanceLabel(k, lineNames)}</td>
                    <td className="px-3 py-2">
                      <OriginBadge origin={m.origin} confirmed={m.confirmed} source={m.source} />
                    </td>
                    <td className="px-3 py-2 text-ink-soft">
                      {m.source}
                      {m.quality === "estimated" ? " (odhad)" : ""}
                      {m.retrievedAt ? `, ${new Date(m.retrievedAt).toLocaleDateString("cs-CZ")}` : ""}
                    </td>
                    <td className="px-3 py-2">
                      <input
                        type="checkbox"
                        className="h-4 w-4"
                        aria-label={`Potvrdit ${provenanceLabel(k, lineNames)}`}
                        checked={m.confirmed}
                        onChange={(e) => update((d) => (d.provenance[k] = { ...d.provenance[k], confirmed: e.target.checked }))}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {issues.length === 0 && (
        <button className="btn btn-primary" onClick={() => go("vysledky")}>
          Spočítat riziko
        </button>
      )}
    </div>
  );
}
