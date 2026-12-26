import { expect, test, type Page } from "@playwright/test";
import { execSync } from "node:child_process";

/**
 * Celý průchod: registrace → profil → nová analýza → ruční vyplnění (bez ČÚZK) → výpočet
 * → platba přes simulovanou bránu → stažení PDF a DOCX.
 */
const email = `e2e-${Date.now()}@example.cz`;
const password = "Bezpecne-heslo-123";
const shots = process.env.E2E_SCREENSHOTS;

async function shot(page: Page, name: string) {
  if (shots) await page.screenshot({ path: `${shots}/${name}.png`, fullPage: true });
}

function verifyEmailInDb() {
  // e-mail se v testu ověří přímo v DB (SMTP v testovacím prostředí není)
  const url = (process.env.DATABASE_URL ?? "postgresql://postgres@127.0.0.1:5432/aronline").split("?")[0];
  execSync(`psql "${url}" -c "update users set email_verified_at = now() where email = '${email}'"`);
}

test("kompletní průchod analýzou s platbou a exportem", async ({ page }) => {
  page.on("dialog", (d) => d.accept());

  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Analýza rizika");
  await shot(page, "01-uvod");

  await page.getByRole("link", { name: "Založit účet" }).first().click();
  await page.getByLabel("Jméno a příjmení").fill("Test Projektant");
  await page.getByLabel("E-mail").fill(email);
  await page.getByLabel("Heslo").fill(password);
  await page.getByRole("checkbox").first().check();
  await page.getByRole("button", { name: "Založit účet" }).click();
  await expect(page).toHaveURL(/\/app\/profil/);
  verifyEmailInDb();

  await page.getByLabel("Jméno a příjmení zpracovatele").fill("Ing. Test Projektant");
  await page.getByLabel("Firma").fill("Projekce Test s.r.o.");
  await page.getByLabel("IČO").fill("12345678");
  await page.getByRole("button", { name: "Uložit profil" }).click();
  await expect(page.getByText("Profil je uložený.")).toBeVisible();
  await shot(page, "02-profil");

  await page.getByRole("link", { name: "Analýzy" }).click();
  await page.getByLabel("Název projektu").fill("RD Test – FVE");
  await page.getByRole("button", { name: "Založit analýzu" }).click();
  await expect(page).toHaveURL(/\/app\/projekty\//);

  // 2. Objekt – ruční rozměry
  await page.getByLabel("Délka L").fill("15");
  await page.getByLabel("Šířka W").fill("10");
  await page.getByLabel("Výška H", { exact: false }).first().fill("8");
  await shot(page, "04-objekt");
  await page.getByRole("button", { name: /Pokračovat: Okolí/ }).click();

  // 3. Okolí
  await page.getByLabel("Součinitel polohy objektu CD").selectOption("surrounded_same_or_lower");
  await page.getByRole("button", { name: /Pokračovat: Bouřková činnost/ }).click();

  // 4. Bouřková činnost
  await page.getByRole("radio", { name: /Hustota výbojů NG/ }).check();
  await page.getByRole("textbox", { name: /NG – hustota/ }).fill("2,5");
  await page.getByLabel("Zdroj hodnoty").fill("mapa bouřkové činnosti (test)");
  await page.getByRole("button", { name: /Pokračovat: Přívodní vedení/ }).click();

  // 5. Vedení – bez nich pruh nesmí hlásit „vyhovuje“
  await expect(page.getByTestId("risk-bar")).toContainText("Zatím bez přívodních vedení");
  await page.getByRole("button", { name: /Elektřina z distribuční sítě/ }).click();
  await expect(page.getByLabel("Zdroj údajů o vedení")).toBeVisible();
  // předvolba přípojky nevyplňuje délku ani provedení – zadá je projektant
  await expect(page.getByText(/silové · v zemi · délka nezadána · provedení nezvoleno/)).toBeVisible();
  await page.getByRole("button", { name: "Délka neznámá (1 000 m)" }).click();
  await page.getByRole("radio", { name: /^Síť TN-C \(PEN\)/ }).click();
  await expect(page.getByText(/silové · v zemi · délka neznámá \(1 000 m\) · TN-C \(PEN\)/)).toBeVisible();
  // přepínače místo rozbalovacích seznamů: uložení vedení
  await page.getByRole("radio", { name: /^Vzduchem/ }).click();
  await expect(page.getByRole("radio", { name: /^Vzduchem/ })).toHaveAttribute("aria-checked", "true");
  await page.getByRole("radio", { name: /^V zemi/ }).click();
  await expect(page.getByText(/silové · v zemi/)).toBeVisible();
  await shot(page, "05-vedeni");
  await page.getByRole("button", { name: /Pokračovat: Zóny a ztráty/ }).click();

  // 6. Zóny – předvyplněno podle druhu objektu
  await expect(page.getByText("Vnitřní systémy v zóně")).toBeVisible();
  await shot(page, "06-zony");
  await page.getByRole("button", { name: /Pokračovat: Ochranná opatření/ }).click();

  // 7. Opatření
  await page.getByLabel("Třída LPS / provedení (PB)").selectOption("lps_iii");
  await shot(page, "07-opatreni");
  await page.getByRole("button", { name: /Pokračovat: Identifikace a razítko/ }).click();

  // 8. Identifikace a kontrola
  await page.getByLabel("Název nebo jméno").fill("Jan Investor");
  await page.getByLabel("Adresa stavby").fill("Lesní 12, Jablonec nad Nisou");
  await shot(page, "03-identifikace");
  // průběžný výsledek v pruhu u spodního okraje
  await expect(page.getByTestId("risk-bar")).toContainText("R1 =");
  await page.getByRole("button", { name: /Pokračovat: Kontrola údajů/ }).click();
  await expect(page.getByText("Všechny údaje potřebné pro výpočet jsou vyplněné.")).toBeVisible();
  const confirmAll = page.getByRole("button", { name: /Potvrdit vše/ });
  if (await confirmAll.isVisible()) await confirmAll.click();
  await shot(page, "08-kontrola");
  await page.getByRole("button", { name: "Spočítat riziko" }).click();

  // 9. Výsledek
  await expect(page.getByRole("cell", { name: "R1 – ztráta lidského života" })).toBeVisible({ timeout: 30_000 });
  await shot(page, "09-vysledek");

  // Výběr varianty ochrany – přepočítá se a zapíše do projektu
  const variant = (name: string) => page.getByRole("group", { name: "Varianty ochrany" }).getByRole("button", { name: new RegExp(`^${name}`) });
  await expect(variant("LPS III a SPD")).toHaveAttribute("aria-pressed", "true");
  await variant("Bez LPS a SPD").click();
  await expect(page.getByRole("heading", { name: /: Bez LPS a SPD$/ })).toBeVisible();
  await variant("LPS II a SPD").click();
  await expect(page.getByRole("heading", { name: "Vyhovuje: LPS II a SPD" })).toBeVisible();
  await expect(variant("LPS II a SPD")).toHaveAttribute("aria-pressed", "true");
  await shot(page, "09b-varianta");

  // Platba přes simulovanou bránu – bez potvrzení odpovědnosti zpracovatele nelze
  await expect(page.getByRole("button", { name: /Zaplatit kartou/ })).toBeDisabled();
  await page.getByRole("checkbox", { name: /Potvrzuji, že jsem osobou/ }).check();
  await page.getByRole("button", { name: /Zaplatit kartou/ }).click();
  await expect(page).toHaveURL(/mock-brana/);
  await shot(page, "10-brana");
  await page.getByRole("button", { name: "Zaplatit (simulace)" }).click();
  await expect(page.getByText("Platba přijata")).toBeVisible({ timeout: 30_000 });
  await shot(page, "11-platba-prijata");
  await page.getByRole("link", { name: "Zpět k analýze" }).click();
  await expect(page.getByRole("link", { name: "Stáhnout PDF" })).toBeVisible({ timeout: 30_000 });

  const [pdf] = await Promise.all([page.waitForEvent("download"), page.getByRole("link", { name: "Stáhnout PDF" }).click()]);
  expect(pdf.suggestedFilename()).toMatch(/\.pdf$/);
  const [docx] = await Promise.all([page.waitForEvent("download"), page.getByRole("link", { name: /Stáhnout DOCX/ }).click()]);
  expect(docx.suggestedFilename()).toMatch(/\.docx$/);
  if (shots) {
    await pdf.saveAs(`${shots}/vystup.pdf`);
    await docx.saveAs(`${shots}/vystup.docx`);
  }
  await shot(page, "12-dokumentace");

  // Odemčený projekt – adresu už nelze změnit
  await page.getByRole("button", { name: /Razítko a kontrola/ }).click();
  await expect(page.getByLabel("Adresa stavby")).toBeDisabled();
});

test("nepřihlášený uživatel nemá přístup do aplikace ani k API", async ({ page, request }) => {
  await page.goto("/app");
  await expect(page).toHaveURL(/prihlaseni/);
  const r = await request.get("/api/projects");
  expect(r.status()).toBe(401);
  const post = await request.post("/api/projects", { data: { name: "x", buildingType: "family_house" } });
  expect(post.status()).toBe(403); // chybí hlavička Origin → CSRF ochrana
});

test("host z ceníku, odstoupení od smlouvy a právní stránky", async ({ page }) => {
  await page.goto("/cenik");
  await page.getByRole("link", { name: "Začít analýzu" }).click();
  await expect(page).toHaveURL(/prihlaseni\?host=1/);
  await expect(page.getByRole("heading").first()).toHaveText(/Bez registrace/);
  await page.getByRole("checkbox").first().check();
  await page.getByRole("button", { name: "Pokračovat jako host" }).click();
  await expect(page).toHaveURL(/\/app$/);
  await shot(page, "20-host");
  // host nesmí v sekci Předplatné a kredity narazit na platbu, kterou server odmítne
  await page.goto("/app/predplatne");
  await expect(page.getByRole("link", { name: "Přejít k analýzám" })).toBeVisible();
  await expect(page.getByRole("button", { name: /Zaplatit/ })).toHaveCount(0);

  await page.goto("/odstoupeni-od-smlouvy?objednavka=AR20261222-000001");
  await page.getByLabel("Jméno a příjmení").fill("Jana Nováková");
  await page.getByLabel("E-mail pro potvrzení").fill("jana@example.cz");
  await page.getByRole("button", { name: "Odstoupit od smlouvy" }).click();
  await shot(page, "21-odstoupeni");
  await page.getByRole("button", { name: "Potvrdit odstoupení od smlouvy" }).click();
  await expect(page.getByText("Odstoupení jsme přijali")).toBeVisible();

  for (const path of ["obchodni-podminky", "reklamace", "ochrana-osobnich-udaju"]) {
    await page.goto(`/pravni/${path}`);
    await expect(page.locator("article")).not.toContainText(/právní kontrole|\(doplnit\)|doplnit konkrétního|návrh textu/i);
  }
});

test("adresa na úvodní stránce založí analýzu hosta a načte budovu", async ({ page }) => {
  // služby ČÚZK se v testu nahrazují pevnou odpovědí
  await page.route("**/api/geo/suggest**", (r) => r.fulfill({ json: { suggestions: [{ text: "Lesní 12, 46601 Jablonec nad Nisou", magicKey: "123_1", type: "address" }] } }));
  await page.route("**/api/geo/find**", (r) => r.fulfill({ json: { lon: 15.17, lat: 50.72, label: "Lesní 12" } }));
  await page.route("**/api/geo/site**", (r) =>
    r.fulfill({
      json: {
        location: { lon: 15.17, lat: 50.72 },
        address: "Lesní 12, 46601 Jablonec nad Nisou",
        parcel: { label: "p. č. st. 1", cadastralArea: "Jablonec nad Nisou", areaM2: 200 },
        building: { id: "1", footprint: [[15.17, 50.72], [15.1702, 50.72], [15.1702, 50.7201], [15.17, 50.7201]], area: 150, length: 14.2, width: 10.6, orientationDeg: 0, floors: 2, use: "rodinný dům", suggestedType: "family_house", geometrySource: "DKM", heightEstimate: 8.5, terrainElevation: 500, surfaceElevation: 508.5, source: "RÚIAN" },
        candidates: [],
        neighbours: [],
        terrain: null,
        notes: [],
        retrievedAt: new Date().toISOString(),
      },
    }),
  );
  await page.goto("/");
  await page.getByRole("button", { name: "Načíst budovu" }).click();
  await expect(page.getByText("Zadejte adresu nebo parcelu stavby.")).toBeVisible();
  await page.getByRole("combobox", { name: /Adresa nebo parcela/ }).fill("Lesní 12");
  await page.getByRole("option", { name: /Lesní 12/ }).click();
  await page.getByRole("button", { name: "Načíst budovu" }).click();
  await expect(page.getByText("Potvrďte prosím souhlas s obchodními podmínkami.")).toBeVisible();
  await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: "Načíst budovu" }).click();
  await expect(page).toHaveURL(/\/app\/projekty\/.+krok=objekt/);
  await expect(page.getByLabel("Délka L")).toHaveValue("14,2");
  await expect(page.getByLabel("Výška H", { exact: false }).first()).toHaveValue("8,5");
  expect(page.url()).not.toContain("Lesn");
  await shot(page, "30-adresa-objekt");
});

test("vnější vlivy: úvod a vyplnění prostoru", async ({ page }) => {
  await page.goto("/vnejsi-vlivy");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Protokol o vnějších vlivech");
  await shot(page, "40-vv-uvod");
  await page.getByRole("link", { name: "Vyplnit protokol zdarma" }).click();
  await page.getByLabel(/^Objekt \/ stavba/).fill("Rodinný dům");
  await page.getByLabel(/^Adresa nebo parcela/).fill("Lesní 12");
  await page.getByRole("button", { name: /Pokračovat/ }).click();
  await page.getByLabel(/Předseda komise/).fill("Jan Předseda");
  await page.getByLabel(/1. člen komise/).fill("Eva Členka");
  await page.getByRole("button", { name: /Pokračovat/ }).click();
  await page.getByLabel("Typ prostoru (předvolba hodnot)").selectOption("pv-roof");
  await expect(page.getByText(/^abnormální \(/)).toBeVisible();
  await shot(page, "41-vv-prostory");
});
