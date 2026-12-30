/**
 * Ruční spuštění úloh plateb (jinak je aplikace spouští sama každou hodinu, viz src/instrumentation-node.ts).
 * Ověření: hlavička „Authorization: Bearer <CRON_SECRET>“.
 */
import { timingSafeEqual } from "node:crypto";
import { getConfig } from "@/server/config";
import { runPaymentJobs } from "@/server/services/payment-jobs";

export const dynamic = "force-dynamic";

function authorized(req: Request): boolean {
  const secret = getConfig().CRON_SECRET;
  if (!secret) return false;
  const got = Buffer.from((req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, ""));
  const want = Buffer.from(secret);
  return got.length === want.length && timingSafeEqual(got, want);
}

export async function POST(req: Request) {
  if (!authorized(req)) return Response.json({ error: "forbidden" }, { status: 403 });
  const out = await runPaymentJobs();
  return Response.json(out, { status: out.ok ? 200 : 500 });
}
