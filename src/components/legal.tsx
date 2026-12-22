import { OPERATOR } from "@/config/operator";
import { getSettings } from "@/server/services/settings";

/** Identifikace provozovatele z nastavení správy (server component). */
export async function Operator() {
  const { operator } = await getSettings();
  const { name, ico, address, email, phone } = operator;
  return (
    <>
      {name}
      {ico ? `, IČO ${ico}` : ", IČO [doplnit]"}
      {address ? `, s místem podnikání ${address}` : ", sídlo [doplnit ve správě]"} (FVSOL –{" "}
      <a className="link" href={OPERATOR.web} rel="noopener">
        fvsol.cz
      </a>
      ), e-mail{" "}
      <a className="link" href={`mailto:${email}`}>
        {email}
      </a>
      {phone ? `, tel. ${phone}` : ""}
    </>
  );
}
