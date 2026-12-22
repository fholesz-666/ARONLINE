/**
 * Odesílání e-mailů přes SMTP. Bez SMTP ve vývoji vypíše zprávu do konzole.
 * V produkci bez SMTP zprávu neodešle a zaloguje chybu (bez obsahu).
 */
import nodemailer, { type Transporter } from "nodemailer";
import { getConfig } from "./config";
import { errorMeta, log } from "./log";

export interface Mail {
  to: string;
  subject: string;
  text: string;
  attachments?: { filename: string; content: Buffer; contentType?: string }[];
  /** Kopie (např. správci) */
  bcc?: string;
}

/** Odeslané zprávy v testech (APP_ENV=test). */
export const testOutbox: Mail[] = [];

let transporter: Transporter | null = null;

/** Odeslání přes Resend HTTPS API (https://resend.com/docs/api-reference/emails/send-email). */
async function sendViaResend(mail: Mail, apiKey: string, from: string, replyTo?: string): Promise<boolean> {
  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        from,
        to: [mail.to],
        bcc: mail.bcc ? [mail.bcc] : undefined,
        reply_to: replyTo || undefined,
        subject: mail.subject,
        text: mail.text,
        attachments: mail.attachments?.map((a) => ({ filename: a.filename, content: a.content.toString("base64") })),
      }),
      signal: AbortSignal.timeout(15_000),
    });
    if (!res.ok) {
      const body = (await res.text()).slice(0, 300);
      log.error("mail_failed", { subject: mail.subject, provider: "resend", status: res.status, message: body });
      return false;
    }
    log.info("mail_sent", { subject: mail.subject, provider: "resend" });
    return true;
  } catch (e) {
    log.error("mail_failed", { subject: mail.subject, provider: "resend", ...errorMeta(e) });
    return false;
  }
}

export async function sendMail(mail: Mail): Promise<boolean> {
  const c = getConfig();
  // Zástupné adresy hostů (*.invalid) nejsou doručitelné – nic neposíláme.
  if (/\.invalid$/i.test(mail.to.trim())) return false;
  if (c.APP_ENV === "test") {
    testOutbox.push(mail);
    return true;
  }
  if (c.RESEND_API_KEY) return sendViaResend(mail, c.RESEND_API_KEY, c.MAIL_FROM, c.OPERATOR_EMAIL);
  if (!c.SMTP_HOST) {
    if (c.isProduction) {
      log.error("mail_not_configured", { subject: mail.subject });
      return false;
    }
    // Jen vývoj: výpis do konzole, aby šlo projít registraci bez SMTP.
    console.log(`\n--- DEV E-MAIL (neodesláno) ---\nKomu: ${mail.to}\nPředmět: ${mail.subject}\n\n${mail.text}\n--- KONEC ---\n`);
    return true;
  }
  transporter ??= nodemailer.createTransport({
    host: c.SMTP_HOST,
    port: c.SMTP_PORT ?? 587,
    secure: c.SMTP_SECURE,
    auth: c.SMTP_USER ? { user: c.SMTP_USER, pass: c.SMTP_PASSWORD } : undefined,
    // nedostupný SMTP server nesmí blokovat požadavky (výchozí limity nodemaileru jsou až minuty)
    connectionTimeout: 10_000,
    greetingTimeout: 10_000,
    socketTimeout: 20_000,
  });
  try {
    await transporter.sendMail({
      from: c.MAIL_FROM,
      to: mail.to,
      bcc: mail.bcc,
      replyTo: c.OPERATOR_EMAIL,
      subject: mail.subject,
      text: mail.text,
      attachments: mail.attachments,
    });
    log.info("mail_sent", { subject: mail.subject });
    return true;
  } catch (e) {
    log.error("mail_failed", { subject: mail.subject, ...errorMeta(e) });
    return false;
  }
}

const site = () => getConfig().APP_URL.replace(/\/$/, "");
const footer = () =>
  `\n\n—\nARONLINE – analýza rizika ochrany před bleskem\nKontakt: ${getConfig().OPERATOR_EMAIL} · ${site()}/kontakty\nObchodní podmínky: ${site()}/pravni/obchodni-podminky`;

export const mails = {
  verifyEmail: (to: string, link: string): Mail => ({
    to,
    subject: "Potvrzení e-mailové adresy – ARONLINE",
    text: `Dobrý den,\n\npro potvrzení e-mailové adresy otevřete tento odkaz (platí 48 hodin):\n${link}\n\nPokud jste se neregistrovali, zprávu prosím ignorujte.${footer()}`,
  }),
  resetPassword: (to: string, link: string): Mail => ({
    to,
    subject: "Obnovení hesla – ARONLINE",
    text: `Dobrý den,\n\npro nastavení nového hesla otevřete tento odkaz (platí 1 hodinu):\n${link}\n\nPokud jste o obnovení nežádali, zprávu ignorujte – heslo zůstane beze změny.${footer()}`,
  }),
  invitation: (to: string, workspaceName: string, link: string): Mail => ({
    to,
    subject: `Pozvánka do týmu ${workspaceName} – ARONLINE`,
    text: `Dobrý den,\n\nbyli jste pozváni do týmu „${workspaceName}“ v aplikaci ARONLINE.\nPozvánku přijmete zde (platí 7 dní):\n${link}${footer()}`,
  }),
  paymentReceived: (to: string, orderNumber: string, productName: string, amount: string, invoiceNumber?: string, nextStep?: string, withdrawal?: string): Mail => ({
    to,
    subject: `Platba přijata – objednávka ${orderNumber}`,
    text: `Dobrý den,\n\nděkujeme, platba za „${productName}“ (${amount}) byla přijata.${invoiceNumber ? `\nV příloze posíláme doklad č. ${invoiceNumber}.` : ""}\n${nextStep ?? "Přehled objednávek a dokladů najdete v aplikaci v sekci Předplatné a kredity."}${withdrawal ? `\n\n${withdrawal}` : ""}${footer()}`,
  }),
  bankTransferInstructions: (
    to: string,
    p: { orderNumber: string; productName: string; amount: string; account: string; iban: string; vs: string; due: string; link: string },
  ): Mail => ({
    to,
    subject: `Platební údaje – objednávka ${p.orderNumber}`,
    text: `Dobrý den,\n\nděkujeme za objednávku „${p.productName}“. Prosíme o úhradu bankovním převodem:\n\nČástka: ${p.amount}\nČíslo účtu: ${p.account}\nIBAN: ${p.iban}\nVariabilní symbol: ${p.vs}\nSplatnost: ${p.due}\n\nQR kód pro platbu a stav objednávky: ${p.link}\n\nPo připsání platby odemkneme dokumentaci a pošleme doklad.${footer()}`,
  }),
  subscriptionCreated: (to: string, productName: string, terms: { label: string; value: string }[]): Mail => ({
    to,
    subject: `Opakovaná platba založena – ${productName}`,
    text: `Dobrý den,\n\npotvrzujeme, že byla založena opakovaná platba pro předplatné „${productName}“ s těmito parametry:\n\n${terms.map((t) => `${t.label}: ${t.value}`).join("\n")}\n\nS údaji o platební kartě nakládá Comgate a.s. podle standardu PCI DSS. Provozovatel ARONLINE k nim nemá přístup.\nPodmínky opakovaných plateb: ${site()}/pravni/obchodni-podminky#opakovane-platby${footer()}`,
  }),
  vvProtocolCreated: (to: string, objectName: string, link: string): Mail => ({
    to,
    subject: `Protokol o určení vnějších vlivů – ${objectName}`,
    text: `Dobrý den,\n\nprotokol o určení vnějších vlivů pro objekt „${objectName}“ je připravený.\nZde si ho můžete kdykoli znovu stáhnout nebo upravit (odkaz nikomu nepřeposílejte):\n${link}\n\nPotřebujete k objektu i analýzu rizika ochrany před bleskem podle ČSN EN 62305-2? Spočítáte ji na ${site()}.\nProjekci FVE a hromosvodů zajistí https://fvsol.cz.${footer()}`,
  }),
  withdrawalReceived: (to: string, bcc: string, p: { name: string; order: string; at: string }): Mail => ({
    to,
    bcc,
    subject: `Potvrzení o přijetí odstoupení od smlouvy – ${p.order}`,
    text: `Dobrý den,\n\npotvrzujeme, že jsme přijali vaše odstoupení od smlouvy.\n\nObsah podání:\nOznamuji, že odstupuji od smlouvy uzavřené na webu ${site()}.\nJméno: ${p.name}\nObjednávka: ${p.order}\nE-mail pro potvrzení: ${to}\nOdesláno: ${p.at}\n\nPodání posoudíme a ozveme se vám. Je-li odstoupení možné, vrátíme platbu do 14 dnů stejným způsobem, jakým byla zaplacena.\nPokud jste odstoupení neposlali vy, napište nám prosím na ${getConfig().OPERATOR_EMAIL}.${footer()}`,
  }),
  subscriptionRenewalFailed: (to: string, productName: string, amount: string, until: string, final: boolean): Mail => ({
    to,
    subject: `Platbu předplatného se nepodařilo strhnout – ${productName}`,
    text: `Dobrý den,\n\nopakovanou platbu ${amount} za předplatné „${productName}“ se nepodařilo strhnout z uložené karty.${
      final
        ? `\nPo opakovaných pokusech předplatné končí ${until}. Pokud chcete pokračovat, objednejte ho prosím znovu v aplikaci v sekci Předplatné a kredity.`
        : `\nPlatbu zkusíme strhnout znovu během následujících dnů. Zkontrolujte prosím, že je karta platná a má dostatečný limit.`
    }${footer()}`,
  }),
  subscriptionCanceled: (to: string, productName: string, until: string): Mail => ({
    to,
    subject: `Předplatné zrušeno – ${productName}`,
    text: `Dobrý den,\n\npotvrzujeme zrušení opakované platby pro předplatné „${productName}“. Další platby se již nestrhnou.\nPředplatné můžete využívat do ${until}.${footer()}`,
  }),
};
