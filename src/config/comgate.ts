/** Poskytovatel platební brány – údaje, které Comgate vyžaduje na stránce „Doprava a platba“ (e-mail z aktivace brány, 12/2026). */
export const COMGATE = {
  name: "Comgate, a.s.",
  address: "Gočárova třída 1754/48b, Hradec Králové",
  email: "podpora@comgate.cz",
  phone: "+420 228 224 267",
  url: "https://www.comgate.eu/cs/platebni-brana",
  cardHelpUrl: "https://help.comgate.eu/v1/docs/cs/platby-kartou",
  bankHelpUrl: "https://help.comgate.eu/docs/bankovni-prevody",
} as const;

export const PAYMENT_PAGE_PATH = "/doprava-a-platba";

export const PCI_NOTE =
  "S údaji o platební kartě nakládá Comgate a.s. podle mezinárodního bezpečnostního standardu PCI DSS (požadavky na zabezpečení při zpracování platebních karet). Provozovatel ARONLINE k údajům o kartě nemá přístup.";

/** Doporučený text o platební bráně (Comgate – „Loga a informace na webu“). */
export const COMGATE_NOTE =
  "Online platby zajišťuje platební brána Comgate. Poskytovatelem služby je Comgate a.s., licencovaná platební instituce pod dohledem České národní banky. Platby jsou zabezpečené a šifrované.";
