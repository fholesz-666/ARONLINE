/**
 * Push notifikace Comgate („URL pro předání výsledku platby“).
 * Comgate posílá POST – u REST API JSON, u HTTP POST protokolu application/x-www-form-urlencoded – s poli
 * transId, merchant, test, price, curr, label, refId, email, secret, status …
 *
 * Bezpečnost: ověří se merchant a secret našeho propojení; skutečný stav platby se ale vždy zjistí
 * dotazem na API Comgate (syncPayment), notifikace sama nic nepřipisuje.
 * Odpověď 2xx = přijato; jinak Comgate notifikaci opakuje (až 1000×) a nakonec pošle e-mail o chybě.
 */
import { clientIp } from "@/server/http";
import { errorMeta, log } from "@/server/log";
import { getConfig } from "@/server/config";
import { PAYMENT_ID_RE } from "@/server/payments/gateway";
import { getComgate, syncPayment } from "@/server/payments/service";
import { hit, LIMITS } from "@/server/ratelimit";

async function readFields(req: Request): Promise<Record<string, unknown>> {
  const type = req.headers.get("content-type") ?? "";
  const text = (await req.text()).slice(0, 20_000);
  if (type.includes("application/json") || text.trimStart().startsWith("{")) {
    try {
      const j = JSON.parse(text) as unknown;
      return j && typeof j === "object" ? (j as Record<string, unknown>) : {};
    } catch {
      return {};
    }
  }
  return Object.fromEntries(new URLSearchParams(text));
}

export async function POST(req: Request) {
  if (await hit(`notify:${clientIp(req)}`, LIMITS.notify)) return new Response("rate limited", { status: 429 });
  const f = await readFields(req);
  const transId = typeof f.transId === "string" ? f.transId : "";
  if (!PAYMENT_ID_RE.test(transId)) return new Response("invalid", { status: 400 });

  if (getConfig().PAYMENTS_MODE !== "mock") {
    let ok = false;
    try {
      ok = getComgate().verifyNotification(f);
    } catch (e) {
      log.error("notify_gateway_unconfigured", errorMeta(e));
      return new Response("retry", { status: 503 });
    }
    if (!ok) {
      log.warn("notify_bad_credentials");
      return new Response("forbidden", { status: 403 });
    }
  }

  try {
    const r = await syncPayment(transId, "notify");
    if (r === null) return new Response("ignored", { status: 200 }); // např. testovací platba v ostrém režimu – zaznamenáno, neopakovat
    if (r.kind === "unknown") {
      // ověřená notifikace k platbě, kterou ještě neznáme (např. obnova předplatného těsně před zápisem) → ať ji Comgate zopakuje
      log.warn("notify_unknown_payment");
      return new Response("unknown", { status: 503 });
    }
    return new Response("OK", { status: 200 });
  } catch (e) {
    log.error("notify_failed", errorMeta(e));
    return new Response("retry", { status: 503 });
  }
}
