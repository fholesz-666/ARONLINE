import type { Metadata } from "next";
import { Operator } from "@/components/legal";

export const metadata: Metadata = { title: "Ochrana osobních údajů" };

export default function PrivacyPage() {
  return (
    <article className="prose-legal mx-auto max-w-3xl px-4 py-12">
      <h1 className="text-3xl">Zásady ochrany osobních údajů</h1>

      <h2>1. Správce</h2>
      <p>
        Správcem osobních údajů je <Operator />.
      </p>

      <h2>2. Jaké údaje zpracováváme a proč</h2>
      <ul>
        <li>
          <strong>Účet</strong> – jméno, e-mail, otisk hesla (heslo v čitelné podobě neukládáme). Účel: poskytování služby (plnění smlouvy).
        </li>
        <li>
          <strong>Host bez registrace</strong> – technický identifikátor relace a e-mail zadaný pro doklad o platbě (předává se platební bráně). Účel: plnění smlouvy.
          Nedokončený účet hosta bez objednávky mažeme do 60 dnů od poslední aktivity.
        </li>
        <li>
          <strong>Protokol o určení vnějších vlivů (VV online)</strong> – e-mail autora, jména a profese členů komise, údaje o objektu a objednateli,
          potvrzení členů komise (čas a IP adresa), případně logo. Účel: vytvoření protokolu a jeho opakované stažení či úprava (plnění smlouvy);
          potvrzení komise uchováváme jako doklad pro případ sporu (oprávněný zájem). Obchodní sdělení posíláme jen se samostatným souhlasem.
        </li>
        <li>
          <strong>Údaje zpracovatele do razítka</strong> – jméno, firma, IČO, adresa, kontakty, logo. Účel: generování dokumentace (plnění smlouvy).
        </li>
        <li>
          <strong>Projektová data</strong> – údaje o stavbě, investorovi a výpočtu. Mohou obsahovat osobní údaje investora (jméno, adresa). Účel: poskytování služby. Uživatel
          odpovídá za oprávněnost jejich zadání.
        </li>
        <li>
          <strong>Objednávky, platby a doklady</strong> – číslo objednávky, produkt, částka, stav platby, variabilní symbol, fakturační údaje odběratele (jméno, firma,
          IČO, DIČ, adresa, e-mail – přebírají se z výchozího profilu zpracovatele) a vystavené doklady. Údaje o kartě zpracovává výhradně platební brána Comgate. Účel: plnění smlouvy,
          účetní a daňové povinnosti.
        </li>
        <li>
          <strong>Bezpečnostní záznamy</strong> – čas přihlášení, technické záznamy o důležitých akcích bez obsahu projektů. Účel: oprávněný zájem na zabezpečení služby.
        </li>
        <li>
          <strong>Potvrzení odpovědnosti zpracovatele</strong> – datum, verze textu a identifikace projektu, u kterého zpracovatel potvrdil prohlášení o odpovědnosti. Účel:
          oprávněný zájem provozovatele na prokázání sjednaných podmínek (po dobu 10 let).
        </li>
        <li>
          <strong>Odstoupení od smlouvy a reklamace</strong> – jméno, e-mail, číslo objednávky a obsah podání. Účel: vyřízení podání (splnění právní povinnosti).
        </li>
        <li>
          <strong>Souhlas s opakovanou platbou</strong> – zobrazené parametry opakované platby, datum a čas souhlasu a IP adresa. Účel: prokázání souhlasu se
          založením opakované platby (oprávněný zájem, požadavek platební brány); uchovává se po dobu předplatného a 12 měsíců po jeho skončení.
        </li>
      </ul>

      <h2>3. Příjemci a zpracovatelé</h2>
      <ul>
        <li>Render Services, Inc. (USA) – hosting aplikace, server ve Frankfurtu nad Mohanem,</li>
        <li>Supabase, Inc. (USA) – databáze, server ve Frankfurtu nad Mohanem,</li>
        <li>Comgate a.s. (Gočárova třída 1754/48b, Hradec Králové, IČO 27924505) – zpracování plateb kartou a platebních tlačítek,</li>
        <li>Resend (Plus Five Five, Inc., USA) – odesílání e-mailů z aplikace (adresa příjemce a obsah zprávy včetně dokladu),</li>
        <li>
          Český úřad zeměměřický a katastrální – aplikace mu předává souřadnice a hledaný text adresy. Mapové podklady načítá váš prohlížeč přímo ze serverů ČÚZK, případně
          OpenStreetMap Foundation (pokud si tuto mapu zapnete), které tím získají vaši IP adresu.
        </li>
      </ul>
      <p>
        Data ukládáme na serverech v EU. Někteří zpracovatelé sídlí v USA; dojde-li při poskytování jejich služeb k předání údajů mimo EU, opírá se o standardní smluvní doložky
        nebo rozhodnutí Evropské komise o odpovídající ochraně. Údaje neprodáváme a nepředáváme pro reklamu.
      </p>

      <h2>4. Doba uložení</h2>
      <ul>
        <li>údaje účtu a projekty – po dobu existence účtu, poté smazání do 30 dnů (zálohy do 35 dnů),</li>
        <li>účetní doklady a objednávky – po dobu stanovenou právními předpisy (zpravidla 10 let),</li>
        <li>souhlas s opakovanou platbou – po dobu předplatného a 12 měsíců po jeho skončení,</li>
        <li>bezpečnostní záznamy – 12 měsíců,</li>
        <li>účty hostů bez objednávky – 60 dnů od poslední aktivity,</li>
        <li>protokoly VV online – po dobu potřebnou pro opakované stažení a úpravy; na žádost je smažeme (zaplacené protokoly s objednávkou po dobu evidence dokladů).</li>
      </ul>

      <h2>5. Vaše práva</h2>
      <p>
        Máte právo na přístup, opravu, výmaz, omezení zpracování, přenositelnost údajů a vznést námitku. Stížnost můžete podat u Úřadu pro ochranu osobních údajů (uoou.gov.cz).
        Žádosti zasílejte na kontaktní e-mail správce. Udělený souhlas s obchodními sděleními můžete kdykoli odvolat.
      </p>

      <h2>6. Cookies</h2>
      <p>
        Služba používá pouze nezbytnou cookie pro přihlášení (relace – i u hosta) a místní úložiště prohlížeče pro přístup k rozpracovanému protokolu VV online. Analytické ani reklamní cookies nepoužívá. Odkazy na fvsol.cz obsahují označení zdroje
        (UTM parametr) bez osobních údajů.
      </p>

      <h2>7. Zabezpečení</h2>
      <p>
        Data jsou přenášena šifrovaně (HTTPS), hesla jsou uložena jako otisk (Argon2), přístup k projektům je oddělen po pracovních prostorech a ověřován na serveru.
      </p>
    </article>
  );
}
