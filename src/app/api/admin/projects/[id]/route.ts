import { requireAdmin } from "@/server/auth/session";
import { handler, json } from "@/server/http";
import { adminProject } from "@/server/services/admin";

type Ctx = { params: Promise<{ id: string }> };

export const GET = handler(async (_req: Request, ctx: Ctx) => {
  const c = await requireAdmin();
  const { id } = await ctx.params;
  return json({ project: await adminProject(id, c.user.id) });
});
