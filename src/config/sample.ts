/**
 * Ukázkové zadání na úvodní stránce a v ukázkové dokumentaci: radnice Jablonec nad Nisou.
 * Rozměry (RÚIAN), výšky (výškopis ČÚZK) a Td (mapa ČHMÚ) jsou z veřejných dat;
 * přípojky, požární riziko, počet osob a doba pobytu jsou zvolené jen pro ukázku.
 */
import type { Ed2Input } from "@/core/risk/methodologies/csn-en-62305-2-ed2/schema";

export const SAMPLE_INPUT: Ed2Input = {
  structure: { L: 55.5, W: 46.3, H: 25, prominentHeight: 51, cd: "surrounded_same_or_lower", lps: "lps_ii", totalPersons: 150, totalServedUsers: null },
  lightning: { mode: "td", ng: null, td: 30, tdMethod: "annex_a", source: "Izokeraunická mapa ČR (ČHMÚ), 25–30 dnů" },
  lossTypes: { L1: true, L2: false, L3: false, L4: false },
  options: { l1InternalSystemsEndangerLife: false, l4Animals: false },
  tolerableL4: null,
  lines: [
    { id: "nn", name: "Přípojka NN", service: "power", installation: "buried", lineType: "lv_tlc", environment: "urban", lengthM: 180, shielding: "multi_grounded_neutral", shieldResistance: null, peb: "lpl_ii", adjacentStructure: null },
    { id: "tlc", name: "Sdělovací přípojka", service: "tlc", installation: "buried", lineType: "lv_tlc", environment: "urban", lengthM: null, shielding: "buried_unshielded", shieldResistance: null, peb: "lpl_ii", adjacentStructure: null },
  ],
  zones: [
    {
      id: "z1",
      name: "Vnitřní prostory radnice",
      location: "inside",
      persons: 150,
      hoursPerYear: 2600,
      floor: "marble_ceramic",
      pta: ["none"],
      ptu: "none",
      fireRisk: "fire_ordinary",
      fireProvisions: "none",
      specialHazard: "panic_average",
      l1: { lt: { source: "table", key: "all" }, lf: { source: "table", key: "hospital_hotel_school_civic" }, lo: null },
      l2: null,
      l3: null,
      l4: null,
      shieldExternal: { wm: null, continuous: false },
      shieldInternal: { wm: null, continuous: false },
      internalSystems: [
        { id: "s1", name: "Silnoproudé rozvody", lineId: "nn", uw: "2.5", ks3: "unshielded_no_precaution", pspd: "lpl_ii" },
        { id: "s2", name: "Datové rozvody", lineId: "tlc", uw: "1.5", ks3: "unshielded_no_precaution", pspd: "lpl_ii" },
      ],
    },
  ],
};

/** R1 v násobcích 10⁻⁶ za rok; shodu s jádrem hlídá variants.test.ts. */
export const SAMPLE_VARIANTS = [
  { name: "Bez ochrany", r1: 174.56 },
  { name: "Jen SPD", r1: 164.56 },
  { name: "LPS IV a SPD", r1: 33.33 },
  { name: "LPS III a SPD", r1: 16.93 },
  { name: "LPS II a SPD", r1: 8.41 },
  { name: "LPS I a SPD", r1: 3.39 },
];
