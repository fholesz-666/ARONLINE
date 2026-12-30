import { requireAdmin } from "@/server/auth/session";
import { adminDocument } from "@/server/documents/export";
import { handler } from "@/server/http";

type Ctx = { params: Promise<{ id: string }> };

export const GET = handler(async (_req: Request, ctx: Ctx) => {
  const c = await requireAdmin();
  const { id } = await ctx.params;
  const body = await adminDocument({ projectId: id, adminId: c.user.id });
  return new Response(new Uint8Array(body), {
    headers: { "Content-Type": "application/pdf", "Content-Disposition": "inline; filename=nahled.pdf", "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" },
  });
});
