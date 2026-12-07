# Přehled automatických a ručních údajů

| Údaj | Zdroj v aplikaci | Kvalita | Projektant musí |
|---|---|---|---|
| Souřadnice objektu | ČÚZK GeocodeSOE (adresa, parcela) nebo klik do mapy | přesné (adresní bod / definiční bod parcely) | zkontrolovat výběr budovy |
| Adresa | RÚIAN – nejbližší adresní místo | ověřené | potvrdit |
| Parcela, katastrální území | RÚIAN – vrstva Parcela a Katastrální území | ověřené | potvrdit |
| Obrys budovy | RÚIAN – Stavební objekt (z DKM/UKM) | dobré, jen u budov s digitální KM | vybrat správnou budovu, u chybějícího obrysu zadat rozměry |
| Délka L, šířka W | výpočet z obrysu (obdélník minimální plochy) | dobré (odchylka < 3 % u testované budovy) | potvrdit, u členitých budov upravit |
| Zastavěná plocha | výpočet z obrysu | dobré | – |
| Výška H | odhad DMP 1G − DMR 5G | **orientační** (stáří DMP, stromy, nástavby) | ověřit podle výkresů |
| Nadmořská výška terénu | DMR 5G | dobré | – |
| Okolní budovy a vzdálenosti | RÚIAN – obrysy, vzdálenost obrys–obrys; v průvodci 5 nejbližších (číslované v mapě), ostatní do 3H v rozbalovacím seznamu | dobré | vyloučit nerelevantní objekty |
| Výška okolních budov | odhad z výškopisu (10 nejbližších) | orientační | doplnit u rozhodujících budov |
| Součinitel polohy CD | z okolí do 3H, použije se automaticky, dokud projektant nezvolí ručně | návrh | potvrdit (včetně polohy na kopci) |
| Poloha na kopci (CD = 2) | upozornění z DMR 5G: terén u objektu vs. 8 bodů ve 250 m | orientační | rozhodnout |
| Druh objektu | návrh z RÚIAN (způsob využití) | návrh | potvrdit |
| Hustota výbojů NG / Td | **nedostupné automaticky** | – | zadat se zdrojem |
| Přívodní vedení (typ, uložení, stínění) | **nedostupné automaticky**, jen předvolby | – | zadat z vyjádření správce sítě / projektu přípojky, označit zdroj |
| Délka vedení LL | změření trasy v mapě (klepnutím); u kabelu do sousední budovy vzdálenost obrysů; u FVE na střeše odhad L/2 + W/2 + H | orientační | ověřit |
| Sousední budova na konci vedení (NDJ) | výběr budovy z mapy – rozměry z obrysu, výška z výškopisu | orientační | ověřit rozměry a CDJ |
| Prostředí vedení CE | návrh z hustoty zástavby (podíl zastavěné plochy v okruhu do 120 m: < 5 % venkov, 5–30 % předměstí, ≥ 30 % město, s budovou nad 20 m město s vysokými budovami) | orientační | ověřit podél celé trasy |
| Zóny, osoby, doba přítomnosti | předvolby podle druhu objektu | předvolba | upravit podle provozu |
| Požární riziko rf, opatření rp, panika hz | předvolby podle druhu objektu | předvolba | ověřit podle PBŘ |
| Ztráty LT, LF, LO | typické hodnoty z tabulek normy podle druhu objektu | normové (neověřené) | potvrdit nebo zadat vlastní hodnotu se zdůvodněním |
| Ochranná opatření (LPS, SPD, stínění) | – | – | zadat navržený stav |

Každý automaticky převzatý nebo předvyplněný údaj má v aplikaci štítek původu („převzato“, „předvolba“, „výchozí“, „ručně“), zdroj a datum. V kroku **Kontrola údajů** ho projektant potvrdí. V dokumentu je stav potvrzení uveden v tabulce v kap. 5 (sloupec „Potvrzeno“).

Rozlišení údajů o vedení: **ověřeno** (vyjádření / projekt správce), **orientačně** (mapa, prohlídka), **neověřeno – nutno od správce sítě**, **zadal projektant**.
