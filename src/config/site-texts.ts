/**
 * Texty webu, které může správce upravit ve správě (/app/admin/texty).
 * Prázdná hodnota v nastavení = použije se výchozí text odtud.
 */
export interface SiteTextDef {
  label: string;
  where: string;
  default: string;
  multiline?: boolean;
}

export const SITE_TEXTS = {
  announcement: {
    label: "Oznámení nahoře na webu",
    where: "Pruh nad hlavičkou všech veřejných stránek (prázdné = nezobrazí se)",
    default: "",
  },
  appNotice: {
    label: "Oznámení v aplikaci",
    where: "Pruh v aplikaci pro přihlášené uživatele (prázdné = nezobrazí se)",
    default: "",
  },
  topBar: {
    label: "Horní lišta (reklama fvsol.cz)",
    where: "Lišta nad hlavičkou webu (prázdné = nezobrazí se)",
    default: "",
  },
  homeTitle: {
    label: "Úvodní stránka – nadpis",
    where: "Hlavní nadpis (H1) úvodní stránky",
    default: "Analýza rizika LPS přímo z\u00a0mapy",
  },
  homeLead: {
    label: "Úvodní stránka – perex",
    where: "Odstavec pod hlavním nadpisem",
    default:
      "Rozměry budovy, okolí a bouřkové dny načteme. Vy doplníte přípojky, provoz a ochranu. Výpočet podle ČSN EN 62305-2 ed. 2.",
    multiline: true,
  },
  homeNote: {
    label: "Úvodní stránka – poznámka pod adresou",
    where: "Drobný text pod polem pro adresu v úvodu",
    default: "Výsledek zdarma a bez registrace. Platíte až za stažení PDF a DOCX.",
  },
  pricingIntro: {
    label: "Ceník – úvodní text",
    where: "Úvod sekce Ceník na úvodní stránce a na stránce Ceník",
    default: "Analýzu založíte, vyplníte a spočítáte zdarma. Platíte za odemčení dokumentace konkrétního objektu.",
    multiline: true,
  },
  footerAbout: {
    label: "Patička – popis",
    where: "Krátký popis pod logem v patičce",
    default: "Analýza rizika ochrany před bleskem pro projektanty elektro a LPS.",
  },
  contactIntro: {
    label: "Kontakty – úvodní text",
    where: "Stránka Kontakty",
    default:
      "Máte dotaz k aplikaci, platbě nebo dokladu? Napište nám. Odpovídáme zpravidla do dvou pracovních dnů.",
    multiline: true,
  },
  contactHours: {
    label: "Kontakty – dostupnost",
    where: "Stránka Kontakty, pod e-mailem a telefonem",
    default: "Po–Pá 8:00–16:00",
  },
  bankTransferNote: {
    label: "Platba převodem – pokyny",
    where: "Stránka s platebními údaji po objednávce převodem",
    default:
      "Po připsání platby na účet odemkneme dokumentaci a pošleme doklad e-mailem. Uveďte prosím správný variabilní symbol.",
    multiline: true,
  },
} satisfies Record<string, SiteTextDef>;

export type SiteTextKey = keyof typeof SITE_TEXTS;
export type SiteTexts = Record<SiteTextKey, string>;

export function defaultTexts(): SiteTexts {
  return Object.fromEntries(Object.entries(SITE_TEXTS).map(([k, v]) => [k, v.default])) as SiteTexts;
}
