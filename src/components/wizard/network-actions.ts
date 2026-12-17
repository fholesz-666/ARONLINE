/**
 * Úpravy projektu při zadávání okolí a vedení – sdílí kroky Objekt, Okolí a Přívodní vedení.
 * Funkce mutují předaná data (volají se uvnitř `update`).
 */
import { SYSTEM_PRESETS } from "@/catalog";
import { MAX_ADJACENT_STRUCTURES, type LineInput } from "@/core/risk/methodologies/csn-en-62305-2-ed2/schema";
import { cdSuggestionFor, lengthToNeighbour, neighbourInfos, suggestEnvironment } from "@/domain/network";
import type { FieldMeta, ProjectData } from "@/domain/project";
import { calcOf, setProvenance } from "./use-project";

const uid = () => Math.random().toString(36).slice(2, 9);

/** Barvy vedení v mapě a na kartách (podle pořadí vedení). */
export const LINE_COLORS = ["#d4351c", "#7c3aed", "#0891b2", "#c2410c", "#be185d", "#4d7c0f", "#1d4ed8", "#a16207"];

export const LINE_SOURCE_OPTIONS = [
  { value: "verified", label: "Ověřeno – vyjádření nebo projekt správce sítě", meta: { origin: "manual", quality: "measured", confirmed: true, source: "Vyjádření / projekt správce sítě" } },
  { value: "map", label: "Orientačně – z mapy nebo prohlídky na místě", meta: { origin: "manual", quality: "estimated", confirmed: true, source: "Orientačně z mapy / prohlídky" } },
  { value: "operator", label: "Neověřeno – nutno získat od správce sítě", meta: { origin: "preset", quality: "unknown", confirmed: false, source: "Předvolba – údaje nutno ověřit u správce sítě" } },
  { value: "designer", label: "Zadal projektant (vlastní znalost)", meta: { origin: "manual", quality: "measured", confirmed: true, source: "Zadal projektant" } },
] as const satisfies readonly { value: string; label: string; meta: FieldMeta }[];

export function lineSourceKey(m: FieldMeta | undefined): string {
  if (!m) return "operator";
  return LINE_SOURCE_OPTIONS.find((o) => o.meta.source === m.source)?.value ?? "designer";
}

/** Návrh CD se použije automaticky, dokud projektant CD nezvolil ručně. */
export function autoCd(d: ProjectData) {
  // bez načteného okolí (ruční zadání bez mapy) nelze nic navrhnout – „žádné budovy“ neznamená osamělý objekt
  if (!d.site.building) return;
  const c = calcOf(d);
  const H = c.structure?.H;
  const s = cdSuggestionFor(d.site, typeof H === "number" ? H : null);
  if (!s) return;
  const meta = d.provenance["calc.structure.cd"];
  if (meta?.origin === "manual") return;
  if (c.structure?.cd === s.key && meta?.origin === "auto" && meta.source === `Návrh z okolních budov: ${s.reason}`) return;
  c.structure ??= {};
  c.structure.cd = s.key;
  setProvenance(d, "calc.structure.cd", {
    origin: "auto",
    source: `Návrh z okolních budov: ${s.reason}`,
    confirmed: false,
    retrievedAt: new Date().toISOString(),
  });
}

/** Odebere původ všech údajů vedení (hlavní záznam i dílčí: délka, prostředí, sousední budova, SPD). */
export function clearLineProvenance(d: ProjectData, lineId: string) {
  const prefix = `calc.lines.${lineId}`;
  for (const k of Object.keys(d.provenance)) if (k === prefix || k.startsWith(prefix + ".")) delete d.provenance[k];
}

export type NewLineBase = Omit<LineInput, "id" | "name" | "environment" | "lengthM" | "adjacentStructure" | "shielding"> & Partial<LineInput>;

/** Přidá vedení s předvyplněným prostředím z okolí a k němu vnitřní systém ve vnitřní zóně. Vrací id vedení. */
export function createLine(
  d: ProjectData,
  base: NewLineBase,
  name: string,
  opts: { fromTemplate?: boolean; lengthM?: number | null; lengthSource?: string; systemPreset?: string; askLength?: boolean } = {},
): string {
  const c = calcOf(d);
  const id = `l-${uid()}`;
  const env = suggestEnvironment(d.site, typeof c.structure?.H === "number" ? c.structure.H : null);
  // U předvoleb přípojek z veřejných sítí se délka ani provedení (tab. B.4) nepředvyplňují – zadá je projektant
  // (do té doby výpočet hlásí chybějící údaj). Proto může být lengthM / shielding dočasně nevyplněné.
  const line = {
    environment: env?.key ?? "suburban",
    lengthM: opts.askLength ? undefined : (opts.lengthM ?? null),
    adjacentStructure: null,
    ...base,
    id,
    name,
  } as LineInput;
  c.lines = [...(c.lines ?? []), line];
  setProvenance(
    d,
    `calc.lines.${id}`,
    opts.fromTemplate ? { origin: "preset", source: `Šablona „${name}“ – ověřte`, confirmed: false } : { ...LINE_SOURCE_OPTIONS[2].meta },
  );
  if (env && !base.environment) {
    setProvenance(d, `calc.lines.${id}.environment`, { origin: "auto", source: `Prostředí odhadnuto z okolní zástavby: ${env.reason}`, quality: "estimated", confirmed: false });
  }
  if (opts.lengthM != null && opts.lengthSource) {
    setProvenance(d, `calc.lines.${id}.length`, { origin: "auto", source: opts.lengthSource, quality: "estimated", confirmed: false });
  }
  // vnitřní systém připojený k vedení ve vnitřní zóně
  const zones = c.zones ?? [];
  const inside = zones.find((z) => z.location === "inside") ?? zones[0];
  if (inside) {
    const preset =
      (opts.systemPreset ? SYSTEM_PRESETS.find((s) => s.key === opts.systemPreset) : undefined) ??
      SYSTEM_PRESETS.find((s) => s.service === base.service) ??
      SYSTEM_PRESETS[0];
    const sysName = preset.key === "pv_inverter" ? `Střídač a rozvody FVE – ${name}` : `${preset.label.split(" (")[0]} – ${name}`;
    inside.internalSystems = [...(inside.internalSystems ?? []), { id: `s-${uid()}`, name: sysName, lineId: id, ...preset.values }];
    setProvenance(d, `calc.zones.${inside.id}.systems`, { origin: "preset", source: "Systém přidán automaticky k vedení – ověřte UW a kabeláž", confirmed: false });
  }
  return id;
}

/** Odebere vedení včetně navázaných systémů, trasy v mapě a propojení se sousední budovou. */
export function removeLine(d: ProjectData, lineId: string) {
  const c = calcOf(d);
  c.lines = (c.lines ?? []).filter((l) => l.id !== lineId);
  for (const z of c.zones ?? []) z.internalSystems = (z.internalSystems ?? []).filter((s) => s.lineId !== lineId);
  for (const n of d.site.neighbours) if (n.lineId === lineId) n.lineId = null;
  if (d.site.lineRoutes) delete d.site.lineRoutes[lineId];
  clearLineProvenance(d, lineId);
}

/**
 * Propojí vedení se sousední budovou z mapy (NDJ – sousední objekt na konci vedení), nebo propojení zruší (neighbourId = null).
 * Rozměry se převezmou z obrysu budovy a odhadu výšky. Vrací chybovou zprávu, nebo null.
 */
export function connectNeighbour(d: ProjectData, lineId: string, neighbourId: string | null, opts: { setLength?: boolean } = {}): string | null {
  const c = calcOf(d);
  const lines = c.lines ?? [];
  const line = lines.find((l) => l.id === lineId);
  if (!line) return "Vedení nebylo nalezeno.";
  // zrušit dosavadní vazbu budovy na toto vedení
  for (const n of d.site.neighbours) if (n.lineId === lineId) n.lineId = null;
  if (neighbourId == null) {
    line.adjacentStructure = null;
    setProvenance(d, `calc.lines.${lineId}.adjacent`, null);
    return null;
  }
  const others = lines.filter((l) => l.id !== lineId && l.adjacentStructure != null).length;
  if (others >= MAX_ADJACENT_STRUCTURES) return `Lze zadat nejvýše ${MAX_ADJACENT_STRUCTURES} sousedních budov připojených vedením.`;
  const H = typeof c.structure?.H === "number" ? c.structure.H : null;
  const info = neighbourInfos(d.site, H).find((n) => n.id === neighbourId);
  const nb = d.site.neighbours.find((n) => n.id === neighbourId);
  if (!info || !nb) return "Budova nebyla nalezena.";
  // budova může být na konci jen jednoho vedení – případné jiné vedení k ní se odpojí
  if (nb.lineId && nb.lineId !== lineId) {
    const prev = lines.find((l) => l.id === nb.lineId);
    if (prev) {
      prev.adjacentStructure = null;
      setProvenance(d, `calc.lines.${prev.id}.adjacent`, null);
    }
  }
  nb.lineId = lineId;
  line.adjacentStructure = {
    L: info.L > 0 ? info.L : 10,
    W: info.W > 0 ? info.W : 10,
    H: info.H != null && info.H > 0 ? info.H : 6,
    cd: line.adjacentStructure?.cd ?? "surrounded_same_or_lower",
  };
  setProvenance(d, `calc.lines.${lineId}.adjacent`, {
    origin: "auto",
    source: `Budova ${info.rank} z mapy (RÚIAN): rozměry z obrysu${info.H != null ? ", výška " + (info.heightSource === "manual" ? "zadaná ručně" : "odhadem z výškopisu") : ", výška neznámá – uvažuje se 6 m"} – ověřte`,
    quality: "estimated",
    confirmed: false,
  });
  if (opts.setLength) {
    line.lengthM = lengthToNeighbour(info.distance);
    setProvenance(d, `calc.lines.${lineId}.length`, { origin: "auto", source: "Vzdálenost obrysů budov v mapě (RÚIAN)", quality: "estimated", confirmed: false });
  }
  return null;
}

/** Po změně výšky budovy v okolí promítne výšku i do sousedního objektu na konci vedení. */
export function syncNeighbourHeight(d: ProjectData, neighbourId: string) {
  const nb = d.site.neighbours.find((n) => n.id === neighbourId);
  if (!nb?.lineId) return;
  const line = calcOf(d).lines?.find((l) => l.id === nb.lineId);
  const h = nb.heightManual ?? nb.heightEstimate ?? null;
  if (line?.adjacentStructure && h != null && h > 0) line.adjacentStructure = { ...line.adjacentStructure, H: Math.round(h * 10) / 10 };
}
