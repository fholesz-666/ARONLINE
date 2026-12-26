/** Porovnání variant ochrany – vzorový objekt (radnice Jablonec, ilustrační zadání) přepočtený nezávisle ručně. */
import { describe, expect, it } from "vitest";
import { calculateScenario } from "../methodologies/csn-en-62305-2-ed2/calculate";
import { compareVariants } from "../methodologies/csn-en-62305-2-ed2/compare-variants";
import { currentVariant } from "../methodologies/csn-en-62305-2-ed2/protection-variants";
import { zEd2Input } from "../methodologies/csn-en-62305-2-ed2/schema";
import { SAMPLE_INPUT, SAMPLE_VARIANTS } from "@/config/sample";
import { familyHouse } from "./fixtures";

describe("porovnání variant ochrany", () => {
  const input = zEd2Input.parse(SAMPLE_INPUT);
  const v = compareVariants(input);

  it("vzorový objekt: R1 odpovídá samostatnému přepočtu ze vzorců normy", () => {
    // ND, NL, LA, LB dosazené přímo (bez použití jádra)
    const NG = 0.1 * 30;
    const ND = NG * Math.max(55.5 * 46.3 + 6 * 25 * (55.5 + 46.3) + 9 * Math.PI * 25 ** 2, 9 * Math.PI * 51 ** 2) * 0.5 * 1e-6;
    const NL = NG * 40 * (180 + 1000) * 0.5 * 0.1 * 1e-6;
    const occ = 2600 / 8760;
    const LA = 1e-3 * 1e-2 * occ;
    const LB = 0.01 * 5 * 0.1 * occ;
    const own = (PB: number, PEB: number) => (ND * PB + NL * PEB) * (LA + LB);
    const expected = { none: own(1, 1), spd: own(1, 0.05), lps_iv: own(0.2, 0.05), lps_iii: own(0.1, 0.05), lps_ii: own(0.05, 0.02), lps_i: own(0.02, 0.01) };
    for (const r of v) expect(r.risks.L1.total).toBeCloseTo(expected[r.id], 12);
  });

  it("vyhoví až LPS II; hodnoty na úvodní stránce jsou výsledkem jádra", () => {
    expect(v.filter((r) => r.ok).map((r) => r.id)).toEqual(["lps_ii", "lps_i"]);
    expect(SAMPLE_VARIANTS.map((s) => s.r1)).toEqual(v.map((r) => Number((r.risks.L1.total * 1e6).toFixed(2))));
  });

  it("zvolená varianta je totožná s navrženým stavem", () => {
    const cur = v.find((r) => r.current)!;
    expect(cur.id).toBe("lps_ii");
    expect(cur.risks.L1.total).toBe(calculateScenario(input, "designed").risks.L1!.total);
  });

  it("vlastní kombinace nepatří k žádné variantě; bez vedení chybí „Jen SPD“", () => {
    const f = familyHouse();
    f.lines[0].peb = "better_0005";
    expect(currentVariant(f)).toBeNull();
    f.lines = [];
    f.zones[0].internalSystems = [];
    expect(compareVariants(f).map((r) => r.id)).toEqual(["none", "lps_iv", "lps_iii", "lps_ii", "lps_i"]);
  });
});
