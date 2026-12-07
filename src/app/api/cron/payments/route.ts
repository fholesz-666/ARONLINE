/**
 * Plánovaná úloha plateb (volá ji GitHub Actions, viz .github/workflows/cron.yml):
 * 1. strhne další platby předplatných, kterým končí období (Comgate opakované platby sám nestrhává),
 * 2. dohledá výsledek nevyřízených plateb (pojistka pro nedoručenou push notifikaci).
 * Ověření: hlavička „Authorization: Bearer <CRON_SECRET>“.
 */
import { timingSafeEqual } from "node:crypto";
import { getConfig } from "@/server/config";
import { errorMeta, log } from "@/server/log";
import { chargeDueSubscriptions, paymentsAvailable, syncPendingPayments } from "@/server/payments/service";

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
  if (!paymentsAvailable().available && getConfig().PAYMENTS_MODE !== "mock") {
    return Response.json({ ok: true, skipped: "payments_unavailable" });
  }
  const out: Record<string, unknown> = { ok: true };
  try {
    const renewals = await chargeDueSubscriptions();
    const counts: Record<string, number> = {};
    for (const r of renewals) counts[r.kind] = (counts[r.kind] ?? 0) + 1;
    out.renewals = counts;
  } catch (e) {
    log.error("cron_renewals_failed", errorMeta(e));
    out.ok = false;
  }
  try {
    out.pending = await syncPendingPayments();
  } catch (e) {
    log.error("cron_pending_failed", errorMeta(e));
    out.ok = false;
  }
  log.info("cron_payments_done", out);
  return Response.json(out, { status: out.ok ? 200 : 500 });
}
