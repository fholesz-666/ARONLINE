/**
 * Pomocné funkce pro zadávání okolí a přívodních vedení (sdílí klient i testy).
 *
 * Nic zde nepočítá riziko – funkce jen PŘEDVYPLŇUJÍ vstup z dat o okolí (obrysy a výšky budov z ČÚZK)
 * a převádějí srozumitelné volby formuláře na klíče normových tabulek. Výsledky jsou návrhy,
 * které projektant potvrzuje.
 */
import type { LineInput } from "@/core/risk/methodologies/csn-en-62305-2-ed2/schema";
import type { CeKey, CiKey, ClKey } from "@/core/risk/methodologies/csn-en-62305-2-ed2/tables";
import { suggestCd } from "./cd";
import { localFrame, minAreaRect, openRing, pointInPolygon, pointPolygonDistance, polygonArea, type LonLat, type XY } from "./geometry";
import type { Site } from "./project";

/** Nejvyšší počet okolních budov, které průvodce nabízí (shodně s limitem sousedních objektů na konci vedení). */
export const NEAREST_LIMIT = 5;

export interface NeighbourInfo {
  id: string;
  /** Pořadí podle vzdálenosti (1 = nejbližší). */
  rank: number;
  distance: number;
  /** Rozměry obdélníku opsaného obrysu (m). */
  L: number;
  W: number;
  /** Výška – ruční, jinak odhad z výškopisu; null = neznámá. */
  H: number | null;
  heightSource: "manual" | "estimate" | null;
  include: boolean;
  within3H: boolean | null;
  /** Porovnání s výškou posuzovaného objektu (null = neznámo). */
  compare: "higher" | "same_or_lower" | null;
  lineId: string | null;
  footprint: LonLat[];
}

const r1 = (n: number) => Math.round(n * 10) / 10;

/** Okolní budovy seřazené podle vzdálenosti s rozměry a výškou. */
export function neighbourInfos(site: Pick<Site, "neighbours" | "building">, H: number | null | undefined): NeighbourInfo[] {
  const nb = site.neighbours ?? [];
  if (!nb.length) return [];
  const origin = site.building?.footprint?.[0] ?? nb[0].footprint[0] ?? [0, 0];
  const frame = localFrame(origin[0], origin[1]);
  return nb
    .slice()
    .sort((a, b) => a.distance - b.distance)
    .map((n, i): NeighbourInfo => {
      const r = n.footprint.length >= 3 ? minAreaRect(n.footprint.map((p) => frame.toXY(p as LonLat))) : { length: 0, width: 0 };
      const h = n.heightManual ?? n.heightEstimate ?? null;
      const hasH = typeof H === "number" && H > 0;
      return {
        id: n.id,
        rank: i + 1,
        distance: n.distance,
        L: r1(r.length),
        W: r1(r.width),
        H: h != null ? r1(h) : null,
        heightSource: n.heightManual != null ? "manual" : n.heightEstimate != null ? "estimate" : null,
        include: n.include,
        within3H: hasH ? n.distance <= 3 * (H as number) : null,
        compare: h == null || !hasH ? null : h > (H as number) ? "higher" : "same_or_lower",
        lineId: n.lineId ?? null,
        footprint: n.footprint as LonLat[],
      };
    });
}

/** Nejbližší budovy (nejvýše NEAREST_LIMIT). */
export function nearestNeighbours(site: Pick<Site, "neighbours" | "building">, H: number | null | undefined, limit = NEAREST_LIMIT): NeighbourInfo[] {
  return neighbourInfos(site, H).slice(0, limit);
}

/* ------------------------------------------------------------------ */
/* Prostředí podél vedení CE – návrh z hustoty zástavby                 */
/* ------------------------------------------------------------------ */

export interface EnvironmentSuggestion {
  key: CeKey;
  /** Podíl zastavěné plochy v okruhu (0–1). */
  density: number;
  radiusM: number;
  reason: string;
}

/**
 * Návrh součinitele prostředí CE z hustoty zástavby kolem objektu (obrysy budov RÚIAN).
 * Prahy jsou záměrně opatrné – při nejistotě vychází spíše „venkovské / předměstské“ (vyšší CE = vyšší riziko):
 * pod 5 % zastavěné plochy venkov, 5–30 % předměstí, od 30 % město; město s vysokými budovami až při 3 a více budovách nad 20 m.
 * Norma posuzuje prostředí podél trasy vedení – návrh z okolí objektu je jen orientační.
 */
export function suggestEnvironment(site: Pick<Site, "neighbours" | "building">, H?: number | null): EnvironmentSuggestion | null {
  const b = site.building;
  if (!b || b.footprint.length < 3) return null;
  const [lon0, lat0] = b.footprint[0];
  const frame = localFrame(lon0, lat0);
  const mainXY = b.footprint.map((p) => frame.toXY(p as LonLat));
  const mainArea = polygonArea(mainXY);
  const nb = site.neighbours ?? [];
  // služba vrací nejvýše 40 nejbližších budov do 120 m; je-li seznam plný, okruh se zmenší na nejvzdálenější z nich
  const NOMINAL = 120;
  const capped = nb.length >= 40;
  const radiusM = capped ? Math.max(30, Math.max(...nb.map((n) => n.distance))) : NOMINAL;
  const r0 = Math.sqrt(mainArea / Math.PI);
  let built = mainArea;
  // „budovy vyšší než 20 m“: alespoň 3 (jediný vysoký objekt nebo strom ve výškopisu prostředí nemění)
  let tallCount = typeof H === "number" && H > 20 ? 1 : 0;
  for (const n of nb) {
    if (n.distance > radiusM || n.footprint.length < 3) continue;
    built += polygonArea(n.footprint.map((p) => frame.toXY(p as LonLat)));
    const h = n.heightManual ?? n.heightEstimate ?? null;
    if (h != null && h > 20) tallCount++;
  }
  const circle = Math.PI * Math.pow(radiusM + r0, 2);
  const density = Math.min(1, built / circle);
  const pct = `${Math.round(density * 100)} %`;
  let key: CeKey;
  if (density < 0.05) key = "rural";
  else if (density < 0.3) key = "suburban";
  else key = tallCount >= 3 ? "urban_tall" : "urban";
  const label = { rural: "venkovské", suburban: "předměstské", urban: "městské", urban_tall: "městské s budovami nad 20 m" }[key];
  return {
    key,
    density,
    radiusM: Math.round(radiusM),
    reason: `Zastavěno ${pct} plochy v okruhu ${Math.round(radiusM)} m (${nb.length} budov z RÚIAN) → ${label} prostředí. Ověřte podél celé trasy vedení.`,
  };
}

/* ------------------------------------------------------------------ */
/* Provedení kabelu (tab. B.4) – srozumitelná volba ↔ klíč tabulky      */
/* ------------------------------------------------------------------ */

export type ShieldKind = "unshielded" | "pen" | "shield_bonded" | "shield_not_bonded" | "protective" | "isolating";

export const SHIELD_KINDS: { value: ShieldKind; label: string; help: string; services: ("power" | "tlc")[] }[] = [
  { value: "unshielded", label: "Nestíněný", help: "Běžný kabel bez stínění (CLD = 1, CLI = 1).", services: ["power", "tlc"] },
  { value: "pen", label: "Síť TN-C (PEN)", help: "Silové vedení s vícenásobně uzemněným vodičem PEN – typická přípojka z distribuční sítě (CLI = 0,2).", services: ["power"] },
  {
    value: "shield_bonded",
    label: "Stíněný – stínění na přípojnici",
    help: "Stínění je na vstupu spojeno se stejnou ekvipotenciální přípojnicí jako zařízení (CLI = 0). Zadejte odpor stínění.",
    services: ["power", "tlc"],
  },
  { value: "shield_not_bonded", label: "Stíněný – stínění nespojené", help: "Stínění není spojeno s přípojnicí zařízení.", services: ["power", "tlc"] },
  { value: "protective", label: "Bleskově odolný / v kovové trubce", help: "Bleskově odolný kabel nebo vedení v uzemněném kovovém kanálu či trubce (CLD = CLI = 0).", services: ["power", "tlc"] },
  { value: "isolating", label: "Oddělovací rozhraní", help: "Vedení s oddělovacím rozhraním podle ČSN EN 62305-4 (CLD = CLI = 0).", services: ["power", "tlc"] },
];

export function shieldKindOf(key: ClKey | undefined): ShieldKind {
  switch (key) {
    case "multi_grounded_neutral":
      return "pen";
    case "shielded_buried_bonded":
    case "shielded_aerial_bonded":
      return "shield_bonded";
    case "shielded_buried_not_bonded":
    case "shielded_aerial_not_bonded":
      return "shield_not_bonded";
    case "lightning_protective_cable":
      return "protective";
    case "isolating_interface":
      return "isolating";
    default:
      return "unshielded";
  }
}

/** Klíč tab. B.4 pro zvolené provedení a uložení vedení. */
export function shieldKeyFor(kind: ShieldKind, installation: CiKey): ClKey {
  const aerial = installation === "aerial";
  switch (kind) {
    case "pen":
      return "multi_grounded_neutral";
    case "shield_bonded":
      return aerial ? "shielded_aerial_bonded" : "shielded_buried_bonded";
    case "shield_not_bonded":
      return aerial ? "shielded_aerial_not_bonded" : "shielded_buried_not_bonded";
    case "protective":
      return "lightning_protective_cable";
    case "isolating":
      return "isolating_interface";
    default:
      return aerial ? "aerial_unshielded" : "buried_unshielded";
  }
}

export const BONDED_SHIELDS = new Set<ClKey>(["shielded_buried_bonded", "shielded_aerial_bonded", "lightning_protective_cable"]);

/** Úprava vedení při změně uložení – řádek tab. B.4 se přepne na odpovídající variantu (venkovní / v zemi). */
export function withInstallation(line: Pick<LineInput, "installation" | "shielding" | "soilResistivity">, installation: CiKey) {
  return {
    installation,
    // provedení, které projektant ještě nezvolil, zůstane nezvolené (nepřepne se na „nestíněné“)
    shielding: line.shielding ? shieldKeyFor(shieldKindOf(line.shielding), installation) : line.shielding,
    ...(installation === "aerial" ? { soilResistivity: null } : {}),
  };
}

/**
 * Automatické názvy vedení z předvoleb. Změní-li projektant uložení nebo druh vedení a název je stále
 * automatický, název se přizpůsobí (aby např. venkovní vedení nemělo v protokolu název „kabel v zemi“).
 */
const AUTO_LINE_NAMES: Record<"power" | "tlc", Record<"aerial" | "buried", string>> = {
  power: { buried: "NN přípojka – kabel v zemi", aerial: "NN přípojka – venkovní vedení" },
  tlc: { buried: "Telekom. kabel v zemi", aerial: "Telekom. vedení venkovní" },
};
const LEGACY_AUTO_NAMES = new Set([
  ...Object.values(AUTO_LINE_NAMES).flatMap((m) => Object.values(m)),
  "Telekom. kabel v zemi – nestíněný",
  "Telekom. kabel v zemi – stíněný",
  "NN kabel v zemi – provedení neznámé",
]);
export function autoLineName(
  current: string,
  next: Pick<LineInput, "service" | "installation" | "lineType">,
): string {
  if (!LEGACY_AUTO_NAMES.has(current.trim()) || next.lineType === "hv_with_transformer") return current;
  return AUTO_LINE_NAMES[next.service][next.installation === "aerial" ? "aerial" : "buried"];
}

/* ------------------------------------------------------------------ */
/* Délky vedení                                                        */
/* ------------------------------------------------------------------ */

function segLen(a: XY, b: XY) {
  return Math.hypot(b[0] - a[0], b[1] - a[1]);
}

/** Nejbližší bod obrysu polygonu k bodu p. */
export function nearestPointOnPolygon(p: XY, poly: XY[]): XY {
  const ring = openRing(poly);
  let best: XY = ring[0] ?? p;
  let bd = Infinity;
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i];
    const b = ring[(i + 1) % ring.length];
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    const l2 = dx * dx + dy * dy;
    const t = l2 === 0 ? 0 : Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l2));
    const q: XY = [a[0] + t * dx, a[1] + t * dy];
    const d = segLen(p, q);
    if (d < bd) {
      bd = d;
      best = q;
    }
  }
  return best;
}

/**
 * Délka trasy vedení zakreslené v mapě: od obrysu objektu k prvnímu bodu a dále po bodech trasy (m).
 * Bod uvnitř obrysu objektu se počítá od obrysu.
 */
export function routeLength(route: LonLat[], footprint: LonLat[]): number {
  if (!route.length) return 0;
  const [lon0, lat0] = footprint[0] ?? route[0];
  const frame = localFrame(lon0, lat0);
  const poly = footprint.map((p) => frame.toXY(p));
  const pts = route.map((p) => frame.toXY(p));
  let len = poly.length >= 3 ? pointPolygonDistance(pts[0], poly) : 0;
  for (let i = 1; i < pts.length; i++) len += segLen(pts[i - 1], pts[i]);
  return Math.round(len * 10) / 10;
}

/** Bod, kde trasa opouští objekt (nejbližší bod obrysu k prvnímu bodu trasy) – pro vykreslení. */
export function routeStart(route: LonLat[], footprint: LonLat[]): LonLat | null {
  if (!route.length || footprint.length < 3) return null;
  const [lon0, lat0] = footprint[0];
  const frame = localFrame(lon0, lat0);
  const poly = footprint.map((p) => frame.toXY(p));
  const p0 = frame.toXY(route[0]);
  if (pointInPolygon(p0, poly)) return route[0];
  return frame.toLonLat(nearestPointOnPolygon(p0, poly));
}

/** Bod na obrysu budovy nejblíže k danému bodu (ukončení trasy v sousední budově). */
export function snapToFootprint(p: LonLat, footprint: LonLat[]): LonLat {
  if (footprint.length < 3) return p;
  const frame = localFrame(p[0], p[1]);
  const poly = footprint.map((q) => frame.toXY(q));
  return frame.toLonLat(nearestPointOnPolygon([0, 0], poly));
}

/**
 * Odhad délky DC kabelů FVE na střeše: polovina délky a šířky střechy (od pole panelů ke svodu)
 * a výška objektu (svislá trasa ke střídači). Jen předvolba – ověřte podle projektu FVE.
 */
export function roofPvLength(L?: number | null, W?: number | null, H?: number | null): number | null {
  if (!(L && W && H && L > 0 && W > 0 && H > 0)) return null;
  return Math.max(5, Math.round(L / 2 + W / 2 + H));
}

/** Délka propojení se sousední budovou – vzdálenost mezi obrysy, nejméně 1 m. */
export function lengthToNeighbour(distance: number): number {
  return Math.max(1, Math.round(distance * 10) / 10);
}

/* ------------------------------------------------------------------ */
/* Součinitel polohy CD – automatický návrh                            */
/* ------------------------------------------------------------------ */

/** Návrh CD z okolních budov (pro H > 0), jinak null. */
export function cdSuggestionFor(site: Pick<Site, "neighbours">, H: number | null | undefined) {
  if (!(typeof H === "number" && H > 0)) return null;
  return suggestCd(
    H,
    (site.neighbours ?? []).map((n) => ({ distance: n.distance, height: n.heightManual ?? n.heightEstimate ?? null, include: n.include })),
  );
}

/** Poloha v terénu: objekt je výrazně výš než okolí (podklad pro úvahu o CD = 2). */
export function hilltopHint(terrain: Site["terrain"]): string | null {
  if (!terrain || terrain.prominence == null || terrain.samples < 4) return null;
  if (terrain.prominence >= 10 && terrain.higherSamples === 0) {
    return `Terén u objektu je o ${Math.round(terrain.prominence)} m výš než okolí ve vzdálenosti ${terrain.radiusM} m a žádné z ${terrain.samples} míst kolem není výš. Objekt může stát na vrcholu kopce nebo pahorku – je-li zároveň osamělý, zvažte CD = 2.`;
  }
  return null;
}

/* ------------------------------------------------------------------ */
/* Popis vedení obyčejnými slovy                                       */
/* ------------------------------------------------------------------ */

const CI_SHORT: Record<CiKey, string> = { aerial: "vzduchem", buried: "v zemi", buried_meshed: "v zemi v mřížové uzemňovací soustavě" };
const CE_SHORT: Record<CeKey, string> = { rural: "venkov", suburban: "předměstí", urban: "město", urban_tall: "město s budovami nad 20 m" };
const KIND_SHORT: Record<ShieldKind, string> = {
  unshielded: "nestíněný",
  pen: "TN-C (PEN)",
  shield_bonded: "stíněný, stínění na přípojnici",
  shield_not_bonded: "stíněný, stínění nespojené",
  protective: "bleskově odolný",
  isolating: "oddělovací rozhraní",
};

export function describeLine(l: Pick<LineInput, "service" | "installation" | "lengthM" | "shielding" | "environment" | "lineType" | "adjacentStructure">): string {
  const parts = [
    l.service === "power" ? (l.lineType === "hv_with_transformer" ? "VN s trafem" : "silové") : "telekom./data",
    CI_SHORT[l.installation],
    l.lengthM === undefined ? "délka nezadána" : l.lengthM == null ? "délka neznámá (1 000 m)" : `${String(l.lengthM).replace(".", ",")} m`,
    l.shielding ? KIND_SHORT[shieldKindOf(l.shielding)] : "provedení nezvoleno",
    CE_SHORT[l.environment],
    l.adjacentStructure ? "končí v sousední budově" : null,
  ];
  return parts.filter(Boolean).join(" · ");
}
