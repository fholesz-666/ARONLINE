/**
 * Ukázková dokumentace ke stažení na úvodní stránce (public/ukazka) – radnice Jablonec nad Nisou, ilustrační zadání.
 * Spuštění po změně výpočtu nebo vzhledu dokumentu: npx tsx scripts/web-sample.ts
 */
import { writeFileSync } from "node:fs";
import { SAMPLE_INPUT } from "../src/config/sample";
import { calculate } from "../src/core/risk";
import { METHODOLOGIES } from "../src/core/risk/registry";
import { zIdentification, zProcessorData } from "../src/domain/project";
import { renderDocx } from "../src/server/documents/docx";
import { buildReport } from "../src/server/documents/model";
import { renderPdf } from "../src/server/documents/pdf";

async function main() {
  const res = calculate("CSN_EN_62305_2_ED2", SAMPLE_INPUT);
  if (!res.ok || !("result" in res)) throw new Error(JSON.stringify(res));
  const at = new Date();
  const auto = (source: string, quality: "measured" | "estimated") => ({ origin: "auto" as const, source, retrievedAt: at.toISOString(), quality, confirmed: true });
  const model = buildReport({
    id: "ukazka-0000-0000",
    createdAt: at,
    coreVersion: res.coreVersion,
    inputHash: res.inputHash ?? "",
    input: res.input,
    result: res.result,
    context: {
      identification: zIdentification.parse({
        projectName: "UKÁZKA – radnice (ilustrační zadání)",
        jobNumber: "UKÁZKA",
        docStage: "DPS",
        date: at.toISOString().slice(0, 10),
        investor: { name: "Ukázkový investor" },
        building: { name: "UKÁZKA – radnice Jablonec nad Nisou", address: "Mírové náměstí 3100/19, 466 01 Jablonec nad Nisou" },
        notes: "Ukázka vzhledu dokumentu. Přípojky, požární riziko, počet osob a doba pobytu jsou zvolené pro ukázku, dokument neposuzuje skutečný stav budovy.",
      }),
      processor: zProcessorData.parse({ fullName: "Vaše jméno", company: "Vaše firma", ico: "00000000", email: "vas@email.cz" }),
      buildingType: { key: "office", label: "Administrativní budova" },
      site: {
        location: { lon: 15.171279, lat: 50.724522 },
        address: { text: "Mírové náměstí 3100/19, 466 01 Jablonec nad Nisou" },
        parcel: null,
        building: { area: 2379.9, length: 55.5, width: 46.3, heightEstimate: 25, terrainElevation: 515, source: "RÚIAN (ČÚZK)" },
        // vzdálenosti okolních budov z RÚIAN do 3H = 75 m (výšky nezjištěny)
        neighbours: [13.2, 14.2, 17.3, 17.8, 17.9, 18.9, 21.7, 21.9, 22.3, 27.8, 30.6, 31.0, 32.5, 33.0, 34.0, 34.9, 37.2, 38.5, 38.5, 38.6, 38.8, 39.0, 39.1, 39.3, 39.7, 39.8, 47.1, 47.1, 47.2, 50.2, 51.1, 51.8, 53.2, 53.3, 53.6, 53.8, 54.4, 55.8, 55.9, 56.0, 56.3, 56.9, 58.6, 62.1, 62.4, 63.5, 65.1, 66.3, 67.0, 68.4, 74.2, 74.5].map((distance) => ({ distance, height: null, include: true })),
        dataNotes: ["Výšky jsou orientační odhad z digitálního modelu povrchu."],
      },
      provenance: {
        "calc.structure.L": auto("RÚIAN (ČÚZK) – obrys budovy", "measured"),
        "calc.structure.W": auto("RÚIAN (ČÚZK) – obrys budovy", "measured"),
        "calc.structure.H": auto("Odhad z výškopisu ČÚZK (DMP 1G − DMR 5G)", "estimated"),
        "calc.lightning": auto("Izokeraunická mapa ČR (ČHMÚ)", "estimated"),
      },
      methodology: METHODOLOGIES.CSN_EN_62305_2_ED2,
    },
  });
  writeFileSync("public/ukazka/analyza-rizika-ukazka.pdf", await renderPdf(model));
  writeFileSync("public/ukazka/analyza-rizika-ukazka.docx", await renderDocx(model));
}
main().catch((e) => {
  console.error(e);
  process.exit(1);
});
