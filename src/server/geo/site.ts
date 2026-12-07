/**
 * Automatické zjištění objektu a okolí z dat ČÚZK.
 * Každá hodnota nese zdroj a kvalitu; nic se nedomýšlí – chybějící údaj zůstane null.
 */
import {
  centroid,
  exteriorSamples,
  interiorSamples,
  localFrame,
  median,
  minAreaRect,
  pointInPolygon,
  pointPolygonDistance,
  polygonArea,
  polygonDistance,
  type LonLat,
  type XY,
} from "@/domain/geometry";
import { buildingsInEnvelope, elevationAt, parcelAt, reverseGeocode, RUIAN_USE, RUIAN_USE_TO_TYPE, type RuianBuilding } from "./cuzk";

export interface SiteBuilding {
  id: string;
  footprint: LonLat[];
  area: number;
  length: number;
  width: number;
  orientationDeg: number;
  floors: number | null;
  use: string | null;
  suggestedType: string | null;
  geometrySource: string | null;
  heightEstimate: number | null;
  terrainElevation: number | null;
  surfaceElevation: number | null;
  source: string;
}

export interface SiteNeighbour {
  id: string;
  footprint: LonLat[];
  distance: number;
  area: number;
  floors: number | null;
  heightEstimate: number | null;
}

export interface SiteLookup {
  location: { lon: number; lat: number };
  address: string | null;
  parcel: { label: string; cadastralArea: string | null; areaM2: number | null } | null;
  building: SiteBuilding | null;
  candidates: { id: string; distance: number; area: number }[];
  neighbours: SiteNeighbour[];
  /** Převýšení terénu u objektu nad okolím (orientační, z DMR 5G). */
  terrain: SiteTerrain | null;
  notes: string[];
  retrievedAt: string;
}

export interface SiteTerrain {
  /** Terén u objektu − medián terénu v okruhu radiusM (m); null = nezjištěno. */
  prominence: number | null;
  radiusM: number;
  /** Kolik vzorků v okruhu leží výš než terén u objektu. */
  higherSamples: number;
  samples: number;
}

const TERRAIN_RADIUS_M = 250;
const TERRAIN_SAMPLES = 8;

/** Porovná terén u objektu s terénem v okruhu 250 m (8 bodů) – podklad pro úvahu o CD = 2. */
async function terrainRelief(ringXY: XY[], frame: ReturnType<typeof localFrame>, terrainAtBuilding: number | null): Promise<SiteTerrain | null> {
  if (terrainAtBuilding == null) return null;
  const c = centroid(ringXY);
  const pts = Array.from({ length: TERRAIN_SAMPLES }, (_, i) => {
    const a = (2 * Math.PI * i) / TERRAIN_SAMPLES;
    return frame.toLonLat([c[0] + TERRAIN_RADIUS_M * Math.sin(a), c[1] + TERRAIN_RADIUS_M * Math.cos(a)]);
  });
  const vals = (await pool(pts, 4, ([lon, lat]) => elevationAt("dmr", lon, lat))).filter((v): v is number => v != null);
  const med = median(vals);
  return {
    prominence: med != null ? Math.round((terrainAtBuilding - med) * 10) / 10 : null,
    radiusM: TERRAIN_RADIUS_M,
    higherSamples: vals.filter((v) => v > terrainAtBuilding).length,
    samples: vals.length,
  };
}

const SRC_RUIAN = "RÚIAN (ČÚZK), vrstva Stavební objekt";

async function pool<T, R>(items: T[], limit: number, fn: (t: T) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length);
  let i = 0;
  await Promise.all(
    Array.from({ length: Math.min(limit, items.length) }, async () => {
      while (i < items.length) {
        const idx = i++;
        out[idx] = await fn(items[idx]);
      }
    }),
  );
  return out;
}

function outerRing(b: RuianBuilding): LonLat[] {
  // největší prstenec = vnější obrys
  return [...b.rings].sort((a, c) => c.length - a.length)[0] as LonLat[];
}

/** Odhad výšky: max. povrch uvnitř obrysu − medián terénu kolem objektu. */
async function estimateHeight(ringXY: XY[], frame: ReturnType<typeof localFrame>, detailed: boolean) {
  // u okolních budov 3 body (u členitého obrysu leží těžiště mimo budovu, např. ve dvoře)
  const inside = interiorSamples(ringXY, detailed ? 5 : 3).map((p) => frame.toLonLat(p));
  const outside = exteriorSamples(ringXY, 3, detailed ? 4 : 2).map((p) => frame.toLonLat(p));
  const surf = (await pool(inside, 4, ([lon, lat]) => elevationAt("dmp", lon, lat))).filter((v): v is number => v != null);
  const terr = (await pool(outside, 4, ([lon, lat]) => elevationAt("dmr", lon, lat))).filter((v): v is number => v != null);
  const terrain = median(terr);
  const surface = surf.length ? Math.max(...surf) : null;
  const h = terrain != null && surface != null ? surface - terrain : null;
  return {
    terrain,
    surface,
    height: h != null && h >= 1.5 && h < 300 ? Math.round(h * 10) / 10 : null,
  };
}

export async function lookupSite(lon: number, lat: number, opts: { neighbourRadiusM?: number; pickBuildingId?: string } = {}): Promise<SiteLookup> {
  const notes: string[] = [];
  const frame = localFrame(lon, lat);
  const radius = opts.neighbourRadiusM ?? 120;
  const here: XY = [0, 0];

  const [buildings, parcel, address] = await Promise.all([
    buildingsInEnvelope(lon, lat, radius + 30).catch((e) => {
      notes.push(`Budovy z RÚIAN se nepodařilo načíst: ${e instanceof Error ? e.message : "chyba"}`);
      return [] as RuianBuilding[];
    }),
    parcelAt(lon, lat).catch(() => {
      notes.push("Parcelu se nepodařilo zjistit – doplňte ručně.");
      return null;
    }),
    reverseGeocode(lon, lat).catch(() => null),
  ]);

  const shapes = buildings.map((b) => {
    const ring = outerRing(b);
    const xy = ring.map((p) => frame.toXY(p));
    return { b, ring, xy, dist: pointPolygonDistance(here, xy), area: polygonArea(xy) };
  });

  // Hlavní budova: zvolená uživatelem, nebo budova obsahující bod, nebo nejbližší do 15 m
  const main =
    (opts.pickBuildingId ? shapes.find((s) => String(s.b.objectId) === opts.pickBuildingId) : undefined) ??
    shapes.find((s) => pointInPolygon(here, s.xy)) ??
    [...shapes].filter((s) => s.dist <= 15).sort((a, c) => a.dist - c.dist)[0];

  const candidates = shapes
    .filter((s) => s.dist <= 40)
    .sort((a, c) => a.dist - c.dist)
    .slice(0, 10)
    .map((s) => ({ id: String(s.b.objectId), distance: Math.round(s.dist * 10) / 10, area: Math.round(s.area) }));

  let building: SiteBuilding | null = null;
  let neighbours: SiteNeighbour[] = [];
  let terrain: SiteTerrain | null = null;
  if (!main) {
    notes.push("V místě nebyla v RÚIAN nalezena budova s obrysem. Zadejte rozměry ručně nebo vyberte budovu v mapě.");
  } else {
    const rect = minAreaRect(main.xy);
    const est = await estimateHeight(main.xy, frame, true);
    const useCode = Number(main.b.attributes.zpusobvyuzitikod);
    const floors = main.b.attributes.pocetpodlazi != null ? Number(main.b.attributes.pocetpodlazi) : null;
    const zdroj = Number(main.b.attributes.zdroj);
    building = {
      id: String(main.b.objectId),
      footprint: main.ring,
      area: Math.round(main.area * 10) / 10,
      length: Math.round(rect.length * 100) / 100,
      width: Math.round(rect.width * 100) / 100,
      orientationDeg: Math.round(rect.orientationDeg),
      floors,
      use: RUIAN_USE[useCode] ?? null,
      suggestedType: RUIAN_USE_TO_TYPE[useCode] ?? null,
      geometrySource: zdroj === 1 ? "DKM" : zdroj === 2 ? "UKM" : null,
      heightEstimate: est.height,
      terrainElevation: est.terrain != null ? Math.round(est.terrain * 10) / 10 : null,
      surfaceElevation: est.surface,
      source: SRC_RUIAN,
    };
    terrain = await terrainRelief(main.xy, frame, est.terrain).catch(() => null);
    if (est.height == null) notes.push("Výšku objektu se nepodařilo odhadnout z výškopisu – zadejte ji ručně.");
    else
      notes.push(
        "Výška je jen orientační odhad z digitálního modelu povrchu (DMP 1G může být starší než stavba, zachycuje i stromy a nástavby). Ověřte ji podle výkresů.",
      );
    if (main.b.rings.length > 1) notes.push("Obrys budovy obsahuje více částí (např. dvůr) – rozměry jsou z vnějšího obrysu.");

    const near = shapes
      .filter((s) => s !== main)
      .map((s) => ({ s, d: polygonDistance(main!.xy, s.xy) }))
      .filter((x) => x.d <= radius)
      .sort((a, c) => a.d - c.d)
      .slice(0, 40);
    // výšku odhadujeme jen pro nejbližších 10 budov (omezení počtu dotazů)
    const heights = await pool(near.slice(0, 10), 3, (x) => estimateHeight(x.s.xy, frame, false));
    neighbours = near.map((x, i) => ({
      id: String(x.s.b.objectId),
      footprint: x.s.ring,
      distance: Math.round(x.d * 10) / 10,
      area: Math.round(x.s.area),
      floors: x.s.b.attributes.pocetpodlazi != null ? Number(x.s.b.attributes.pocetpodlazi) : null,
      heightEstimate: heights[i]?.height ?? null,
    }));
  }

  return {
    location: { lon, lat },
    address: address?.address ?? null,
    parcel,
    building,
    candidates,
    neighbours,
    terrain,
    notes,
    retrievedAt: new Date().toISOString(),
  };
}

export { suggestCd, type CdSuggestion } from "@/domain/cd";
