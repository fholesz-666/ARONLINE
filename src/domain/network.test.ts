import { describe, expect, it } from "vitest";
import { localFrame, type LonLat } from "./geometry";
import {
  cdSuggestionFor,
  describeLine,
  hilltopHint,
  lengthToNeighbour,
  nearestNeighbours,
  roofPvLength,
  routeLength,
  shieldKeyFor,
  shieldKindOf,
  suggestEnvironment,
  withInstallation,
} from "./network";

const LON0 = 15.17;
const LAT0 = 50.72;
const frame = localFrame(LON0, LAT0);
/** Obdélník x0..x0+l, y0..y0+w v metrech → obrys WGS84. */
const rect = (x0: number, y0: number, l: number, w: number): LonLat[] =>
  ([[x0, y0], [x0 + l, y0], [x0 + l, y0 + w], [x0, y0 + w], [x0, y0]] as [number, number][]).map((p) => frame.toLonLat(p));

const building = { id: "main", footprint: rect(0, 0, 15, 10), source: "test" };

function site(neighbours: { id: string; x: number; y: number; l: number; w: number; distance: number; h?: number | null; manual?: number | null }[]) {
  return {
    building,
    neighbours: neighbours.map((n) => ({
      id: n.id,
      footprint: rect(n.x, n.y, n.l, n.w),
      distance: n.distance,
      heightEstimate: n.h ?? null,
      heightManual: n.manual ?? null,
      include: true,
    })),
  };
}

describe("okolní budovy", () => {
  it("vrací nejvýše 5 nejbližších s rozměry a porovnáním výšky", () => {
    const s = site(
      Array.from({ length: 8 }, (_, i) => ({ id: `n${i}`, x: 20 + i * 15, y: 0, l: 10, w: 8, distance: 5 + i * 15, h: i === 1 ? 12 : 6 })),
    );
    const near = nearestNeighbours(s, 8);
    expect(near).toHaveLength(5);
    expect(near.map((n) => n.rank)).toEqual([1, 2, 3, 4, 5]);
    expect(near[0].L).toBeCloseTo(10, 0);
    expect(near[0].W).toBeCloseTo(8, 0);
    expect(near[1].compare).toBe("higher");
    expect(near[0].compare).toBe("same_or_lower");
    expect(near[0].within3H).toBe(true); // 5 m ≤ 24 m
    expect(near[4].within3H).toBe(false); // 65 m > 24 m
  });
  it("ruční výška má přednost před odhadem", () => {
    const [n] = nearestNeighbours(site([{ id: "a", x: 20, y: 0, l: 10, w: 8, distance: 5, h: 6, manual: 9 }]), 8);
    expect(n.H).toBe(9);
    expect(n.heightSource).toBe("manual");
  });
  it("návrh CD bere všechny zahrnuté budovy do 3H", () => {
    expect(cdSuggestionFor(site([]), 8)?.key).toBe("isolated");
    expect(cdSuggestionFor(site([{ id: "a", x: 20, y: 0, l: 10, w: 8, distance: 5, h: 12 }]), 8)?.key).toBe("surrounded_higher");
    expect(cdSuggestionFor(site([]), null)).toBeNull();
  });
});

describe("prostředí podél vedení (návrh CE)", () => {
  it("samota je venkov", () => {
    expect(suggestEnvironment(site([]), 8)?.key).toBe("rural");
  });
  it("řídká zástavba rodinných domů je předměstí", () => {
    const nb = Array.from({ length: 20 }, (_, i) => ({ id: `n${i}`, x: -100 + (i % 5) * 40, y: -80 + Math.floor(i / 5) * 40, l: 14, w: 11, distance: 20 + i * 4, h: 7 }));
    const e = suggestEnvironment(site(nb), 8);
    expect(e?.key).toBe("suburban");
    expect(e!.density).toBeGreaterThan(0.05);
    expect(e!.density).toBeLessThan(0.3);
  });
  it("hustá vysoká zástavba je město s budovami nad 20 m", () => {
    const nb = Array.from({ length: 40 }, (_, i) => ({ id: `n${i}`, x: -40 + (i % 8) * 12, y: -40 + Math.floor(i / 8) * 18, l: 11, w: 16, distance: 2 + i, h: i % 10 === 3 ? 24 : 15 }));
    expect(suggestEnvironment(site(nb), 15)?.key).toBe("urban_tall");
    // jediná vysoká budova (kostel, strom ve výškopisu) z města „město s vysokými budovami“ nedělá
    const one = nb.map((n, i) => ({ ...n, h: i === 3 ? 24 : 15 }));
    expect(suggestEnvironment(site(one), 15)?.key).toBe("urban");
  });
  it("bez obrysu objektu nic nenavrhuje", () => {
    expect(suggestEnvironment({ building: null, neighbours: [] })).toBeNull();
  });
});

describe("provedení kabelu (tab. B.4)", () => {
  it("převod volby a uložení na řádek tabulky a zpět", () => {
    expect(shieldKeyFor("unshielded", "buried")).toBe("buried_unshielded");
    expect(shieldKeyFor("unshielded", "aerial")).toBe("aerial_unshielded");
    expect(shieldKeyFor("shield_bonded", "buried_meshed")).toBe("shielded_buried_bonded");
    expect(shieldKeyFor("shield_not_bonded", "aerial")).toBe("shielded_aerial_not_bonded");
    expect(shieldKeyFor("pen", "aerial")).toBe("multi_grounded_neutral");
    for (const k of ["aerial_unshielded", "multi_grounded_neutral", "shielded_buried_bonded", "lightning_protective_cable", "isolating_interface"] as const) {
      expect(shieldKeyFor(shieldKindOf(k), k.includes("aerial") ? "aerial" : "buried")).toBe(k);
    }
  });
  it("změna uložení přepne variantu stínění a u venkovního vedení zruší ρ", () => {
    expect(withInstallation({ installation: "buried", shielding: "shielded_buried_not_bonded", soilResistivity: 200 }, "aerial")).toEqual({
      installation: "aerial",
      shielding: "shielded_aerial_not_bonded",
      soilResistivity: null,
    });
    expect(withInstallation({ installation: "aerial", shielding: "multi_grounded_neutral", soilResistivity: null }, "buried").shielding).toBe("multi_grounded_neutral");
  });
});

describe("délky vedení", () => {
  it("trasa v mapě se měří od obrysu objektu", () => {
    const route = [frame.toLonLat([25, 5]), frame.toLonLat([25, 45])];
    expect(routeLength(route, building.footprint)).toBeCloseTo(10 + 40, 0);
  });
  it("prázdná trasa má nulovou délku", () => {
    expect(routeLength([], building.footprint)).toBe(0);
  });
  it("odhad DC kabelů FVE na střeše a propojení se sousední budovou", () => {
    expect(roofPvLength(15, 10, 8)).toBe(21);
    expect(roofPvLength(null, 10, 8)).toBeNull();
    expect(lengthToNeighbour(0)).toBe(1);
    expect(lengthToNeighbour(7.46)).toBe(7.5);
  });
});

describe("ostatní", () => {
  it("popis vedení obyčejnými slovy", () => {
    expect(
      describeLine({
        service: "power",
        installation: "buried",
        lengthM: 35,
        shielding: "multi_grounded_neutral",
        environment: "suburban",
        lineType: "lv_tlc",
        adjacentStructure: null,
      }),
    ).toBe("silové · v zemi · 35 m · TN-C (PEN) · předměstí");
  });
  it("upozornění na vrchol kopce jen při výrazném převýšení", () => {
    expect(hilltopHint({ prominence: 25, radiusM: 250, higherSamples: 0, samples: 8 })).toContain("CD = 2");
    expect(hilltopHint({ prominence: 25, radiusM: 250, higherSamples: 2, samples: 8 })).toBeNull();
    expect(hilltopHint({ prominence: 3, radiusM: 250, higherSamples: 0, samples: 8 })).toBeNull();
    expect(hilltopHint(null)).toBeNull();
  });
});

describe("oprava 12/2026 – nezvolené provedení a automatické názvy", () => {
  it("změna uložení nezvolené provedení nepřepne na „nestíněné“", async () => {
    const r = withInstallation({ installation: "buried", shielding: undefined as never, soilResistivity: null }, "aerial");
    expect(r.shielding).toBeUndefined();
  });
  it("automatický název se přizpůsobí uložení, vlastní název zůstane", async () => {
    const { autoLineName } = await import("./network");
    expect(autoLineName("Telekom. kabel v zemi – nestíněný", { service: "tlc", installation: "aerial", lineType: "lv_tlc" })).toBe("Telekom. vedení venkovní");
    expect(autoLineName("NN přípojka – kabel v zemi", { service: "power", installation: "aerial", lineType: "lv_tlc" })).toBe("NN přípojka – venkovní vedení");
    expect(autoLineName("Přípojka z pilíře P1", { service: "power", installation: "aerial", lineType: "lv_tlc" })).toBe("Přípojka z pilíře P1");
  });
  it("popis vedení rozliší nezadanou a neznámou délku", () => {
    const base = { service: "power", installation: "buried", shielding: "buried_unshielded", environment: "suburban", lineType: "lv_tlc", adjacentStructure: null } as const;
    expect(describeLine({ ...base, lengthM: undefined as never })).toContain("délka nezadána");
    expect(describeLine({ ...base, lengthM: null })).toContain("délka neznámá (1 000 m)");
    expect(describeLine({ ...base, shielding: undefined as never, lengthM: 10 })).toContain("provedení nezvoleno");
  });
});
