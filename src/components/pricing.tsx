import Link from "next/link";
import { DEFAULT_PRODUCTS, isAnalysisProduct } from "@/config/pricing";
import { listProducts } from "@/server/services/billing";

export interface PublicProduct {
  code: string;
  name: string;
  description: string;
  type: "ONE_TIME" | "SUBSCRIPTION";
  priceCzk: number;
  features: string[];
}

/** Ceník z databáze (lze měnit v administraci); při nedostupnosti DB výchozí ceník. */
export async function getPublicProducts(): Promise<PublicProduct[]> {
  try {
    const rows = await listProducts();
    if (rows.length) {
      return rows.map((r) => ({
        code: r.code,
        name: r.name,
        description: r.description,
        type: r.type,
        priceCzk: r.priceHaler / 100,
        features: Array.isArray(r.features) ? (r.features as string[]) : [],
      }));
    }
  } catch {
    /* výchozí ceník */
  }
  return DEFAULT_PRODUCTS.filter((p) => isAnalysisProduct(p.code)).map((p) => ({ ...p }));
}

export function formatCzk(v: number) {
  return `${v.toLocaleString("cs-CZ", { maximumFractionDigits: 2 })} Kč`;
}

export function PricingTable({ products, ctaHref = "/registrace?next=/app/predplatne" }: { products: PublicProduct[]; ctaHref?: string }) {
  return (
    <div className="grid overflow-hidden rounded-md sm:grid-cols-2 lg:grid-cols-4">
      {products.map((p, i) => {
        const main = p.code === "SINGLE";
        return (
          <div key={p.code} className={`flex flex-col p-6 ${main ? "bg-auto text-white" : i % 2 ? "bg-auto-soft" : "bg-[#eaf1fa]"}`}>
            <h3 className="text-lg">{p.name}</h3>
            <p className="mt-2 whitespace-nowrap">
              <span className="text-[2rem] font-bold">{formatCzk(p.priceCzk)}</span>
              {p.type === "SUBSCRIPTION" && <span> / měsíc</span>}
            </p>
            <p className="mt-2 text-[0.95rem]">{p.description}</p>
            <p className="mt-2 text-sm font-semibold">{main ? "Bez registrace – jako host" : "Vyžaduje registraci"}</p>
            <ul className="mt-4 flex-1 list-disc space-y-1.5 pl-5 text-[0.95rem]">
              {p.features.map((f) => (
                <li key={f}>{f}</li>
              ))}
            </ul>
            <Link href={main ? "/prihlaseni?host=1" : ctaHref} className={`btn mt-6 ${main ? "btn-primary" : "btn-dark"}`}>
              {p.type === "SUBSCRIPTION" ? "Objednat předplatné" : main ? "Začít analýzu" : "Koupit balíček"}
            </Link>
          </div>
        );
      })}
    </div>
  );
}
