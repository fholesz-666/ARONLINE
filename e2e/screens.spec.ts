import { expect, test, type Page } from "@playwright/test";
import { execSync } from "node:child_process";

/** Dočasné: snímky obrazovek kroků Okolí a Přívodní vedení se skutečnými daty ČÚZK (PC i mobil). */
test.skip(!process.env.E2E_SCREENS, "jen na vyžádání");

const email = `screens-${Date.now()}@example.cz`;
const dir = process.env.E2E_SCREENS ?? "shots";

async function shot(page: Page, name: string) {
  await page.waitForTimeout(1500); // dlaždice mapy
  await page.screenshot({ path: `${dir}/${name}.png`, fullPage: true });
}

test("snímky zadávání okolí a vedení", async ({ page }) => {
  test.setTimeout(240_000);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/registrace");
  await page.getByLabel("Jméno a příjmení").fill("Test Projektant");
  await page.getByLabel("E-mail").fill(email);
  await page.getByLabel("Heslo").fill("Bezpecne-heslo-123");
  await page.getByRole("checkbox").first().check();
  await page.getByRole("button", { name: "Založit účet" }).click();
  await expect(page).toHaveURL(/\/app\/profil/);
  const url = (process.env.DATABASE_URL ?? "").split("?")[0];
  execSync(`psql "${url}" -c "update users set email_verified_at = now() where email = '${email}'"`);
  await page.goto("/app");
  await page.getByLabel("Název projektu").fill("RD snímky");
  await page.getByRole("button", { name: "Založit analýzu" }).click();
  await expect(page).toHaveURL(/\/app\/projekty\//);
  const base = page.url().split("?")[0];

  await page.goto(`${base}?krok=objekt`);
  await page.getByLabel("Adresa nebo parcela").fill(process.env.E2E_ADDRESS ?? "Mírové náměstí 19, Jablonec nad Nisou");
  const opt = page.getByRole("option").first();
  let real = true;
  try {
    await opt.click({ timeout: 20_000 });
    await expect(page.getByText("Zastavěná plocha obrysu")).toBeVisible({ timeout: 60_000 });
  } catch {
    real = false;
  }
  if (!real) {
    // ČÚZK z běžce nedostupné → syntetické okolí (obdélníky budov kolem bodu v Jablonci)
    const id = base.split("/").pop()!;
    const origin = new URL(base).origin;
    const g = await page.request.get(`/api/projects/${id}`);
    const proj = (await g.json()).project;
    const lon0 = 15.17062, lat0 = 50.72448, kx = 111320 * Math.cos((lat0 * Math.PI) / 180), ky = 110574;
    const rect = (x: number, y: number, l: number, w: number) =>
      [[x, y], [x + l, y], [x + l, y + w], [x, y + w], [x, y]].map(([a, b]) => [lon0 + a / kx, lat0 + b / ky]);
    const nb = [
      [20, 2, 12, 9, 8, 6.5], [-30, -5, 10, 8, 15, 7.2], [3, 28, 14, 10, 18, 9.8], [25, -28, 6, 6, 21, 3.1], [-12, -35, 16, 11, 25, null],
      [45, 10, 12, 10, 30, 7], [-45, 20, 10, 10, 38, 6], [10, 55, 13, 9, 45, 8], [-40, -45, 9, 8, 52, 5], [60, -30, 14, 12, 58, 7.5],
    ].map(([x, y, l, w, d, h], i) => ({ id: `n${i}`, footprint: rect(x as number, y as number, l as number, w as number), distance: d, heightEstimate: h, heightManual: null, include: true }));
    const data = proj.data;
    const live = await page.request.get(`/api/geo/site?lon=15.17062&lat=50.72448`);
    const sl = live.ok() ? await live.json() : null;
    console.log("geo/site", live.status(), sl?.building ? "budova" : "bez budovy", sl?.neighbours?.length);
    if (sl?.building) {
      data.site.location = sl.location;
      data.site.address = sl.address ? { text: sl.address } : null;
      data.site.building = { id: sl.building.id, footprint: sl.building.footprint, area: sl.building.area, length: sl.building.length, width: sl.building.width, heightEstimate: sl.building.heightEstimate, terrainElevation: sl.building.terrainElevation, source: sl.building.source };
      data.site.neighbours = sl.neighbours.map((n: { id: string; footprint: number[][]; distance: number; heightEstimate: number | null }) => ({ id: n.id, footprint: n.footprint, distance: n.distance, heightEstimate: n.heightEstimate, heightManual: null, include: true }));
      data.site.terrain = sl.terrain;
      data.calc.structure = { ...data.calc.structure, L: sl.building.length, W: sl.building.width, H: sl.building.heightEstimate ?? 10 };
      const put = await page.request.put(`/api/projects/${id}`, { data: { version: proj.version, data }, headers: { Origin: origin } });
      expect(put.ok()).toBeTruthy();
      await page.reload();
      real = true;
    }
  }
  if (!real) {
    const id = base.split("/").pop()!;
    const origin = new URL(base).origin;
    const g = await page.request.get(`/api/projects/${id}`);
    const proj = (await g.json()).project;
    const lon0 = 15.17062, lat0 = 50.72448, kx = 111320 * Math.cos((lat0 * Math.PI) / 180), ky = 110574;
    const rect = (x: number, y: number, l: number, w: number) =>
      [[x, y], [x + l, y], [x + l, y + w], [x, y + w], [x, y]].map(([a, b]) => [lon0 + a / kx, lat0 + b / ky]);
    const nb = [
      [20, 2, 12, 9, 8, 6.5], [-30, -5, 10, 8, 15, 7.2], [3, 28, 14, 10, 18, 9.8], [25, -28, 6, 6, 21, 3.1], [-12, -35, 16, 11, 25, null],
      [45, 10, 12, 10, 30, 7], [-45, 20, 10, 10, 38, 6], [10, 55, 13, 9, 45, 8], [-40, -45, 9, 8, 52, 5], [60, -30, 14, 12, 58, 7.5],
    ].map(([x, y, l, w, d, h], i) => ({ id: `n${i}`, footprint: rect(x as number, y as number, l as number, w as number), distance: d, heightEstimate: h, heightManual: null, include: true }));
    const data = proj.data;
    data.site.location = { lon: lon0 + 7 / kx, lat: lat0 + 5 / ky };
    data.site.address = { text: "Mírové náměstí 19, Jablonec nad Nisou (syntetická data)" };
    data.site.building = { id: "main", footprint: rect(0, 0, 14, 10), area: 140, length: 14, width: 10, heightEstimate: 8.4, terrainElevation: 500, source: "test" };
    data.site.neighbours = nb;
    data.site.terrain = { prominence: 2, radiusM: 250, higherSamples: 3, samples: 8 };
    data.calc.structure = { ...data.calc.structure, L: 14, W: 10, H: 8.4 };
    const put = await page.request.put(`/api/projects/${id}`, { data: { version: proj.version, data }, headers: { Origin: origin } });
    expect(put.ok()).toBeTruthy();
    await page.reload();
  }
  await shot(page, "01-objekt-pc");

  await page.goto(`${base}?krok=okoli`);
  await expect(page.getByRole("heading", { name: "Nejbližší budovy" })).toBeVisible({ timeout: 30_000 });
  await shot(page, "02-okoli-pc");

  await page.goto(`${base}?krok=vedeni`);
  await page.getByRole("button", { name: /Elektřina z distribuční sítě/ }).click();
  await page.getByRole("button", { name: /FVE na střeše/ }).click();
  await page.getByRole("button", { name: /Kabel do jiné budovy/ }).click();
  await page.getByRole("button", { name: /^Budova 1/ }).first().click();
  await shot(page, "03-vedeni-pc");

  // měření trasy v mapě u prvního vedení
  await page.getByRole("button", { name: "Změřit v mapě" }).first().click();
  await page.waitForTimeout(1200);
  const map = page.locator(".leaflet-container").first();
  const box = (await map.boundingBox())!;
  await page.mouse.click(box.x + box.width * 0.15, box.y + box.height * 0.85);
  await page.mouse.click(box.x + box.width * 0.06, box.y + box.height * 0.6);
  await shot(page, "04-vedeni-mereni-pc");
  await page.getByRole("button", { name: "Hotovo" }).click();
  await shot(page, "05-vedeni-zmereno-pc");

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`${base}?krok=okoli`);
  await expect(page.getByRole("heading", { name: "Nejbližší budovy" })).toBeVisible({ timeout: 30_000 });
  await shot(page, "06-okoli-mobil");
  await page.goto(`${base}?krok=vedeni`);
  await expect(page.getByLabel("Zdroj údajů o vedení").first()).toBeVisible();
  await shot(page, "07-vedeni-mobil");
  await page.goto(`${base}?krok=kontrola`);
  await shot(page, "08-kontrola-mobil");
});
