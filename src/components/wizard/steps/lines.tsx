"use client";

import dynamic from "next/dynamic";
import { useEffect, useMemo, useRef, useState } from "react";
import { LINE_PRESET_GROUPS, LINE_PRESETS, NON_METALLIC_NOTE, type LinePreset } from "@/catalog";
import { MAX_ADJACENT_STRUCTURES, type LineInput } from "@/core/risk/methodologies/csn-en-62305-2-ed2/schema";
import * as T from "@/core/risk/methodologies/csn-en-62305-2-ed2/tables";
import { fmtNum } from "@/core/util/format";
import {
  autoLineName,
  BONDED_SHIELDS,
  describeLine,
  NEAREST_LIMIT,
  neighbourInfos,
  roofPvLength,
  routeLength,
  routeStart,
  SHIELD_KINDS,
  shieldKeyFor,
  shieldKindOf,
  snapToFootprint,
  suggestEnvironment,
  withInstallation,
  type NeighbourInfo,
} from "@/domain/network";
import type { LonLat } from "@/domain/geometry";
import type { FieldMeta } from "@/domain/project";
import { api, ApiError } from "@/lib/api";
import { Checkbox, Disclosure, Notice, NumberInput, OriginBadge, Segmented, SelectInput, TextInput } from "../../ui";
import { connectNeighbour, createLine, LINE_COLORS, LINE_SOURCE_OPTIONS, lineSourceKey, removeLine } from "../network-actions";
import { CD_OPTIONS } from "../options";
import { calcOf, manual, setProvenance } from "../use-project";
import { issueFor, type StepProps } from "../wizard";

const SiteMap = dynamic(() => import("../site-map"), { ssr: false, loading: () => <div className="h-[280px] border border-line bg-line-soft sm:h-[360px]" /> });

type Template = { id: string; name: string; data: Omit<LineInput, "id"> };

/** Rychlé přidání nejčastějších vedení (dlaždice). */
const QUICK: { key: string; title: string; text: string; icon: "bolt" | "sun" | "phone" | "link" | "hv" }[] = [
  { key: "lv_buried_pen", title: "Elektřina z distribuční sítě", text: "přípojka NN – kabel v zemi", icon: "bolt" },
  { key: "pv_roof_dc", title: "FVE na střeše", text: "kabely od panelů ke střídači", icon: "sun" },
  { key: "tlc_buried_unshielded", title: "Telefon / internet", text: "metalický kabel (xDSL)", icon: "phone" },
  { key: "link_power_buried", title: "Kabel do jiné budovy", text: "garáž, dílna, sousední dům", icon: "link" },
  { key: "pv_ground_buried", title: "FVE na pozemku", text: "kabel v zemi od pole panelů", icon: "sun" },
  { key: "hv_buried_transformer", title: "VN s vlastní trafostanicí", text: "přípojka VN, trafo VN/NN", icon: "hv" },
];

function Icon({ name }: { name: (typeof QUICK)[number]["icon"] }) {
  const common = { width: 22, height: 22, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 2, strokeLinecap: "round" as const, strokeLinejoin: "round" as const, "aria-hidden": true };
  switch (name) {
    case "bolt":
      return (
        <svg {...common}>
          <path d="M13 2 4 14h7l-1 8 9-12h-7l1-8z" />
        </svg>
      );
    case "sun":
      return (
        <svg {...common}>
          <rect x="3" y="8" width="18" height="10" rx="1" />
          <path d="M3 13h18M9 8v10M15 8v10M12 3v2M7 4l1 2M17 4l-1 2" />
        </svg>
      );
    case "phone":
      return (
        <svg {...common}>
          <path d="M5 12a10 10 0 0 1 14 0M8.5 15.5a5 5 0 0 1 7 0M12 19h.01" />
        </svg>
      );
    case "link":
      return (
        <svg {...common}>
          <path d="M3 21V11l5-4 5 4v10M13 21v-6l4-3 4 3v6M8 15h0M13 18h0" />
          <path d="M8 21v-4M3 21h18" />
        </svg>
      );
    default:
      return (
        <svg {...common}>
          <path d="M12 2v20M5 6h14M7 11h10M4 6l-1 4M20 6l1 4M9 22l3-6 3 6" />
        </svg>
      );
  }
}

const CE_SEGMENTS = (Object.entries(T.TABLE_CE.rows) as [T.CeKey, T.TableRow][]).map(([value, r]) => ({
  value,
  label: { rural: "Venkov", suburban: "Předměstí", urban: "Město", urban_tall: "Město, budovy > 20 m" }[value],
  hint: `CE = ${fmtNum(r.value)}`,
  title: r.label,
}));

const RS_SEGMENTS = [
  { value: "rs_le_1" as const, label: "RS ≤ 1 Ω/km" },
  { value: "rs_1_5" as const, label: "1–5 Ω/km" },
  { value: "rs_5_20" as const, label: "5–20 Ω/km" },
];

function lengthHelp(l: LineInput) {
  if (l.adjacentStructure) return "Od objektu k sousední budově, ve které vedení končí.";
  if (l.lineType === "hv_with_transformer") return "Od objektu k trafostanici nebo rozvodně VN.";
  if (l.service === "tlc")
    return "Od objektu k uzlu sítě – telekomunikační ústředně nebo aktivnímu zařízení (DSLAM, multiplexer). Rozvaděč, skříň ani sloup uzlem nejsou. Neznámá délka → 1 000 m.";
  return "Od objektu k uzlu sítě – transformátoru VN/NN (trafostanici). Přípojková skříň ani sloup NN uzlem nejsou. U FVE od pole panelů. Neznámá délka → 1 000 m.";
}

export function StepLines({ data, update, issues, go }: StepProps) {
  const calc = calcOf(data);
  const lines = calc.lines ?? [];
  const st = calc.structure ?? {};
  const H = typeof st.H === "number" && st.H > 0 ? st.H : null;
  const b = data.site.building;
  const [templates, setTemplates] = useState<Template[]>([]);
  const [msg, setMsg] = useState<string | null>(null);
  const [pickTarget, setPickTarget] = useState(false);
  const [measuring, setMeasuring] = useState<{ lineId: string; points: LonLat[]; endId?: string } | null>(null);
  const mapRef = useRef<HTMLDivElement>(null);
  const allNb = useMemo(() => neighbourInfos(data.site, H), [data.site, H]);
  const near = useMemo(() => allNb.slice(0, NEAREST_LIMIT), [allNb]);
  const env = useMemo(() => suggestEnvironment(data.site, H), [data.site, H]);
  const adjacentCount = lines.filter((l) => l.adjacentStructure != null).length;

  useEffect(() => {
    api<{ templates: Template[] }>("/api/templates?kind=LINE")
      .then((r) => setTemplates(r.templates))
      .catch(() => undefined);
  }, []);

  /* --- přidání vedení ------------------------------------------------- */
  const addPreset = (pr: LinePreset, opts: { neighbour?: NeighbourInfo | "manual" } = {}) => {
    setMsg(null);
    if (opts.neighbour && adjacentCount >= MAX_ADJACENT_STRUCTURES) {
      setMsg(`Lze zadat nejvýše ${MAX_ADJACENT_STRUCTURES} sousedních budov připojených vedením.`);
      return;
    }
    const roof = pr.key === "pv_roof_dc" ? roofPvLength(st.L, st.W, H) : null;
    const nb = opts.neighbour && opts.neighbour !== "manual" ? opts.neighbour : null;
    update((d) => {
      const id = createLine(d, pr.values, nb ? `${pr.short} ${nb.rank}` : pr.short, {
        askLength: !nb && !roof && pr.askLength === true,
        lengthM: nb ? Math.max(1, Math.round(nb.distance * 10) / 10) : (roof ?? pr.lengthM ?? null),
        lengthSource: nb ? "Vzdálenost obrysů budov v mapě (RÚIAN)" : roof ? "Odhad z rozměrů objektu (L/2 + W/2 + H) – ověřte podle projektu FVE" : undefined,
        systemPreset: pr.systemPreset,
      });
      if (nb) connectNeighbour(d, id, nb.id);
      else if (opts.neighbour === "manual") {
        const line = calcOf(d).lines!.find((l) => l.id === id)!;
        line.adjacentStructure = { L: 10, W: 10, H: 6, cd: "surrounded_same_or_lower" };
        setProvenance(d, `calc.lines.${id}.adjacent`, { origin: "default", source: "Výchozí rozměry sousední budovy 10 × 10 × 6 m – zadejte skutečné", confirmed: false });
      }
    });
    setPickTarget(false);
  };

  const quickClick = (key: string) => {
    const pr = LINE_PRESETS.find((p) => p.key === key);
    if (!pr) return;
    if (key === "link_power_buried") {
      setPickTarget((v) => !v);
      return;
    }
    addPreset(pr);
  };

  const setLine = (id: string, patch: Partial<LineInput>, extra?: (d: Parameters<Parameters<typeof update>[0]>[0]) => void) =>
    update((d) => {
      const c = calcOf(d);
      c.lines = (c.lines ?? []).map((l) => (l.id === id ? { ...l, ...patch } : l));
      extra?.(d);
    });

  /* --- měření trasy v mapě -------------------------------------------- */
  const startMeasure = (lineId: string) => {
    setMeasuring({ lineId, points: [] });
    setTimeout(() => mapRef.current?.scrollIntoView({ behavior: "smooth", block: "center" }), 50);
  };
  const finishMeasure = () => {
    if (!measuring || !b) return setMeasuring(null);
    const { lineId, points: pts } = measuring;
    let endId = measuring.endId;
    setMeasuring(null);
    if (!pts.length) return;
    if (endId) {
      const line = lines.find((l) => l.id === lineId);
      if (line && !line.adjacentStructure && adjacentCount >= MAX_ADJACENT_STRUCTURES) {
        setMsg(`Lze zadat nejvýše ${MAX_ADJACENT_STRUCTURES} sousedních budov připojených vedením – délka se uloží bez propojení.`);
        endId = undefined;
      }
    }
    update((d) => {
      const line = calcOf(d).lines?.find((l) => l.id === lineId);
      if (!line) return;
      d.site.lineRoutes ??= {};
      d.site.lineRoutes[lineId] = pts.slice(0, 60);
      line.lengthM = Math.max(1, routeLength(pts, b.footprint));
      setProvenance(d, `calc.lines.${lineId}.length`, { origin: "auto", source: "Změřeno v mapě podle zakreslené trasy", quality: "estimated", confirmed: false });
      if (endId) connectNeighbour(d, lineId, endId);
    });
  };
  const measuringLine = measuring ? lines.find((l) => l.id === measuring.lineId) : null;
  const liveLength = measuring && b ? routeLength(measuring.points, b.footprint) : 0;

  const routes = b
    ? lines.flatMap((l, i) => {
        const pts = measuring?.lineId === l.id ? measuring.points : (data.site.lineRoutes?.[l.id] ?? []);
        const start = routeStart(pts, b.footprint);
        return pts.length && start ? [{ id: l.id, points: [start, ...pts], color: LINE_COLORS[i % LINE_COLORS.length], active: measuring?.lineId === l.id, label: l.name }] : [];
      })
    : [];

  /* --- panely ---------------------------------------------------------- */
  const quickPanel = (
    <div className="panel p-4">
      <p className="font-semibold">{lines.length === 0 ? "Jaké sítě do objektu vstupují?" : "Přidat další vedení"}</p>
      <p className="mt-0.5 text-sm text-ink-soft">Klepněte na síť – parametry se předvyplní a níže je jednoduše upravíte. Každé vedení zadejte zvlášť.</p>
      <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3">
        {QUICK.map((q) => (
          <button
            key={q.key}
            type="button"
            onClick={() => quickClick(q.key)}
            aria-expanded={q.key === "link_power_buried" ? pickTarget : undefined}
            className={`flex min-h-[4.5rem] items-start gap-2.5 rounded-sm border p-3 text-left transition-colors hover:border-ink ${q.key === "link_power_buried" && pickTarget ? "border-ink bg-line-soft" : "border-line bg-sheet"}`}
          >
            <span className="mt-0.5 shrink-0 text-ink-soft">
              <Icon name={q.icon} />
            </span>
            <span className="min-w-0">
              <span className="block leading-tight font-semibold">{q.title}</span>
              <span className="mt-0.5 block text-xs leading-snug text-muted">{q.text}</span>
            </span>
          </button>
        ))}
      </div>

      {pickTarget && (
        <div className="mt-3 border-t border-line-soft pt-3">
          <p className="text-sm font-semibold">Do které budovy kabel vede?</p>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {near.map((n) => (
              <button
                key={n.id}
                type="button"
                className="btn btn-secondary px-2.5 py-1.5 text-sm font-normal"
                disabled={n.lineId != null}
                title={n.lineId ? "Budova už je propojena jiným vedením" : undefined}
                onClick={() => addPreset(LINE_PRESETS.find((p) => p.key === "link_power_buried")!, { neighbour: n })}
              >
                <span className="font-semibold">Budova {n.rank}</span> · {fmtNum(n.distance)} m{n.H != null ? ` · ${fmtNum(n.H)} m vys.` : ""}
              </button>
            ))}
            <button
              type="button"
              className="btn btn-secondary px-2.5 py-1.5 text-sm font-normal"
              onClick={() => addPreset(LINE_PRESETS.find((p) => p.key === "link_power_buried")!, { neighbour: "manual" })}
            >
              Budova není v mapě – zadám rozměry
            </button>
          </div>
          {near.length === 0 && <p className="mt-1.5 text-xs text-muted">Okolní budovy se zobrazí po výběru objektu v mapě (krok Objekt).</p>}
        </div>
      )}

      <div className="mt-4">
      <Disclosure title="Další typy vedení a moje šablony" summary="venkovní přípojka, stíněný telekom. kabel…">
        <div className="grid gap-4 md:grid-cols-2">
          {LINE_PRESET_GROUPS.map((g) => (
            <div key={g}>
              <p className="type-wide text-xs font-bold tracking-wide text-muted uppercase">{g}</p>
              <div className="mt-1.5 grid gap-1.5">
                {LINE_PRESETS.filter((pr) => pr.group === g).map((pr) => (
                  <button
                    key={pr.key}
                    className="btn btn-secondary h-auto flex-col items-start justify-start gap-0.5 py-2 text-left text-sm font-normal whitespace-normal"
                    onClick={() => (pr.key === "link_power_buried" ? setPickTarget(true) : addPreset(pr))}
                    title={`${pr.label}. ${pr.basis}`}
                  >
                    <span className="font-semibold">+ {pr.short}</span>
                    <span className="text-xs text-muted">{pr.help}</span>
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>
        {templates.length > 0 && (
          <div className="border-t border-line-soft pt-3">
            <p className="type-wide text-xs font-bold tracking-wide text-muted uppercase">Moje šablony</p>
            <div className="mt-1.5 flex flex-wrap gap-1.5">
              {templates.map((t) => (
                <button
                  key={t.id}
                  className="btn btn-secondary px-2.5 py-1 text-sm font-normal"
                  onClick={() => update((d) => void createLine(d, t.data, t.data.name || t.name, { fromTemplate: true, lengthM: t.data.lengthM ?? null }))}
                >
                  + {t.name}
                </button>
              ))}
            </div>
          </div>
        )}
      </Disclosure>
      </div>
    </div>
  );

  const mapPanel = b ? (
    <div ref={mapRef} className="space-y-2">
      {measuring && measuringLine ? (
        <div className="flex flex-wrap items-center gap-2 border-l-4 border-signal bg-signal-soft px-3 py-2 text-sm" role="status">
          <span className="min-w-0 flex-1">
            <strong>Kreslíte trasu „{measuringLine.name}“</strong> –{" "}
            {measuring.endId
              ? `trasa končí v budově ${near.find((n) => n.id === measuring.endId)?.rank ?? ""} (po potvrzení se s ní vedení propojí).`
              : "klepejte do mapy od objektu k uzlu sítě (trafostanice VN/NN, telekom. ústředna / DSLAM). Klepnutím na číslovanou budovu trasu ukončíte v ní."}
            <span className="ml-1 font-semibold whitespace-nowrap">Délka: {fmtNum(liveLength, 4)} m</span>
          </span>
          <span className="flex gap-1.5">
            <button className="btn btn-secondary px-2.5 py-1 text-sm" disabled={!measuring.points.length} onClick={() => setMeasuring({ ...measuring, points: measuring.points.slice(0, -1), endId: undefined })}>
              Zpět o bod
            </button>
            <button className="btn btn-primary px-2.5 py-1 text-sm" disabled={!measuring.points.length} onClick={finishMeasure}>
              Hotovo
            </button>
            <button className="btn btn-ghost px-2.5 py-1 text-sm" onClick={() => setMeasuring(null)}>
              Zrušit
            </button>
          </span>
        </div>
      ) : null}
      <SiteMap
        location={data.site.location}
        main={{ id: b.id, footprint: b.footprint }}
        neighbours={near.map((n) => ({ id: n.id, footprint: n.footprint, include: true, number: n.rank, highlight: n.lineId != null }))}
        routes={routes}
        drawing={!!measuring}
        height="medium"
        onPick={measuring ? (lon, lat) => setMeasuring((m) => (m && !m.endId && m.points.length < 59 ? { ...m, points: [...m.points, [lon, lat]] } : m)) : undefined}
        onPickBuilding={
          measuring
            ? (id, lon, lat) => {
                const n = near.find((x) => x.id === id);
                if (!n || measuring.endId) return;
                const from = measuring.points[measuring.points.length - 1] ?? ([lon, lat] as LonLat);
                // trasa se v budově jen ukončí – propojení se uloží až po potvrzení „Hotovo“ (ochrana před omylem klepnutím)
                setMeasuring({ ...measuring, points: [...measuring.points, snapToFootprint(from, n.footprint)], endId: id });
              }
            : undefined
        }
      />
      <p className="text-xs text-muted">
        {measuring ? "Body trasy se počítají od obrysu objektu." : "Trasy vedení a čísla nejbližších budov. Délku vedení změříte tlačítkem „Změřit v mapě“ u vedení."} © ČÚZK
      </p>
    </div>
  ) : null;

  /* --- karta vedení ----------------------------------------------------- */
  const lineCard = (l: LineInput, i: number) => {
    const p = `lines[${i}]`;
    const color = LINE_COLORS[i % LINE_COLORS.length];
    const meta = data.provenance[`calc.lines.${l.id}`];
    const lenMeta = data.provenance[`calc.lines.${l.id}.length`];
    const envMeta = data.provenance[`calc.lines.${l.id}.environment`];
    const adjMeta = data.provenance[`calc.lines.${l.id}.adjacent`];
    const kind = l.shielding ? shieldKindOf(l.shielding) : undefined;
    const bonded = l.shielding ? BONDED_SHIELDS.has(l.shielding) : false;
    const linked = data.site.neighbours.find((n) => n.lineId === l.id) ?? null;
    const linkedInfo = linked ? allNb.find((n) => n.id === linked.id) : undefined;
    // propojená budova mimo 5 nejbližších (např. po novém načtení okolí) se v nabídce zobrazí také
    const targetNb = linkedInfo && !near.some((n) => n.id === linkedInfo.id) ? [...near, linkedInfo] : near;
    const target = l.adjacentStructure == null ? "net" : linked ? linked.id : "manual";
    const hasRoute = (data.site.lineRoutes?.[l.id]?.length ?? 0) > 0;
    const systems = (calc.zones ?? []).flatMap((z) => z.internalSystems.filter((s) => s.lineId === l.id).map((s) => s.name));
    const advancedIssue = !!issueFor(issues, `${p}.soilResistivity`) || !!issueFor(issues, `${p}.name`);
    const isMeasuring = measuring?.lineId === l.id;

    const setTarget = (v: string) => {
      setMsg(null);
      if (v === target) return;
      if (v !== "net" && l.adjacentStructure == null && adjacentCount >= MAX_ADJACENT_STRUCTURES) {
        setMsg(`Lze zadat nejvýše ${MAX_ADJACENT_STRUCTURES} sousedních budov připojených vedením.`);
        return;
      }
      update((d) => {
        if (v === "net") connectNeighbour(d, l.id, null);
        else if (v === "manual") {
          connectNeighbour(d, l.id, null);
          const line = calcOf(d).lines!.find((x) => x.id === l.id)!;
          line.adjacentStructure = { L: 10, W: 10, H: 6, cd: "surrounded_same_or_lower" };
          setProvenance(d, `calc.lines.${l.id}.adjacent`, manual());
        } else connectNeighbour(d, l.id, v, { setLength: l.lengthM == null });
      });
    };
    const setAdj = (patch: Partial<NonNullable<LineInput["adjacentStructure"]>>) =>
      setLine(l.id, { adjacentStructure: { ...l.adjacentStructure!, ...patch } }, (d) => setProvenance(d, `calc.lines.${l.id}.adjacent`, manual()));

    return (
      <fieldset key={l.id} className={`panel p-4 sm:p-5 ${isMeasuring ? "ring-2 ring-signal" : ""}`} style={{ borderLeft: `4px solid ${color}` }}>
        <legend className="sr-only">
          Vedení {i + 1}: {l.name}
        </legend>
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="text-lg leading-tight font-semibold">
              {i + 1}. {l.name || `Vedení ${i + 1}`}
            </p>
            <p className="mt-0.5 text-sm text-ink-soft">{describeLine(l)}</p>
          </div>
          {meta && <OriginBadge origin={meta.origin} confirmed={meta.confirmed} source={meta.source} />}
        </div>

        <div className="mt-4 grid gap-5 md:grid-cols-2">
          {/* uložení */}
          <div className="space-y-2">
            <Segmented
              label="Kudy vede (CI)"
              value={l.installation === "aerial" ? "aerial" : "buried"}
              onChange={(v) => {
                const inst = v === "aerial" ? "aerial" : l.installation === "buried_meshed" ? "buried_meshed" : "buried";
                setLine(l.id, { ...withInstallation(l, inst), name: autoLineName(l.name, { ...l, installation: inst }) });
              }}
              options={[
                { value: "buried", label: "V zemi", hint: `CI = ${fmtNum(l.installation === "buried_meshed" ? 0.01 : 0.5)}` },
                { value: "aerial", label: "Vzduchem", hint: "CI = 1" },
              ]}
            />
            {l.installation !== "aerial" && (
              <Checkbox
                label="Celou délkou uvnitř mřížové uzemňovací soustavy (CI = 0,01)"
                checked={l.installation === "buried_meshed"}
                onChange={(v) => setLine(l.id, { installation: v ? "buried_meshed" : "buried" })}
              />
            )}
          </div>

          {/* délka */}
          <div>
            <NumberInput
              label="Délka úseku vedení LL"
              unit="m"
              value={l.lengthM ?? undefined}
              placeholder={l.lengthM === null ? "neznámá – 1 000 m" : "zadejte délku"}
              // vymazání hodnoty neznamená „neznámá délka“ – tu je nutné zvolit tlačítkem
              onChange={(v) => setLine(l.id, { lengthM: v ?? (undefined as unknown as null) }, (d) => setProvenance(d, `calc.lines.${l.id}.length`, null))}
              error={issueFor(issues, `${p}.lengthM`)}
              badge={lenMeta ? <OriginBadge origin={lenMeta.origin} confirmed={lenMeta.confirmed} source={lenMeta.source} /> : null}
              help={l.lengthM === null ? "Délka není známa – počítá se 1 000 m (nepříznivý případ)." : lengthHelp(l)}
            />
            <div className="mt-1.5 flex flex-wrap gap-1.5">
              {b && (
                <button type="button" className="btn btn-secondary px-2.5 py-1 text-sm" onClick={() => (isMeasuring ? setMeasuring(null) : startMeasure(l.id))}>
                  {isMeasuring ? "Ukončit měření" : hasRoute ? "Změřit znovu v mapě" : "Změřit v mapě"}
                </button>
              )}
              {l.lengthM !== null && (
                <button type="button" className="btn btn-ghost px-2.5 py-1 text-sm" onClick={() => setLine(l.id, { lengthM: null }, (d) => setProvenance(d, `calc.lines.${l.id}.length`, null))}>
                  Délka neznámá (1 000 m)
                </button>
              )}
              {hasRoute && !isMeasuring && (
                <button
                  type="button"
                  className="btn btn-ghost px-2.5 py-1 text-sm"
                  onClick={() =>
                    update((d) => {
                      if (d.site.lineRoutes) delete d.site.lineRoutes[l.id];
                    })
                  }
                >
                  Smazat trasu
                </button>
              )}
            </div>
          </div>

          {/* provedení kabelu */}
          <div className="space-y-3 md:col-span-2">
            <Segmented
              label="Provedení kabelu (CLD, CLI)"
              size="sm"
              value={kind}
              onChange={(k) =>
                setLine(l.id, {
                  shielding: shieldKeyFor(k, l.installation),
                  shieldResistance: BONDED_SHIELDS.has(shieldKeyFor(k, l.installation)) ? (l.shieldResistance ?? "rs_5_20") : null,
                })
              }
              options={SHIELD_KINDS.filter((s) => s.services.includes(l.service) || s.value === kind).map((s) => {
                const key = shieldKeyFor(s.value, l.installation);
                const v = T.TABLE_CLD_CLI.rows[key].value;
                return { value: s.value, label: s.label, title: `${s.help} ${T.TABLE_CLD_CLI.rows[key].label}`, hint: `CLD ${fmtNum(v.cld)} · CLI ${fmtNum(v.cli)}` };
              })}
              error={issueFor(issues, `${p}.shielding`)}
              help={
                kind
                  ? SHIELD_KINDS.find((s) => s.value === kind)?.help
                  : l.service === "power"
                    ? "Zvolte podle vyjádření distributora: síť TN-C s vícenásobně uzemněným PEN (CLI = 0,2), nebo nestíněný kabel, není-li provedení známo (CLI = 1)."
                    : "Zvolte podle vyjádření operátora: nestíněný, nebo stíněný kabel (stínění spojené / nespojené s přípojnicí)."
              }
            />
            {bonded && (
              <Segmented
                label="Odpor stínění RS (podle katalogového listu kabelu)"
                size="sm"
                value={l.shieldResistance}
                onChange={(v) => setLine(l.id, { shieldResistance: v })}
                options={RS_SEGMENTS}
                error={issueFor(issues, `${p}.shieldResistance`)}
              />
            )}
          </div>

          {/* prostředí */}
          <div className="md:col-span-2">
            <Segmented
              label="Prostředí podél trasy (CE)"
              size="sm"
              value={l.environment}
              onChange={(v) => setLine(l.id, { environment: v }, (d) => setProvenance(d, `calc.lines.${l.id}.environment`, null))}
              options={CE_SEGMENTS}
              badge={envMeta ? <OriginBadge origin={envMeta.origin} confirmed={envMeta.confirmed} source={envMeta.source} /> : null}
              help={
                env ? (
                  <>
                    Návrh z okolní zástavby: {CE_SEGMENTS.find((c) => c.value === env.key)?.label.toLowerCase()} ({Math.round(env.density * 100)} % zastavěno v okruhu {env.radiusM} m).{" "}
                    {l.environment !== env.key && (
                      <button
                        type="button"
                        className="link font-semibold"
                        onClick={() =>
                          setLine(l.id, { environment: env.key }, (d) =>
                            setProvenance(d, `calc.lines.${l.id}.environment`, { origin: "auto", source: `Prostředí odhadnuto z okolní zástavby: ${env.reason}`, quality: "estimated", confirmed: false }),
                          )
                        }
                      >
                        Použít návrh
                      </button>
                    )}
                  </>
                ) : (
                  "Charakter zástavby podél celé trasy vedení."
                )
              }
            />
          </div>

          {/* konec vedení */}
          <div className="space-y-3 md:col-span-2">
            <Segmented
              label="Kam vedení vede"
              size="sm"
              value={target}
              onChange={setTarget}
              badge={adjMeta && l.adjacentStructure ? <OriginBadge origin={adjMeta.origin} confirmed={adjMeta.confirmed} source={adjMeta.source} /> : null}
              options={[
                { value: "net", label: l.service === "tlc" ? "Do sítě operátora" : "Do sítě / ke zdroji", hint: "bez sousední budovy" },
                ...targetNb.map((n) => ({
                  value: n.id,
                  label: `Budova ${n.rank}`,
                  hint: `${fmtNum(n.distance)} m${n.lineId && n.lineId !== l.id ? " · jiné vedení" : ""}`,
                  title: `${fmtNum(n.distance)} m od objektu, ${n.L} × ${n.W} m${n.H != null ? `, výška ≈ ${fmtNum(n.H)} m` : ""}`,
                })),
                { value: "manual", label: "Jiná budova", hint: "zadat rozměry" },
              ]}
              help={
                l.adjacentStructure
                  ? `Údery do sousední budovy se započítají (NDJ). Nejvýše ${MAX_ADJACENT_STRUCTURES} sousedních budov na všech vedeních.`
                  : "Vede-li kabel do jiné budovy (garáž, dílna, sousední dům), vyberte ji – započítají se i údery do ní."
              }
            />
            {l.adjacentStructure && (
              <div className="grid grid-cols-3 gap-3 rounded-sm bg-paper p-3 sm:grid-cols-[repeat(3,minmax(0,7rem))_minmax(0,1fr)]">
                <NumberInput label="Délka LJ" unit="m" value={l.adjacentStructure.L} onChange={(v) => setAdj({ L: v ?? 0 })} error={issueFor(issues, `${p}.adjacentStructure.L`)} />
                <NumberInput label="Šířka WJ" unit="m" value={l.adjacentStructure.W} onChange={(v) => setAdj({ W: v ?? 0 })} error={issueFor(issues, `${p}.adjacentStructure.W`)} />
                <NumberInput label="Výška HJ" unit="m" value={l.adjacentStructure.H} onChange={(v) => setAdj({ H: v ?? 0 })} error={issueFor(issues, `${p}.adjacentStructure.H`)} />
                <div className="col-span-3 sm:col-span-1">
                  <SelectInput label="Poloha sousední budovy CDJ" value={l.adjacentStructure.cd} onChange={(v) => setAdj({ cd: v })} options={CD_OPTIONS} />
                </div>
                {linkedInfo && <p className="col-span-3 text-xs text-muted sm:col-span-4">Rozměry převzaty z obrysu budovy {linkedInfo.rank} v mapě – ověřte je.</p>}
              </div>
            )}
          </div>

          <div className="md:col-span-2">
            <SelectInput
              label="Zdroj údajů o vedení"
              value={lineSourceKey(meta)}
              onChange={(v) => update((d) => setProvenance(d, `calc.lines.${l.id}`, { ...(LINE_SOURCE_OPTIONS.find((o) => o.value === v)!.meta as FieldMeta) }))}
              options={LINE_SOURCE_OPTIONS.map((o) => ({ value: o.value, label: o.label }))}
            />
          </div>
        </div>

        <div className="mt-4">
          <Disclosure
            title="Další parametry"
            summary={[l.service === "tlc" ? "telekom./data" : "silové", T.TABLE_CT.rows[l.lineType]?.value !== 1 ? "VN s trafem" : null, l.soilResistivity ? `ρ = ${l.soilResistivity} Ω·m` : null].filter(Boolean).join(" · ")}
            defaultOpen={advancedIssue}
          >
            <div className="grid gap-4 sm:grid-cols-2">
              <TextInput label="Název vedení" value={l.name} onChange={(v) => setLine(l.id, { name: v })} error={issueFor(issues, `${p}.name`)} />
              <Segmented
                label="Druh vedení"
                size="sm"
                value={l.service}
                onChange={(v) =>
                  setLine(l.id, {
                    ...(v === "tlc" && l.shielding === "multi_grounded_neutral"
                      ? { service: v, shielding: undefined as unknown as LineInput["shielding"], lineType: "lv_tlc" as const }
                      : { service: v, ...(v === "tlc" ? { lineType: "lv_tlc" as const } : {}) }),
                    name: autoLineName(l.name, { ...l, service: v, ...(v === "tlc" ? { lineType: "lv_tlc" as const } : {}) }),
                  })
                }
                options={[
                  { value: "power", label: "Silové", hint: "napájení, FVE" },
                  { value: "tlc", label: "Telekom. / data", hint: "telefon, LAN, EZS" },
                ]}
              />
              {l.service === "power" && (
                <Segmented
                  label="Typ vedení (CT)"
                  size="sm"
                  value={l.lineType}
                  onChange={(v) => setLine(l.id, { lineType: v })}
                  options={[
                    { value: "lv_tlc", label: "NN", hint: "CT = 1" },
                    { value: "hv_with_transformer", label: "VN s trafem VN/NN", hint: "CT = 0,2" },
                  ]}
                  help="VN s transformátorem jen u objektů s vlastní trafostanicí."
                />
              )}
              {l.installation !== "aerial" && (
                <NumberInput
                  label="Měrný odpor půdy ρ (nepovinné)"
                  unit="Ω·m"
                  value={l.soilResistivity ?? null}
                  onChange={(v) => setLine(l.id, { soilResistivity: v && v > 0 ? v : null })}
                  error={issueFor(issues, `${p}.soilResistivity`)}
                  help="Pozn. 2 k čl. A.4: AL je úměrná √ρ, tabulka vychází z 400 Ω·m. Prázdné = bez korekce (AL = 40·LL)."
                />
              )}
            </div>
          </Disclosure>
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-line-soft pt-3">
          <p className="mr-auto min-w-0 text-xs text-muted">
            {systems.length ? (
              <>
                Připojeno: {systems.join(", ")}.{" "}
                <button type="button" className="link" onClick={() => go("zony")}>
                  Upravit v Zónách
                </button>
              </>
            ) : (
              <span className="text-bad">Vedení není připojeno k žádnému vnitřnímu systému – složky z vedení se nepočítají.</span>
            )}
          </p>
          <button
            className="btn btn-ghost px-2.5 py-1 text-sm"
            onClick={async () => {
              try {
                const { id: _id, ...rest } = l;
                void _id;
                await api("/api/templates", { body: { kind: "LINE", name: l.name || "Vedení", data: rest } });
                const r = await api<{ templates: Template[] }>("/api/templates?kind=LINE");
                setTemplates(r.templates);
              } catch (e) {
                setMsg(e instanceof ApiError ? e.message : "Šablonu se nepodařilo uložit.");
              }
            }}
          >
            Uložit jako šablonu
          </button>
          <button
            className="btn btn-ghost px-2.5 py-1 text-sm text-bad"
            onClick={() => {
              if (measuring?.lineId === l.id) setMeasuring(null);
              update((d) => removeLine(d, l.id));
            }}
          >
            Odebrat vedení
          </button>
        </div>
      </fieldset>
    );
  };

  return (
    <div className="space-y-6">
      <p className="text-ink-soft">
        Zadejte všechna kovová vedení, která do objektu vstupují – elektřinu, kabely od fotovoltaiky, telefon a data, kabely do jiných budov. {NON_METALLIC_NOTE}
      </p>
      {msg && <Notice tone="error">{msg}</Notice>}
      {issueFor(issues, "lines") && <Notice tone="error">{issueFor(issues, "lines")}</Notice>}

      <div className={b ? "grid gap-6 xl:grid-cols-[minmax(0,1fr)_23rem]" : ""}>
        <div className="space-y-5">
          {lines.length === 0 && quickPanel}
          {lines.map(lineCard)}
          {lines.length > 0 && quickPanel}
        </div>
        {mapPanel && <div className="order-first xl:order-none xl:sticky xl:top-4 xl:self-start">{mapPanel}</div>}
      </div>
    </div>
  );
}
