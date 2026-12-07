import { describe, expect, it } from "vitest";
import { ComgateGateway, mapComgateState } from "@/server/payments/comgate";
import { GatewayError, shortLabel } from "@/server/payments/gateway";

interface Call {
  url: string;
  method: string;
  headers: Record<string, string>;
  body: Record<string, unknown> | null;
}

/** Simulované odpovědi podle https://apidoc.comgate.cz/api/rest/ */
function fakeFetch(calls: Call[]): typeof fetch {
  return (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    calls.push({
      url,
      method: init?.method ?? "GET",
      headers: Object.fromEntries(Object.entries((init?.headers as Record<string, string>) ?? {})),
      body: init?.body ? (JSON.parse(String(init.body)) as Record<string, unknown>) : null,
    });
    const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { "content-type": "application/json" } });
    if (url.endsWith("/v2.0/payment.json")) return json({ code: 0, message: "OK", transId: "AB12-CD34-EF56", redirect: "https://payments.comgate.cz/client/instructions/index?id=AB12-CD34-EF56" }, 201);
    if (url.endsWith("/v2.0/payment/transId/AB12-CD34-EF56.json"))
      return json({ code: 0, message: "OK", test: "true", price: "14900", curr: "CZK", label: "Balíček 20", refId: "AR20261207-000001", transId: "AB12-CD34-EF56", status: "PAID" });
    if (url.endsWith("/v2.0/payment/transId/XX12-XX34-XX56.json")) return json({ code: 0, message: "OK", price: 100, curr: "CZK", refId: "AR1", status: "CANCELLED" });
    if (url.endsWith("/v2.0/recurring.json")) return json({ code: 0, message: "OK", transId: "RR12-RR34-RR56" });
    if (url.endsWith("/v2.0/refund.json")) return json({ code: 0, message: "OK" });
    return json({ code: 1400, message: "Chybný dotaz" }, 400);
  }) as typeof fetch;
}

describe("Comgate klient (REST API v2.0)", () => {
  const calls: Call[] = [];
  const gw = new ComgateGateway({ merchant: "123456", secret: "tajne-heslo", test: true, fetchImpl: fakeFetch(calls) });

  it("založení platby: Basic auth, JSON, částka v haléřích, refId, návratové URL", async () => {
    const r = await gw.createPayment({
      orderNumber: "AR20261207-000001",
      amountHaler: 14900,
      label: "Balíček 20 analýz rizika",
      payerEmail: "zakaznik@example.cz",
      payerName: "Jan Novák",
      returnUrl: "https://aronline.cz/platba/navrat?id=${id}&refId=${refId}",
      notifyUrl: "https://aronline.cz/api/payments/notify",
    });
    expect(r).toEqual({ id: "AB12-CD34-EF56", gwUrl: expect.stringContaining("payments.comgate.cz"), state: "CREATED" });
    const c = calls.at(-1)!;
    expect(c.url).toBe("https://payments.comgate.cz/v2.0/payment.json");
    expect(c.method).toBe("POST");
    expect(c.headers.Authorization).toBe(`Basic ${Buffer.from("123456:tajne-heslo").toString("base64")}`);
    expect(c.headers["Content-Type"]).toBe("application/json");
    expect(c.body).toMatchObject({
      test: true,
      price: 14900,
      curr: "CZK",
      refId: "AR20261207-000001",
      method: "ALL",
      email: "zakaznik@example.cz",
      fullName: "Jan Novák",
      country: "CZ",
      lang: "cs",
      url_paid: "https://aronline.cz/platba/navrat?id=${id}&refId=${refId}",
      url_cancelled: "https://aronline.cz/platba/navrat?id=${id}&refId=${refId}",
      url_pending: "https://aronline.cz/platba/navrat?id=${id}&refId=${refId}",
    });
    expect(String(c.body!.label).length).toBeLessThanOrEqual(16);
    expect(c.body).not.toHaveProperty("initRecurring");
    expect(c.body).not.toHaveProperty("secret"); // heslo jen v hlavičce
  });

  it("předplatné: initRecurring a jen platba kartou", async () => {
    await gw.createPayment({
      orderNumber: "AR1",
      amountHaler: 49900,
      label: "Předplatné Profi",
      payerEmail: "a@b.cz",
      payerName: "",
      returnUrl: "https://x/navrat",
      notifyUrl: "https://x/notify",
      initRecurring: true,
    });
    expect(calls.at(-1)!.body).toMatchObject({ initRecurring: true, method: "CARD_ALL", fullName: "a@b.cz" });
  });

  it("stav platby: převod na sjednocené stavy, částka a refId", async () => {
    const s = await gw.getStatus("AB12-CD34-EF56");
    expect(s).toMatchObject({ id: "AB12-CD34-EF56", state: "PAID", amountHaler: 14900, currency: "CZK", orderNumber: "AR20261207-000001", test: true });
    expect(calls.at(-1)!.method).toBe("GET");
    expect((await gw.getStatus("XX12-XX34-XX56")).state).toBe("CANCELED");
    expect(mapComgateState("PENDING")).toBe("CREATED");
    expect(mapComgateState("AUTHORIZED")).toBe("AUTHORIZED");
  });

  it("neplatné ID se na bránu vůbec neodešle", async () => {
    const n = calls.length;
    await expect(gw.getStatus("../../etc")).rejects.toBeInstanceOf(GatewayError);
    expect(calls.length).toBe(n);
  });

  it("další platba předplatného: /recurring s initRecurringId", async () => {
    const r = await gw.chargeRecurring({ initRecurringId: "AB12-CD34-EF56", orderNumber: "AR1", amountHaler: 49900, label: "Předplatné" });
    expect(r.id).toBe("RR12-RR34-RR56");
    expect(calls.at(-1)!.url).toBe("https://payments.comgate.cz/v2.0/recurring.json");
    expect(calls.at(-1)!.body).toMatchObject({ initRecurringId: "AB12-CD34-EF56", price: 49900, curr: "CZK", refId: "AR1", test: true });
  });

  it("vrácení platby", async () => {
    await gw.refund("AB12-CD34-EF56", 14900, "AR1");
    expect(calls.at(-1)!.body).toEqual({ transId: "AB12-CD34-EF56", amount: 14900, test: true, refId: "AR1" });
  });

  it("chyba brány (code ≠ 0) → GatewayError s kódem", async () => {
    await expect(gw.getStatus("NO12-NO34-NO56")).rejects.toMatchObject({ name: "GatewayError", code: 1400, status: 400 });
  });

  it("ověření push notifikace podle merchant a secret", () => {
    expect(gw.verifyNotification({ merchant: "123456", secret: "tajne-heslo" })).toBe(true);
    expect(gw.verifyNotification({ merchant: "123456", secret: "spatne" })).toBe(false);
    expect(gw.verifyNotification({ merchant: "999", secret: "tajne-heslo" })).toBe(false);
    expect(gw.verifyNotification({})).toBe(false);
  });

  it("krátký popis platby má nejvýš 16 znaků", () => {
    expect(shortLabel("Jednorázová analýza rizika")).toHaveLength(16);
    expect(shortLabel("  ")).toBe("ARONLINE");
  });
});
