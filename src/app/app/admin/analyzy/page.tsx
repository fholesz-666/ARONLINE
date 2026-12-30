import { AdminProjects } from "@/components/admin-projects";

export const metadata = { title: "Správa – Analýzy uživatelů" };

export default async function Page({ searchParams }: { searchParams: Promise<{ q?: string | string[]; hoste?: string | string[] }> }) {
  const { q, hoste } = await searchParams;
  return <AdminProjects initialQ={typeof q === "string" ? q.slice(0, 100) : ""} initialGuests={hoste === "1"} />;
}
