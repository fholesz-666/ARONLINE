"use client";

import dynamic from "next/dynamic";
import { useMemo, useState, type ReactNode } from "react";
import { LINE_PRESETS } from "@/catalog";
import { MAX_ADJACENT_STRUCTURES } from "@/core/risk/methodologies/csn-en-62305-2-ed2/schema";
import * as T from "@/core/risk/methodologies/csn-en-62305-2-ed2/tables";
import { fmtNum } from "@/core/util/format";
import { cdSuggestionFor, hilltopHint, lengthToNeighbour, NEAREST_LIMIT, neighbourInfos, routeStart, type NeighbourInfo } from "@/domain/network";
import type { ProjectData } from "@/domain/project";
import { Disclosure, Notice, NumberInput, OriginBadge, SelectInput } from "../../ui";
import { autoCd, connectNeighbour, createLine, LINE_COLORS, syncNeighbourHeight } from "../network-actions";
import { CD_OPTIONS } from "../options";
import { calcOf, manual, setProvenance } from "../use-project";
import { issueFor, type StepProps } from "../wizard";

const SiteMap = dynamic(() => import("../site-map"), { ssr: false, loading: () => <div className="h-[320px] border border-line bg-line-soft sm:h-[420px]" /> });

const NEW_POWER = "__new_power";
const NEW_TLC = "__new_tlc";
const NONE = "__none";

function Chip({ tone, children }: { tone: "ok" | "warn" | "muted" | "info"; children: ReactNode }) {
  const cls = { ok: "bg-ok-soft text-ok", warn: "bg-signal-soft text-preset", muted: "bg-line-soft text-ink-soft", info: "bg-auto-soft text-auto" }[tone];
  return <span className={`inline-flex items-center rounded-sm px-1.5 py-0.5 text-xs font-semibold ${cls}`}>{children}</span>;
}

export function StepSurroundings({ data, update, issues, go }: StepProps) {
  const calc = calcOf(data);
  const H = typeof calc.structure?.H === "number" && calc.structure.H > 0 ? calc.structure.H : null;
  const lines = calc.lines ?? [];
  const b = data.site.building;
  const [msg, setMsg] = useState<string | null>(null);
  const infos = useMemo(() => neighbourInfos(data.site, H), [data.site, H]);
  const nearest = infos.slice(0, NEAREST_LIMIT);
  const restWithin = infos.slice(NEAREST_LIMIT).filter((n) => n.within3H);
  const suggestion = b ? cdSuggestionFor(data.site, H) : null;
  const cd = calc.structure?.cd;
  const cdMeta = data.provenance["calc.structure.cd"];
  const hill = hilltopHint(data.site.terrain ?? null);

  const setCd = (key: T.CdKey, origin: "manual" | "auto") =>
    update((d) => {
      const c = calcOf(d);
      c.structure ??= {};
      c.structure.cd = key;
      if (origin === "manual") setProvenance(d, "calc.structure.cd", manual());
      else {
        setProvenance(d, "calc.structure.cd", null);
        autoCd(d);
      }
    });

  const editNeighbour = (id: string, fn: (n: ProjectData["site"]["neighbours"][number]) => void) =>
    update((d) => {
      const n = d.site.neighbours.find((x) => x.id === id);
      if (!n) return;
      fn(n);
      syncNeighbourHeight(d, id);
      autoCd(d);
    });

  const setConnection = (n: NeighbourInfo, v: string) => {
    setMsg(null);
    if (v === NONE) {
      if (n.lineId) update((d) => void connectNeighbour(d, n.lineId!, null));
      return;
    }
    // kontrola limitu předem (z aktuálních dat) – úprava dat pak proběhne bez chyby
    const otherAdjacent = lines.filter((l) => l.adjacentStructure != null && l.id !== v).length;
    if (otherAdjacent >= MAX_ADJACENT_STRUCTURES) {
      setMsg(`Lze zadat nejvýše ${MAX_ADJACENT_STRUCTURES} sousedních budov připojených vedením.`);
      return;
    }
    if (v === NEW_POWER || v === NEW_TLC) {
      const preset = LINE_PRESETS.find((p) => p.key === (v === NEW_POWER ? "link_power_buried" : "link_tlc_buried"));
      if (!preset) return;
      update((d) => {
        const id = createLine(d, preset.values, `${preset.short} ${n.rank}`, {
          lengthM: lengthToNeighbour(n.distance),
          lengthSource: "Vzdálenost obrysů budov v mapě (RÚIAN)",
          systemPreset: preset.systemPreset,
        });
        connectNeighbour(d, id, n.id);
      });
      return;
    }
    update((d) => void connectNeighbour(d, v, n.id));
  };

  const lineName = (id: string | null) => lines.find((l) => l.id === id)?.name ?? null;
  const lineColor = (id: string | null) => {
    const i = lines.findIndex((l) => l.id === id);
    return i >= 0 ? LINE_COLORS[i % LINE_COLORS.length] : null;
  };

  const routes = lines.flatMap((l, i) => {
    const pts = data.site.lineRoutes?.[l.id] ?? [];
    const start = b ? routeStart(pts, b.footprint) : null;
    return pts.length && start ? [{ id: l.id, points: [start, ...pts], color: LINE_COLORS[i % LINE_COLORS.length], label: l.name }] : [];
  });

  return (
    <div className="space-y-6">
      {!data.site.location && (
        <Notice tone="info">
          Okolní budovy se načtou po výběru objektu v mapě v kroku{" "}
          <button className="link font-semibold" onClick={() => go("objekt")}>
            Objekt
          </button>
          . Součinitel polohy můžete zvolit i ručně.
        </Notice>
      )}

      {/* --- Součinitel polohy ------------------------------------------------ */}
      <section className="panel space-y-4 p-4 sm:p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="type-wide text-xs font-bold tracking-wide text-muted uppercase">Poloha objektu</p>
            <p className="mt-1 text-2xl font-semibold">
              {cd ? (
                <>
                  CD = {fmtNum(T.TABLE_CD.rows[cd].value)}
                  <span className="ml-2 align-middle text-base font-normal text-ink-soft">{T.TABLE_CD.rows[cd].label}</span>
                </>
              ) : (
                "Nezvoleno"
              )}
            </p>
          </div>
          {cdMeta && <OriginBadge origin={cdMeta.origin} confirmed={cdMeta.confirmed} source={cdMeta.source} />}
        </div>
        {suggestion && (
          <p className="text-sm text-ink-soft">
            {cdMeta?.origin === "auto" && cd === suggestion.key ? "Určeno automaticky z okolních budov: " : "Návrh z okolních budov: "}
            {suggestion.reason}{" "}
            {cd !== suggestion.key && (
              <button className="link font-semibold" onClick={() => setCd(suggestion.key, "auto")}>
                Použít návrh ({T.TABLE_CD.rows[suggestion.key].label.toLowerCase()})
              </button>
            )}
          </p>
        )}
        {b && !H && <Notice tone="warning">Zadejte výšku objektu v kroku Objekt – bez ní nelze posoudit okruh 3H.</Notice>}
        {hill && <Notice tone="warning">{hill}</Notice>}
        <SelectInput
          label="Součinitel polohy objektu CD"
          value={cd ?? null}
          onChange={(v) => setCd(v, "manual")}
          options={CD_OPTIONS}
          error={issueFor(issues, "structure.cd")}
          help="Ruční volba má přednost před návrhem. Objekt na vrcholu kopce (CD = 2) posuďte sami – podle terénu aplikace jen upozorní."
        />
      </section>

      {/* --- Okolní budovy ---------------------------------------------------- */}
      {b && (
        <div className="grid gap-5 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]">
          <div className="lg:sticky lg:top-4 lg:self-start">
            <SiteMap
              location={data.site.location}
              main={{ id: b.id, footprint: b.footprint }}
              neighbours={infos.map((n) => ({
                id: n.id,
                footprint: n.footprint,
                include: n.include,
                number: n.rank <= NEAREST_LIMIT ? n.rank : undefined,
                highlight: n.lineId != null,
                label: `${fmtNum(n.distance)} m${n.H != null ? ` · výška ≈ ${fmtNum(n.H)} m` : ""}`,
              }))}
              radiusM={H ? 3 * H + Math.max(b.length ?? 0, b.width ?? 0) / 2 : null}
              routes={routes}
            />
            <p className="mt-1.5 text-xs text-muted">
              Žlutě objekt, modře a s číslem nejbližší budovy, zeleně budovy propojené vedením, čárkovaně okruh 3H{H ? ` (${fmtNum(3 * H)} m)` : ""}. © ČÚZK
            </p>
          </div>

          <div className="space-y-3">
            <div>
              <h3 className="text-lg">Nejbližší budovy</h3>
              <p className="text-sm text-ink-soft">
                {nearest.length ? `Zobrazeno ${nearest.length} nejbližších.` : "V okolí nejsou žádné budovy."} Ověřte výšku a u budov propojených s objektem kabelem (garáž, dílna, sousední dům) zvolte
                vedení.
              </p>
            </div>
            {msg && <Notice tone="error">{msg}</Notice>}
            <ol className="space-y-2.5">
              {nearest.map((n) => {
                const color = lineColor(n.lineId);
                return (
                  <li key={n.id} className={`panel p-3 ${n.lineId ? "border-ok" : ""} ${n.include ? "" : "opacity-70"}`}>
                    <div className="flex items-start gap-3">
                      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-ink text-sm font-bold text-white">{n.rank}</span>
                      <div className="min-w-0 flex-1">
                        <p className="font-semibold">
                          {n.distance < 0.5 ? "Přiléhá k objektu" : `${fmtNum(n.distance)} m od objektu`}
                          <span className="font-normal text-muted"> · {n.L > 0 ? `${fmtNum(n.L)} × ${fmtNum(n.W)} m` : "rozměry neznámé"}</span>
                        </p>
                        <div className="mt-1 flex flex-wrap gap-1">
                          {n.within3H == null ? null : n.within3H ? <Chip tone="info">v okruhu 3H</Chip> : <Chip tone="muted">mimo 3H</Chip>}
                          {n.compare === "higher" ? <Chip tone="warn">vyšší než objekt</Chip> : n.compare === "same_or_lower" ? <Chip tone="muted">stejná nebo nižší</Chip> : <Chip tone="warn">výška neznámá</Chip>}
                          {!n.include && <Chip tone="muted">nezapočítává se</Chip>}
                        </div>
                      </div>
                      <label className="flex shrink-0 items-center gap-1.5 text-sm text-ink-soft">
                        <input
                          type="checkbox"
                          className="h-4 w-4 accent-[#14213d]"
                          checked={n.include}
                          onChange={(e) => editNeighbour(n.id, (x) => (x.include = e.target.checked))}
                          aria-label={`Započítat budovu ${n.rank} do posouzení polohy`}
                        />
                        Započítat
                      </label>
                    </div>
                    <div className="mt-3 grid gap-3 sm:grid-cols-[9rem_minmax(0,1fr)]">
                      <NumberInput
                        label={`Výška budovy ${n.rank}`}
                        unit="m"
                        value={n.H}
                        placeholder="neznámá"
                        onChange={(v) => editNeighbour(n.id, (x) => (x.heightManual = v != null && v > 0 && v < 500 ? v : null))}
                        help={n.heightSource === "manual" ? "zadáno ručně" : n.heightSource === "estimate" ? "odhad z výškopisu" : "doplňte"}
                      />
                      <div>
                        <SelectInput
                          label="Propojení s objektem"
                          value={n.lineId ?? NONE}
                          onChange={(v) => setConnection(n, v)}
                          options={[
                            { value: NONE, label: "Nepropojena" },
                            ...lines.map((l) => ({ value: l.id, label: `Vedení: ${l.name}`, group: "Existující vedení" })),
                            { value: NEW_POWER, label: "+ Nový silový kabel do této budovy", group: "Přidat vedení" },
                            { value: NEW_TLC, label: "+ Nový datový kabel do této budovy", group: "Přidat vedení" },
                          ]}
                          help={
                            n.lineId ? (
                              <>
                                <span className="mr-1 inline-block h-2.5 w-2.5 rounded-full align-middle" style={{ background: color ?? "#2e7d4f" }} />
                                Údery do budovy se započítají přes vedení „{lineName(n.lineId)}“ (NDJ).{" "}
                                <button className="link" onClick={() => go("vedeni")}>
                                  Upravit vedení
                                </button>
                              </>
                            ) : (
                              "Budova ovlivňuje jen polohu CD. Vedení zvolte, jen pokud ji s objektem spojuje kovový kabel."
                            )
                          }
                        />
                      </div>
                    </div>
                  </li>
                );
              })}
            </ol>
            {restWithin.length > 0 && (
              <Disclosure title={`Další budovy v okruhu 3H (${restWithin.length})`} summary="započítávají se do návrhu CD">
                <ul className="divide-y divide-line-soft text-sm">
                  {restWithin.map((n) => (
                    <li key={n.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-1.5">
                      <label className="flex items-center gap-1.5">
                        <input type="checkbox" className="h-4 w-4 accent-[#14213d]" checked={n.include} onChange={(e) => editNeighbour(n.id, (x) => (x.include = e.target.checked))} />
                        {fmtNum(n.distance)} m
                      </label>
                      <span className="text-muted">{n.H != null ? `výška ≈ ${fmtNum(n.H)} m` : "výška neznámá"}</span>
                      {n.compare === "higher" && <Chip tone="warn">vyšší</Chip>}
                    </li>
                  ))}
                </ul>
              </Disclosure>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
