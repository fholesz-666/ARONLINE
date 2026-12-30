import { requireAdmin } from "@/server/auth/session";
import { handler, json } from "@/server/http";
import { listAllProjects } from "@/server/services/admin";

export const GET = handler(async (req: Request) => {
  await requireAdmin();
  const sp = new URL(req.url).searchParams;
  return json({ projects: await listAllProjects({ q: sp.get("q")?.slice(0, 100) ?? undefined, includeGuests: sp.get("guests") === "1" }) });
});
