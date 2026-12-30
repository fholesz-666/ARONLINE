# Správa služby, doklady a platby převodem

## Přístup správce
- Správcem je každý účet s rolí ADMIN **a ověřeným e-mailem**.
- `fholesz@gmail.com` (a e-maily v proměnné `ADMIN_EMAILS`) dostane roli správce automaticky po ověření e-mailu nebo při přihlášení.
- Heslo se nikde v kódu ani v repozitáři neukládá – správce se zaregistruje běžně na `/registrace` a potvrdí e-mail.
- Další správce lze jmenovat ve Správě → Uživatelé a kredity.
- Správce odemyká dokumentaci analýz bez platby a bez odečtu kreditů (záznam `project_unlocks.source = ADMIN`).

## Sekce správy (`/app/admin`)
| Sekce | Co umí |
|---|---|
| Přehled | počty uživatelů, analýz, měsíčních přístupů, tržby měsíce, čekající převody, chybějící údaje |
| Uživatelé a kredity | hledání, blokace/odblokování, ruční ověření e-mailu, role správce, připsání/odebrání kreditů |
| Objednávky a doklady | filtr objednávek, potvrzení platby převodem, zrušení, kniha dokladů, storno, export CSV |
| Texty webu | oznámení, úvodní nadpis a perex, texty ceníku, patičky, kontaktů a pokynů k převodu |
| Provozovatel a platby | jméno, IČO, sídlo, e-mail, telefon, DPH, bankovní účet, splatnost, poznámka na dokladu |
| Ceník | ceny a parametry produktů |

Nastavení se ukládá do tabulky `site_settings` a má přednost před výchozími hodnotami v `src/config/operator.ts` a `src/config/site-texts.ts`.

## Doklady
- Vystavují se automaticky ke každé přijaté platbě (platební brána i převod), číslo `RRRRNNNN`, řada bez mezer.
- PDF: `/api/invoices/{id}` (člen pracovního prostoru nebo správce); příloha e-mailu „Platba přijata“.
- Neplátce DPH: na dokladu „Dodavatel není plátcem DPH.“ Plátce: přepnout ve správě (doplnit DIČ).

## Analýzy uživatelů, dárky a e-maily
- **Správa → Analýzy uživatelů**: seznam všech analýz se stavem (rozpracovaná, spočítaná, objednaná, zdarma, odemčená, stažená). Detail je jen ke čtení: průběh, chybějící údaje, obsah dokumentu a PDF. Každé otevření se zapisuje do auditu.
- **Odemknout zdarma** (v detailu): zákazník odemkne analýzu v posledním kroku bez placení a bez kreditu, po potvrzení odpovědnosti. Teprve pak se zamkne adresa (`projects.gifted_at`).
- **Kredity** (Uživatelé → Spravovat): při připsání lze rovnou poslat e-mail. Text je předvyplněný a dá se upravit.
- **Napsat e-mail** (Uživatelé → Spravovat): jednotlivá zpráva z info@aronline.cz. Reklamu jen se souhlasem nebo zákazníkům.

## Platba převodem
1. Zákazník zvolí „Převodem na účet“ (analýza, balíček i měsíční přístup).
2. Dostane e-mail a stránku `/app/objednavky/{id}` s číslem účtu, IBAN, VS a QR Platbou.
3. Po připsání na účet správce ve Správě → Objednávky klikne „Platba přijata“ → kredit, odemčení, doklad, e-mail.

## Měsíční přístup (Profesionální a Firemní měsíc)
- Jednorázová platba na jeden měsíc, sám se neobnovuje. Lze zaplatit přes Comgate i převodem na účet.
- Další měsíc stejného tarifu navazuje na konec současného. Jiný tarif lze koupit až po jeho skončení.
- 5 dní před koncem přijde zákazníkovi e-mail s odkazem na prodloužení (jednou za období; kdo už prodloužil, ho nedostane).
- Odemčené analýzy zůstávají i po konci. Pravidla jsou v čl. 3.1 obchodních podmínek (`/pravni/obchodni-podminky#mesicni-pristup`).
