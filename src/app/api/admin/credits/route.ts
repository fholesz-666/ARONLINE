import { z } from "zod";
import { requireAdmin } from "@/server/auth/session";
import { handler, json, readJson } from "@/server/http";
import { adjustCredits, mailUser } from "@/server/services/admin";
import { zAdminMail } from "@/server/services/admin-mail-schema";

export const POST = handler(async (req: Request) => {
  const c = await requireAdmin();
  const body = await readJson(
    req,
    z.object({
      workspaceId: z.string().max(60),
      delta: z.number().int().min(-10_000).max(10_000),
      note: z.string().max(200).default(""),
      /** Komu a co poslat; bez toho se e-mail neposílá */
      userId: z.string().max(60).optional(),
      mail: zAdminMail.optional(),
    }),
  );
  await adjustCredits({ workspaceId: body.workspaceId, delta: body.delta, note: body.note ?? "", adminId: c.user.id });
  const mailSent = body.mail && body.userId ? await mailUser(body.userId, body.mail, c.user.id) : null;
  return json({ ok: true, mailSent });
});
