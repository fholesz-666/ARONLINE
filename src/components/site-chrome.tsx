import { existsSync } from "node:fs";
import path from "node:path";
import Link from "next/link";
import { getCurrent } from "@/server/auth/session";
import { getSettings } from "@/server/services/settings";
import { Brand } from "./brand";

export async function SiteHeader() {
  let loggedIn = false;
  try {
    loggedIn = (await getCurrent()) != null;
  } catch {
    loggedIn = false;
  }
  const { texts } = await getSettings();
  return (
    <header className="bg-ink text-white">
      {texts.announcement && (
        <div className="border-b border-signal bg-signal-soft">
          <p className="mx-auto max-w-6xl px-4 py-2 text-sm text-ink">{texts.announcement}</p>
        </div>
      )}
      {texts.topBar && (
      <div className="border-b border-white/15">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-x-4 gap-y-1 px-4 py-1.5 text-xs">
          <span>{texts.topBar}</span>
          <a className="font-semibold text-white underline underline-offset-2" href="https://fvsol.cz/?utm_source=aronline&utm_medium=web&utm_campaign=lista" rel="noopener">
            Poptat na fvsol.cz →
          </a>
        </div>
      </div>
      )}
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-2 px-4 py-3 sm:gap-4">
        <Brand />
        <nav className="flex items-center gap-1 text-sm sm:text-[0.9375rem]" aria-label="Hlavní navigace">
          <Link href="/cenik" className="btn nav-link hidden sm:inline-flex">
            Ceník
          </Link>
          <Link href="/metodika" className="btn nav-link hidden sm:inline-flex">
            Metodika
          </Link>
          <Link href="/vnejsi-vlivy" className="btn nav-link hidden lg:inline-flex">
            Vnější vlivy
          </Link>
          <a href="https://fvsol.cz/?utm_source=aronline&utm_medium=web&utm_campaign=menu" rel="noopener" className="btn nav-link hidden md:inline-flex">
            Projekce FVE a LPS
          </a>
          {loggedIn ? (
            <Link href="/app" className="btn btn-primary">
              Moje analýzy
            </Link>
          ) : (
            <>
              <Link href="/prihlaseni" className="btn nav-link gap-0 px-1.5 text-sm sm:px-4 sm:text-[0.9375rem]">
                Přihlásit<span className="hidden sm:inline">&nbsp;se</span>
              </Link>
              <Link href="/registrace" className="btn btn-primary px-2.5 text-sm sm:px-4 sm:text-[0.9375rem]">
                Založit účet
              </Link>
            </>
          )}
        </nav>
      </div>
    </header>
  );
}

export async function SiteFooter() {
  const { operator, texts } = await getSettings();
  return (
    <footer className="mt-16 border-t-4 border-signal bg-sheet">
      <div className="mx-auto grid max-w-6xl gap-8 px-4 py-10 text-sm text-ink-soft md:grid-cols-4">
        <div>
          <p className="type-wide font-semibold text-ink">ARONLINE</p>
          <p className="mt-1 max-w-xs">{texts.footerAbout}</p>
          <p className="mt-3">
            Provozovatel: {operator.name}
            {operator.ico && <>, IČO {operator.ico}</>}
            {operator.address && (
              <>
                <br />
                {operator.address}
              </>
            )}
            <br />
            <a className="link" href={`mailto:${operator.email}`}>
              {operator.email}
            </a>
            {operator.phone && (
              <>
                <br />
                <a className="link" href={`tel:${operator.phone.replace(/\s+/g, "")}`}>
                  {operator.phone}
                </a>
              </>
            )}
          </p>
        </div>
        <nav className="flex flex-col gap-1.5" aria-label="Informace">
          <Link className="link" href="/cenik">
            Ceník a podmínky tarifů
          </Link>
          <Link className="link" href="/doprava-a-platba">
            Doprava a platba
          </Link>
          <Link className="link" href="/metodika">
            Metodika a stav ověření výpočtu
          </Link>
          <Link className="link" href="/kontakty">
            Kontakty
          </Link>
          <Link className="link" href="/pravni/obchodni-podminky">
            Obchodní podmínky
          </Link>
          <Link className="link" href="/pravni/ochrana-osobnich-udaju">
            Ochrana osobních údajů
          </Link>
          <Link className="link" href="/pravni/reklamace">
            Reklamace a řešení chyb
          </Link>
          <Link className="link" href="/odstoupeni-od-smlouvy">
            Odstoupit od smlouvy
          </Link>
        </nav>
        <nav className="flex flex-col gap-1.5" aria-label="Průvodce">
          <Link className="link" href="/analyza-rizika-lps">
            Co je analýza rizika LPS
          </Link>
          <Link className="link" href="/analyza-rizika-fve">
            Analýza rizika u fotovoltaiky
          </Link>
          <Link className="link" href="/vnejsi-vlivy">
            Protokol o určení vnějších vlivů zdarma
          </Link>
          <Link className="link" href="/casto-kladene-otazky">
            Časté otázky
          </Link>
          <Link className="link" href="/o-aplikaci">
            O aplikaci
          </Link>
        </nav>
        <div>
          <p className="font-semibold text-ink">Související služby</p>
          <p className="mt-1">
            Kompletní projektovou dokumentaci fotovoltaické elektrárny (FVE) nebo ochrany před bleskem (LPS) zpracuje{" "}
            <a className="link" href="https://fvsol.cz" rel="noopener">
              fvsol.cz
            </a>
            .
          </p>
          <PaymentMethods />
          <p className="mt-4 text-xs text-muted">Mapové podklady a geodata © ČÚZK (CC BY 4.0).</p>
        </div>
      </div>
    </footer>
  );
}

/**
 * Přijímané platební metody v patičce – Comgate vyžaduje loga karetních asociací Visa a Mastercard
 * a doporučuje logo Comgate s odkazem na www.comgate.eu („Loga a informace na webu“).
 * Oficiální loga z balíčku Comgate patří do public/platby/ (visa.svg, mastercard.svg, comgate.svg) – viz docs/comgate.md.
 */
const LOGOS = ["visa", "mastercard", "comgate"] as const;
let logoCache: Record<(typeof LOGOS)[number], string | null> | null = null;
/** Najde oficiální logo v public/platby (svg nebo png); dokud tam není, zobrazí se textový štítek. */
function logos() {
  if (logoCache) return logoCache;
  const dir = path.join(process.cwd(), "public", "platby");
  const find = (n: string) => ["svg", "png"].map((e) => `${n}.${e}`).find((f) => existsSync(path.join(dir, f)));
  logoCache = Object.fromEntries(LOGOS.map((n) => [n, find(n) ? `/platby/${find(n)}` : null])) as Record<(typeof LOGOS)[number], string | null>;
  return logoCache;
}

export function PaymentMethods() {
  const badge = "inline-flex h-7 items-center rounded-sm border border-line bg-white px-1.5 text-[0.6875rem] font-semibold tracking-wide text-ink";
  const l = logos();
  const logo = (src: string | null, alt: string, h = "h-4") =>
    // eslint-disable-next-line @next/next/no-img-element
    src ? <img src={src} alt={alt} className={`${h} w-auto`} /> : alt;
  return (
    <div className="mt-4">
      <p className="text-xs text-muted">Online platby zajišťuje platební brána Comgate</p>
      <div className="mt-1 flex flex-wrap items-center gap-1" aria-label="Přijímané platební metody">
        <span className={badge}>{logo(l.visa, "VISA", "h-3.5")}</span>
        <span className={badge}>{logo(l.mastercard, "Mastercard", "h-6")}</span>
        <a href="https://www.comgate.eu" target="_blank" rel="noopener" className={`${badge} no-underline`} title="Platební brána Comgate">
          {logo(l.comgate, "Comgate", "h-4")}
        </a>
        <span className={badge}>platební tlačítka bank</span>
        <span className={badge}>převod / QR platba</span>
      </div>
    </div>
  );
}
