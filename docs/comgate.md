# Platební brána Comgate

**Stav 30. 12. 2026:** Comgate spustil ostrý provoz platebních tlačítek bank i karet Visa a Mastercard. Opakované platby (předplatné)
zatím aktivované nejsou, `COMGATE_RECURRING_ENABLED=false`. Na Renderu musí být `PAYMENTS_MODE=production` a `APP_URL=https://aronline.cz`.

Platby kartou (a Apple Pay, Google Pay, platební tlačítka bank) zpracovává **Comgate a.s.** přes REST API v2.0
(<https://apidoc.comgate.cz/api/rest/>). GoPay už se nepoužívá, hodnota `GOPAY` v databázi zůstává jen kvůli starým záznamům.

## Jak to v aplikaci funguje

1. Zákazník zvolí produkt. Server vytvoří objednávku s pevnou cenou ze snapshotu ceníku a založí platbu
   `POST /v2.0/payment.json` (Basic auth `merchant:secret`, JSON). Posílá `price` v haléřích, `curr=CZK`, `label` (max. 16 znaků),
   `refId` = číslo objednávky, `method=ALL` (u předplatného `CARD_ALL` + `initRecurring=true`), `email`, `fullName`,
   `category=OTHER`, `delivery=ELECTRONIC_DELIVERY` a návratové adresy `url_paid` / `url_cancelled` / `url_pending`
   = `…/platba/navrat?id=${id}&refId=${refId}`.
2. Zákazník zaplatí na bráně Comgate a vrátí se na `/platba/navrat`.
3. Comgate pošle **push notifikaci** `POST /api/payments/notify` (JSON nebo form-urlencoded). Aplikace ověří `merchant` a `secret`
   našeho propojení a pak **stav vždy zjistí dotazem** `GET /v2.0/payment/transId/{transId}.json`. Kontroluje částku, měnu a `refId`.
   V ostrém režimu odmítne testovací platby.
4. Při stavu `PAID` se v jedné transakci se zámkem řádku platby připíše kredit, aktivuje nebo prodlouží předplatné, případně se
   odemkne projekt a vystaví doklad. Opakované notifikace nic znovu nepřipíší.
5. `PENDING` není chyba. Zákazník vidí „čeká na potvrzení“. Výsledek dorazí notifikací, případně ho dohledá plánovaná úloha.

Neznámá (ale ověřená) notifikace vrací 503, aby ji Comgate zopakoval (např. obnova předplatného těsně před zápisem do databáze).

## Předplatné (opakované platby)

Comgate opakované platby **sám nestrhává**. První platba se zakládá s `initRecurring=true`, každou další strhává aplikace
`POST /v2.0/recurring.json` s `initRecurringId` = transId první platby:

- Úloha `POST /api/cron/payments` běží každé 3 hodiny (GitHub Actions, `.github/workflows/cron.yml`). Strhne platbu
  předplatným, kterým v příštích 3 hodinách končí zaplacené období, tedy v den odpovídající datu první platby.
- Neúspěšné stržení se zkusí nejvýš 3× s rozestupem alespoň 20 hodin. Zákazník dostane e-mail po prvním a po posledním nezdaru.
  Po vyčerpání pokusů předplatné po konci období propadne.
- Zrušení v aplikaci jen zastaví další stržení. Předplatné platí do konce zaplaceného období.
- Opakovaná platba se zakládá nejdéle na 10 let.
- Stejná úloha dohledá stav plateb, které zůstaly `PENDING` déle než 10 minut (pojistka pro nedoručenou notifikaci).

## Vrácení platby

Comgate po vrácení stav platby nemění (zůstává `PAID`), proto se vrací **z administrace aplikace**: Správa → Objednávky →
„Vrátit platbu“. Aplikace zavolá `POST /v2.0/refund.json`, odebere kredity, ukončí předplatné nebo zruší placenou verzi protokolu
a označí platbu jako vrácenou. Doklad potom stornujte v záložce Doklady. Vrácení zadané přímo v Klientském portálu Comgate
se do aplikace **nepromítne**.

## Nastavení v Klientském portálu Comgate (portal.comgate.cz / app.comgate.eu)

Služby → Platební brány → brána → **Propojení obchodu** → detail propojení:

| Pole | Hodnota |
|---|---|
| Povolený způsob založení platby | REST API (nebo HTTP POST protokol – backend) |
| URL zaplacený / zrušený / nevyřízený | `https://aronline.cz/platba/navrat?id=${id}&refId=${refId}` |
| URL pro předání výsledku platby | `https://aronline.cz/api/payments/notify` |
| IP adresy | odchozí IP adresy služby na Renderu (Render → služba → Connect → Outbound) |
| E-mail pro chyby propojení e-shopu | e-mail správce |

V Comgate je potřeba požádat o **aktivaci opakovaných plateb** (předplatné). Bez ní nechte `COMGATE_RECURRING_ENABLED=false`.

## Proměnné prostředí (Render → Environment)

| Proměnná | Hodnota |
|---|---|
| `PAYMENTS_MODE` | `sandbox` = testovací platby (`test=true`), `production` = ostré platby |
| `COMGATE_MERCHANT` | identifikátor e-shopu (Merchant ID) z propojení obchodu |
| `COMGATE_SECRET` | heslo (Secret) propojení obchodu |
| `COMGATE_RECURRING_ENABLED` | `true` po aktivaci opakovaných plateb u Comgate |
| `COMGATE_METHODS` | volitelně, výchozí `ALL` (např. `CARD_ALL+BANK_ALL`) |
| `CRON_SECRET` | náhodný řetězec (min. 24 znaků), stejný jako secret `CRON_SECRET` v GitHubu |
| `APP_URL` | veřejná https adresa (z ní se skládají návratové adresy a URL notifikace) |

GitHub → Settings → Secrets and variables → Actions: `APP_URL` a `CRON_SECRET`.

Klíče patří **jen do proměnných prostředí serveru**, nikdy ne do repozitáře.

## Testování

1. `PAYMENTS_MODE=sandbox` a údaje propojení. Platby se zakládají s `test=true` a nic se nestrhne.
2. V Klientském portálu lze u testovací platby ve stavu Očekávaná zvolit „Změnit stav na Zaplacená“ nebo „Změnit stav na Zrušena“.
3. Vyzkoušejte: jednorázovou analýzu s odemčením projektu, balíček, předplatné, zrušení předplatného, zrušenou platbu,
   vrácení platby z administrace a obnovu předplatného (ručně spustit workflow „Plánované úlohy plateb“).

Ve vývoji bez Comgate lze použít `PAYMENTS_MODE=mock` (simulovaná brána na `/platba/mock-brana`). V produkci konfigurace
režim `mock` nepovolí.

## Požadavky Comgate na web (aktivace brány)

Podle Comgate („Jak získat platební bránu“, „Loga a informace na webu“) musí web zobrazovat:

- obchodní firmu, sídlo, IČO, e-mail a telefon (Správa → Nastavení provozovatele),
- popis a cenu služeb (ceník) a možnost objednávky,
- obchodní podmínky, reklamační řád (vrácení, zrušení), zásady ochrany osobních údajů, platební a dodací podmínky,
- zabezpečení HTTPS,
- stránku **Doprava a platba** (`/doprava-a-platba`): poskytovatel brány s odkazem, popis platby kartou a tlačítkem banky, kontakty Comgate
  (údaje v `src/config/comgate.ts`),
- **loga Visa a Mastercard v patičce** (doporučeno i logo Comgate s odkazem na www.comgate.eu).
  Oficiální loga z balíčku Comgate (loga-komplet 11/2024) jsou v `public/platby/` (`visa.svg` – Visa Brandmark Blue,
  ořezaný jen prázdný okraj, `mastercard.svg` – mc_symbol, `comgate.svg` – cg-hor). Patička je použije automaticky.

Doporučený text o bráně je v obchodních podmínkách i v ceníku (`COMGATE_NOTE` v `src/config/recurrence.ts`).
