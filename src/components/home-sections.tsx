import { SAMPLE_VARIANTS } from "@/config/sample";

/** Poloha na logaritmickém měřítku: 0,1 × RT = 0 %, RT = 33,3 %, 100 × RT = 100 %. */
export function riskBarWidth(total: number, tolerable: number): number {
  if (!(total > 0)) return 0;
  return Math.min(100, Math.max(2, ((Math.log10(total / tolerable) + 1) / 3) * 100));
}
export const RT_POSITION = 100 / 3;

export function riskColor(total: number, tolerable: number): string {
  const r = total / tolerable;
  return r <= 1 ? "#1b7a48" : r <= 2 ? "#e58a12" : r <= 5 ? "#e0651f" : "#c62828";
}

export function SampleBars() {
  return (
    <figure className="m-0">
      <ul className="space-y-3.5">
        {SAMPLE_VARIANTS.map((v) => (
          <li key={v.name} className="grid grid-cols-[7.2rem_minmax(0,1fr)_3.6rem] items-center gap-3 text-[0.95rem] sm:grid-cols-[8.5rem_minmax(0,1fr)_4rem] sm:gap-4 sm:text-base">
            <span className={v.r1 === 8.41 ? "font-bold" : ""}>{v.name}</span>
            <span className="relative block h-8 bg-line-soft">
              <span className="absolute inset-y-0 left-0" style={{ width: `${riskBarWidth(v.r1, 10)}%`, background: riskColor(v.r1, 10) }} />
              <span className="absolute -inset-y-1.5 w-[3px] bg-ink" style={{ left: `${RT_POSITION}%` }} />
            </span>
            <span className="text-right font-bold">{v.r1.toLocaleString("cs-CZ", { minimumFractionDigits: 2 })}</span>
          </li>
        ))}
      </ul>
      <figcaption className="mt-4 text-sm text-muted">R1 v násobcích 10⁻⁶ za rok, logaritmické měřítko. Přípustná hodnota je 10.</figcaption>
    </figure>
  );
}
