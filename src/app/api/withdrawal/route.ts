/**
 * Funkce pro odstoupení od smlouvy na webu (§ 1830a občanského zákoníku).
 * Zákazník dostane e-mailem potvrzení s kopií podání a časem odeslání, provozovatel skrytou kopii.
 */
import { z } from "zod";
import { audit } from "@/server/audit";
import { clientIp, handler, HttpError, json, readJson } from "@/server/http";
import { mails, sendMail } from "@/server/mail";
import { enforce, LIMITS } from "@/server/ratelimit";
import { zEmail } from "@/server/services/auth";
import { getSettings } from "@/server/services/settings";

/** Text se vkládá do e-mailu na zadanou adresu – odkazy nepovolujeme (zneužití k rozesílání spamu). */
const plain = (min: number, max: number, message: string) =>
  z
    .string()
    .trim()
    .min(min, message)
    .max(max)
    .refine((v) => !/https?:|www\.|[<>\r\n]/i.test(v), "Pole nesmí obsahovat odkaz");

const zWithdrawal = z.object({
  name: plain(2, 120, "Zadejte jméno"),
  order: plain(3, 60, "Zadejte číslo objednávky"),
  email: zEmail,
});

export const POST = handler(async (req: Request) => {
  await enforce(`withdrawal:${clientIp(req)}`, LIMITS.withdrawal);
  const body = await readJson(req, zWithdrawal);
  const { operator } = await getSettings();
  const at = new Date().toLocaleString("cs-CZ", { timeZone: "Europe/Prague" });
  const sent = await sendMail(mails.withdrawalReceived(body.email, operator.email, { name: body.name, order: body.order, at }));
  if (!sent) {
    throw new HttpError(503, "mail_failed", `Odstoupení se nepodařilo odeslat. Pošlete ho prosím e-mailem na ${operator.email}.`);
  }
  await audit("contract.withdrawal_received", { meta: { order: body.order } });
  return json({ ok: true, at });
});
