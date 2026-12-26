/**
 * Varianty ochrany k porovnání: třída LPS a SPD na vstupu vedení (PEB).
 * Ostatní opatření (požární, PTA/PTU, stínění, koordinované SPD) zůstávají podle zadání projektanta.
 * Soubor neobsahuje výpočet – používá ho i prohlížeč.
 */
import type { PbKey, SpdLplKey } from "./tables";

export interface ProtectionVariant {
  id: "none" | "spd" | "lps_iv" | "lps_iii" | "lps_ii" | "lps_i";
  lps: PbKey;
  peb: SpdLplKey;
  /** Název, má-li stavba vnější vedení (se SPD na vstupu). */
  name: string;
  note: string;
}

export const PROTECTION_VARIANTS: ProtectionVariant[] = [
  { id: "none", lps: "none", peb: "none", name: "Bez LPS a SPD", note: "Ostatní opatření podle zadání" },
  { id: "spd", lps: "none", peb: "lpl_iii_iv", name: "Jen SPD", note: "SPD na vstupu vedení pro LPL III–IV" },
  { id: "lps_iv", lps: "lps_iv", peb: "lpl_iii_iv", name: "LPS IV a SPD", note: "SPD na vstupu vedení pro LPL III–IV" },
  { id: "lps_iii", lps: "lps_iii", peb: "lpl_iii_iv", name: "LPS III a SPD", note: "SPD na vstupu vedení pro LPL III–IV" },
  { id: "lps_ii", lps: "lps_ii", peb: "lpl_ii", name: "LPS II a SPD", note: "SPD na vstupu vedení pro LPL II" },
  { id: "lps_i", lps: "lps_i", peb: "lpl_i", name: "LPS I a SPD", note: "SPD na vstupu vedení pro LPL I" },
];

/** Varianty použitelné pro objekt – bez vnějšího vedení nemá varianta „Jen SPD“ smysl. */
export function variantsFor(lineCount: number): ProtectionVariant[] {
  if (lineCount > 0) return PROTECTION_VARIANTS;
  return PROTECTION_VARIANTS.filter((v) => v.id !== "spd").map((v) => ({
    ...v,
    name: v.id === "none" ? "Bez LPS" : v.name.replace(" a SPD", ""),
    note: "Objekt bez vnějšího vedení",
  }));
}

interface ProtectionFields {
  structure?: { lps?: PbKey };
  lines?: { peb?: SpdLplKey }[];
}

/** Která varianta odpovídá zadání; null = vlastní kombinace. */
export function currentVariant(input: ProtectionFields): ProtectionVariant["id"] | null {
  const lines = input.lines ?? [];
  const lps = input.structure?.lps ?? "none";
  return variantsFor(lines.length).find((v) => v.lps === lps && lines.every((l) => (l.peb ?? "none") === v.peb))?.id ?? null;
}
