/** České popisky údajů podle cesty ve vstupu – kontrola v průvodci i tabulka původu údajů v dokumentu. */
const PATH_LABELS: [RegExp, string][] = [
  [/^calc\.structure\.L$/, "Délka objektu L"],
  [/^calc\.structure\.W$/, "Šířka objektu W"],
  [/^calc\.structure\.H$/, "Výška objektu H"],
  [/^calc\.structure\.prominentHeight$/, "Výška vyčnívající části Hp"],
  [/^calc\.structure\.cd$/, "Součinitel polohy CD"],
  [/^calc\.structure\.lps$/, "Třída LPS"],
  [/^calc\.structure\.totalPersons$/, "Celkový počet osob nt"],
  [/^calc\.lossTypes$/, "Hodnocené druhy ztrát"],
  [/^calc\.options$/, "Doplňující volby ztrát"],
  [/^calc\.lightning$/, "Hustota výbojů NG / Td"],
  [/^calc\.lines\.[^.]+\.peb$/, "SPD na vstupu vedení"],
  [/^calc\.lines\.[^.]+\.length$/, "Délka vedení LL"],
  [/^calc\.lines\.[^.]+\.environment$/, "Prostředí podél vedení CE"],
  [/^calc\.lines\.[^.]+\.adjacent$/, "Sousední budova na konci vedení"],
  [/^calc\.lines\./, "Údaje o vedení"],
  [/^calc\.zones\.[^.]+\.systems$/, "Vnitřní systémy zóny"],
  [/^calc\.zones\[\d+\]\.protection$/, "Ochranná opatření zóny"],
  [/^calc\.zones\[\d+\]$/, "Parametry zóny (předvolba podle druhu objektu)"],
];

export function provenanceLabel(path: string, lineNames: Map<string, string>, zoneNames: string[] = []) {
  const hit = PATH_LABELS.find(([re]) => re.test(path));
  const lineId = path.match(/^calc\.lines\.([^.]+)/)?.[1];
  const base = hit ? hit[1] : path.replace(/^calc\./, "");
  const zoneIndex = path.match(/^calc\.zones\[(\d+)\]/)?.[1];
  const zone = zoneIndex != null ? zoneNames[Number(zoneIndex)] : undefined;
  if (zone) return `${base} – ${zone}`;
  return lineId && lineNames.get(lineId) ? `${base} – ${lineNames.get(lineId)}` : base;
}
