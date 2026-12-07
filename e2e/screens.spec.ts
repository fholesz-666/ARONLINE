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
  await page.getByLabel("Adresa nebo parcela").fill(process.env.E2E_ADDRESS ?? "Lesní 1155, Jablonec nad Nisou");
  await page.getByRole("option").first().click({ timeout: 30_000 });
  await expect(page.getByText("Zastavěná plocha obrysu")).toBeVisible({ timeout: 60_000 });
  await shot(page, "01-objekt-pc");

  await page.goto(`${base}?krok=okoli`);
  await expect(page.getByText("Nejbližší budovy")).toBeVisible({ timeout: 30_000 });
  await shot(page, "02-okoli-pc");

  await page.goto(`${base}?krok=vedeni`);
  await page.getByRole("button", { name: /Elektřina z distribuční sítě/ }).click();
  await page.getByRole("button", { name: /FVE na střeše/ }).click();
  await page.getByRole("button", { name: /Kabel do jiné budovy/ }).click();
  await page.getByRole("button", { name: /^Budova 1/ }).first().click();
  await shot(page, "03-vedeni-pc");

  // měření trasy v mapě u prvního vedení
  await page.getByRole("button", { name: "Změřit v mapě" }).first().click();
  const map = page.locator(".leaflet-container").first();
  const box = (await map.boundingBox())!;
  await page.mouse.click(box.x + box.width * 0.62, box.y + box.height * 0.5);
  await page.mouse.click(box.x + box.width * 0.8, box.y + box.height * 0.3);
  await shot(page, "04-vedeni-mereni-pc");
  await page.getByRole("button", { name: "Hotovo" }).click();
  await shot(page, "05-vedeni-zmereno-pc");

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`${base}?krok=okoli`);
  await expect(page.getByText("Nejbližší budovy")).toBeVisible({ timeout: 30_000 });
  await shot(page, "06-okoli-mobil");
  await page.goto(`${base}?krok=vedeni`);
  await expect(page.getByLabel("Zdroj údajů o vedení").first()).toBeVisible();
  await shot(page, "07-vedeni-mobil");
  await page.goto(`${base}?krok=kontrola`);
  await shot(page, "08-kontrola-mobil");
});
