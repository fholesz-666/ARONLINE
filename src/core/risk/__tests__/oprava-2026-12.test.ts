/**
 * Opravy 12/2026:
 *  - koordinovaný systém SPD snižuje PC jen ve stavbě chráněné LPS (tab. B.3, pozn. 1),
 *  - délku úseku a provedení vedení (tab. B.4) musí projektant zadat – nevyplněné hodnoty výpočet nepustí,
 *  - kontrolní přepočet protokolu 26MŠ001 (Plzeň-Lhota, 16. 12. 2026) nezávislým výpočtem.
 */
import { describe, expect, it } from "vitest";
import { calculateScenario, stripProtection } from "../methodologies/csn-en-62305-2-ed2/calculate";
import { zEd2Input, type Ed2Input } from "../methodologies/csn-en-62305-2-ed2/schema";
import { familyHouse } from "./fixtures";

describe("PC a koordinovaný systém SPD (tab. B.3, pozn. 1)", () => {
  const withSpd = (lps: Ed2Input["structure"]["lps"]) => {
    const i = familyHouse();
    i.structure.lps = lps;
    i.zones[0].internalSystems[0].pspd = "lpl_iii_iv";
    return calculateScenario(i, "designed").zones[0];
  };
  it("bez LPS se SPD na PC neuplatní (PSPD = 1), na PM ano", () => {
    const z = withSpd("none");
    expect(z.systems[0].PCi).toBe(1);
    expect(z.systems[0].PMi).toBeCloseTo(0.05 * Math.pow(0.4, 2), 12);
  });
  it("s LPS se SPD na PC uplatní", () => {
    expect(withSpd("lps_iii").systems[0].PCi).toBeCloseTo(0.05, 12);
  });
});

describe("vedení – délka a provedení nesmí zůstat nevyplněné", () => {
  const issuePaths = (i: unknown) => {
    const r = zEd2Input.safeParse(i);
    return r.success ? [] : r.error.issues.map((x) => x.path.join("."));
  };
  it("nevyplněná délka (undefined) je chyba, neznámá délka (null) je přípustná", () => {
    const i = familyHouse() as unknown as { lines: Record<string, unknown>[] };
    delete i.lines[0].lengthM;
    expect(issuePaths(i)).toContain("lines.0.lengthM");
    i.lines[0].lengthM = null;
    expect(issuePaths(i)).not.toContain("lines.0.lengthM");
  });
  it("nezvolené provedení vedení je chyba", () => {
    const i = familyHouse() as unknown as { lines: Record<string, unknown>[] };
    delete i.lines[0].shielding;
    const r = zEd2Input.safeParse(i);
    expect(r.success).toBe(false);
    if (!r.success) {
      const iss = r.error.issues.find((x) => x.path.join(".") === "lines.0.shielding");
      expect(iss?.message).toMatch(/Zvolte provedení vedení/);
    }
  });
});

/** Vstup podle protokolu 26MŠ001 (navržený stav) – výsledky protokolu: R1 = 1,06·10⁻⁶, bez opatření 4,05·10⁻⁵. */
function plzenLhota(): Ed2Input {
  const base = familyHouse();
  const z = base.zones[0];
  return {
    ...base,
    structure: { L: 10.5, W: 9.2, H: 5, prominentHeight: null, cd: "surrounded_same_or_lower", lps: "lps_iii", totalPersons: 4, totalServedUsers: null },
    lightning: { mode: "td", ng: null, td: 25, tdMethod: "annex_a", source: "test" },
    lines: [
      { id: "nn", name: "NN", service: "power", installation: "buried", lineType: "lv_tlc", environment: "suburban", lengthM: 42.1, shielding: "multi_grounded_neutral", shieldResistance: null, peb: "lpl_iii_iv", adjacentStructure: null },
      { id: "tlc", name: "TLC", service: "tlc", installation: "aerial", lineType: "lv_tlc", environment: "suburban", lengthM: 1000, shielding: "aerial_unshielded", shieldResistance: null, peb: "lpl_iii_iv", adjacentStructure: null },
    ],
    zones: [
      {
        ...z,
        id: "in", name: "Vnitřní prostory", persons: 4, hoursPerYear: 6680, fireRisk: "fire_ordinary", fireProvisions: "manual",
        l1: { lt: { source: "table", key: "all" }, lf: { source: "table", key: "hospital_hotel_school_civic" }, lo: null },
        internalSystems: [
          { id: "s1", name: "silnoproud", lineId: "nn", uw: "2.5", ks3: "unshielded_no_precaution", pspd: "lpl_iii_iv" },
          { id: "s2", name: "tlc", lineId: "tlc", uw: "1.5", ks3: "unshielded_avoid_loops", pspd: "none" },
        ],
      },
      {
        ...z,
        id: "out", name: "Venku", location: "outside", persons: 10, hoursPerYear: 4000, floor: "agricultural_concrete", specialHazard: "panic_average",
        l1: { lt: { source: "table", key: "all" }, lf: { source: "table", key: "other" }, lo: null },
        internalSystems: [],
      },
    ],
  };
}

describe("kontrolní přepočet protokolu 26MŠ001 (nezávislý výpočet)", () => {
  it("navržený stav R1 = 1,06·10⁻⁶", () => {
    expect(calculateScenario(plzenLhota(), "designed").risks.L1!.total).toBeCloseTo(1.0598e-6, 9);
  });
  it("referenční stav bez opatření R1 = 4,05·10⁻⁵", () => {
    expect(calculateScenario(stripProtection(plzenLhota()), "unprotected").risks.L1!.total).toBeCloseTo(4.0463e-5, 8);
  });
});
