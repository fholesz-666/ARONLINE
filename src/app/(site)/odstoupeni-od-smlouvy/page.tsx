import type { Metadata } from "next";
import Link from "next/link";
import { WithdrawalForm } from "@/components/withdrawal";
import { getSettings } from "@/server/services/settings";

export const metadata: Metadata = {
  title: "Odstoupit od smlouvy",
  description: "Online odstoupení od smlouvy uzavřené na webu ARONLINE – pro spotřebitele do 14 dnů bez udání důvodu.",
  alternates: { canonical: "/odstoupeni-od-smlouvy" },
};
export const dynamic = "force-dynamic";

export default async function WithdrawalPage({ searchParams }: { searchParams: Promise<{ objednavka?: string }> }) {
  const { operator } = await getSettings();
  const order = (await searchParams).objednavka;
  return (
    <div className="mx-auto max-w-2xl px-4 py-12">
      <h1 className="text-3xl">Odstoupit od smlouvy</h1>
      <p className="mt-4 text-ink-soft">
        Jste-li spotřebitel, můžete od smlouvy uzavřené na tomto webu odstoupit do 14 dnů od jejího uzavření, a to bez udání důvodu. Přijetí vám potvrdíme e-mailem a platbu
        vrátíme do 14 dnů stejným způsobem, jakým jste ji zaplatili.
      </p>
      <p className="mt-3 text-ink-soft">
        U analýzy nebo protokolu, které jste si už odemkli, toto právo zaniká – požádali jste o okamžité zpřístupnění digitálního obsahu. Podrobnosti jsou v{" "}
        <Link className="link" href="/pravni/obchodni-podminky#odstoupeni">
          obchodních podmínkách (čl. 4)
        </Link>
        . Pokud má analýza vadu, využijte{" "}
        <Link className="link" href="/pravni/reklamace">
          reklamaci
        </Link>
        .
      </p>
      <WithdrawalForm order={typeof order === "string" ? order.slice(0, 60) : ""} />
      <p className="mt-6 text-sm text-muted">
        Odstoupit můžete i e-mailem na{" "}
        <a className="link" href={`mailto:${operator.email}`}>
          {operator.email}
        </a>
        . Měsíční přístup se sám neobnovuje a skončí uplynutím zaplaceného měsíce, kvůli jeho ukončení odstupovat nemusíte.
      </p>
    </div>
  );
}
