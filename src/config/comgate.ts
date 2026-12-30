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
