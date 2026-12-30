import { requireAdmin } from "@/server/auth/session";
import { handler, HttpError, json, readJson } from "@/server/http";
import { mailUser } from "@/server/services/admin";
import { zAdminMail } from "@/server/services/admin-mail-schema";

type Ctx = { params: Promise<{ id: string }> };

export const POST = handler(async (req: Request, ctx: Ctx) => {
  const c = await requireAdmin();
  const { id } = await ctx.params;
  if (!(await mailUser(id, await readJson(req, zAdminMail), c.user.id))) throw new HttpError(502, "mail_failed", "E-mail se nepodařilo odeslat.");
  return json({ ok: true });
});
