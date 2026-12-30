import { AdminProducts } from "@/components/admin";

export const metadata = { title: "Správa – Ceník" };

export default function Page() {
  return (
    <section>
      <p className="max-w-[80ch] text-sm text-ink-soft">
        Změna ceny se projeví u nových objednávek. Již vytvořené objednávky si cenu pamatují.
      </p>
      <AdminProducts />
    </section>
  );
}
