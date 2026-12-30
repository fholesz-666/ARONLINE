import { AdminProjectDetail } from "@/components/admin-projects";

export const metadata = { title: "Správa – Analýza" };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <AdminProjectDetail id={id} />;
}
