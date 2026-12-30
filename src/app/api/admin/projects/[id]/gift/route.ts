import { z } from "zod";
import { requireAdmin } from "@/server/auth/session";
import { handler, json, readJson } from "@/server/http";
import { giftProject, listAllProjects, mailUser } from "@/server/services/admin";
import { zAdminMail } from "@/server/services/admin-mail-schema";

type Ctx = { params: Promise<{ id: string }> };

export const POST = handler(async (req: Request, ctx: Ctx) => {
  const c = await requireAdmin();
  const { id } = await ctx.params;
  const { mail } = await readJson(req, z.object({ mail: zAdminMail.optional() }));
  await giftProject(id, c.user.id);
  let mailSent: boolean | null = null;
  if (mail) {
    const [p] = await listAllProjects({ id });
    mailSent = p.isGuest ? false : await mailUser(p.userId, mail, c.user.id);
  }
  return json({ ok: true, mailSent });
});
