/**
 * Pravidelné úlohy plateb: upozornění na konec měsíčního přístupu a dohledání nevyřízených plateb
 * (pojistka pro nedoručenou notifikaci). Spouští je aplikace sama každou hodinu (src/instrumentation-node.ts),
 * ručně je lze spustit přes POST /api/cron/payments. Souběh nevadí, obě úlohy jsou idempotentní.
 */
import { getConfig } from "../config";
import { errorMeta, log } from "../log";
import { paymentsAvailable, remindExpiringAccess, syncPendingPayments } from "../payments/service";

export async function runPaymentJobs(): Promise<Record<string, unknown> & { ok: boolean }> {
  const out: Record<string, unknown> & { ok: boolean } = { ok: true };
  try {
    out.reminders = await remindExpiringAccess();
  } catch (e) {
    log.error("job_reminders_failed", errorMeta(e));
    out.ok = false;
  }
  if (paymentsAvailable().available || getConfig().PAYMENTS_MODE === "mock") {
    try {
      out.pending = await syncPendingPayments();
    } catch (e) {
      log.error("job_pending_failed", errorMeta(e));
      out.ok = false;
    }
  }
  log.info("payment_jobs_done", out);
  return out;
}
