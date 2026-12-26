/** Porovnání variant ochrany – každá varianta projde stejným výpočtem jako navržený stav. */
import { calculateScenario } from "./calculate";
import { currentVariant, variantsFor, type ProtectionVariant } from "./protection-variants";
import type { Ed2Input } from "./schema";

export interface VariantRisk {
  total: number;
  tolerable: number;
  exceeds: boolean;
}
export interface VariantResult {
  id: ProtectionVariant["id"];
  name: string;
  note: string;
  /** Odpovídá právě zadané ochraně. */
  current: boolean;
  /** Vyhovují všechna hodnocená rizika. */
  ok: boolean;
  risks: Record<string, VariantRisk>;
}

export function withProtection(input: Ed2Input, v: ProtectionVariant): Ed2Input {
  return { ...input, structure: { ...input.structure, lps: v.lps }, lines: input.lines.map((l) => ({ ...l, peb: v.peb })) };
}

export function compareVariants(input: Ed2Input): VariantResult[] {
  const current = currentVariant(input);
  return variantsFor(input.lines.length).map((v) => {
    const out = calculateScenario(withProtection(input, v), "designed");
    const risks = Object.fromEntries(
      Object.entries(out.risks).map(([k, r]) => [k, { total: r!.total, tolerable: r!.tolerable, exceeds: r!.exceeds }]),
    );
    return { id: v.id, name: v.name, note: v.note, current: v.id === current, ok: Object.values(risks).every((r) => !r.exceeds), risks };
  });
}
