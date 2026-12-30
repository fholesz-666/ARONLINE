"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { currentVariant, PROTECTION_VARIANTS, type ProtectionVariant } from "@/core/risk/methodologies/csn-en-62305-2-ed2/protection-variants";
import { fmtRisk } from "@/core/util/format";
import { api, ApiError } from "@/lib/api";
import type { ResultView } from "@/server/services/preview";
import { startPayment } from "../../billing";
import { LIABILITY_CONFIRMATION, RESULT_DISCLAIMER } from "@/config/liability";
import { FvsolPromo } from "../../fvsol";
import { Checkbox, Notice, Spinner, TextInput } from "../../ui";
import { riskBarWidth, riskColor, RT_POSITION } from "../../home-sections";
import { timesText } from "../risk-bar";
import { calcOf, manual, setProvenance } from "../use-project";
import { STEPS, stepForPath, type StepProps } from "../wizard";

const LOSS: Record<string, string> = {
  L1: "R1 – ztráta lidského života",
  L2: "R2 – ztráta veřejné služby",
  L3: "R3 – ztráta kulturního dědictví",
  L4: "R4 – ztráta ekonomické hodnoty",
};
const COMP: Record<string, string> = {
  RA: "úraz – úder do objektu",
  RB: "hmotná škoda – úder do objektu",
  RC: "porucha systémů – úder do objektu",
  RM: "porucha systémů – úder v blízkosti objektu",
  RU: "úraz – úder do vedení",
  RV: "hmotná škoda – úder do vedení",
  RW: "porucha systémů – úder do vedení",
  RZ: "porucha systémů – úder v blízkosti vedení",
};

interface Billing {
  isGuest?: boolean;
  isAdmin?: boolean;
  bank?: { available: boolean; reason?: string };
  balance: number;
  subscription: { unlocksUsed: number; unlocksPerPeriod: number | null; productName: string } | null;
  payments: { available: boolean; reason?: string };
  products: { code: string; priceHaler: number }[];
}

type RiskRow = { loss: string; total: number; tolerable: number; tolerableSource?: string; exceeds: boolean; dominant: { component: string; share: number }[] };

export function StepResults({ data, update, project, issues, go, saveNow, onUnlocked }: StepProps & { saveNow: () => Promise<void>; onUnlocked: () => void }) {
  const [view, setView] = useState<ResultView | null>(null);
  const [runInfo, setRunInfo] = useState<{ id: string; createdAt: string } | null>(null);
  const [calcIssues, setCalcIssues] = useState<{ path: string; message: string }[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [billing, setBilling] = useState<Billing | null>(null);
  const [unlocked, setUnlocked] = useState(project.unlocked);
  const [liability, setLiability] = useState(false);
  const [guestEmail, setGuestEmail] = useState("");

  const run = useCallback(async () => {
    setBusy("Počítám…");
    setError(null);
    setCalcIssues([]);
    try {
      await saveNow();
      const r = await api<{ ok: boolean; runId: string; createdAt: string; view: ResultView }>(`/api/projects/${project.id}/calculate`, { body: {} });
      setView(r.view);
      setRunInfo({ id: r.runId, createdAt: r.createdAt });
    } catch (e) {
      if (e instanceof ApiError && e.status === 422) {
        setCalcIssues(Array.isArray(e.details) ? (e.details as { path: string; message: string }[]) : []);
        setError("Výpočet nelze provést – doplňte chybějící údaje.");
      } else setError(e instanceof ApiError ? e.message : "Výpočet se nezdařil.");
    } finally {
      setBusy(null);
    }
  }, [project.id, saveNow]);

  // volba varianty: zapíše třídu LPS a SPD do projektu, uloží a přepočítá
  const repick = useRef(false);
  const pick = (v: ProtectionVariant) => {
    if (busy) return;
    repick.current = true;
    update((d) => {
      const c = calcOf(d);
      (c.structure ??= {}).lps = v.lps;
      setProvenance(d, "calc.structure.lps", manual());
      for (const l of c.lines ?? []) {
        l.peb = v.peb;
        setProvenance(d, `calc.lines.${l.id}.peb`, manual());
      }
    });
  };
  useEffect(() => {
    if (!repick.current) return;
    repick.current = false;
    void run();
  }, [data, run]);

  const [lossTab, setLossTab] = useState<string | null>(null);

  useEffect(() => {
    if (issues.length === 0) run();
    api<Billing>("/api/billing").then(setBilling).catch(() => undefined);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (issues.length > 0) {
    return (
      <div className="mx-auto max-w-7xl px-4 pb-10">
      <Notice tone="error" title="Výpočet zatím nelze provést">
        Chybí nebo jsou chybné údaje ({issues.length}).{" "}
        <button className="link" onClick={() => go("kontrola")}>
          Přejít na kontrolu údajů
        </button>
        {issues[0] && (
          <>
            {" "}
            – první: {STEPS.find((s) => s.slug === stepForPath(issues[0].path))?.title}: {issues[0].message}
          </>
        )}
      </Notice>
      </div>
    );
  }

  const d = view?.designed as { risks: Record<string, RiskRow>; messages: { severity: string; message: string }[] } | undefined;
  const u = view?.unprotected as { risks: Record<string, RiskRow> } | undefined;
  const losses = d ? Object.keys(d.risks) : [];
  const failing = losses.filter((l) => d!.risks[l].exceeds);
  const canUnlockFree = billing && (project.gifted || billing.isAdmin || billing.balance > 0 || (billing.subscription && (billing.subscription.unlocksPerPeriod == null || billing.subscription.unlocksUsed < billing.subscription.unlocksPerPeriod)));
  const single = billing?.products.find((p) => p.code === "SINGLE");

  const loss = lossTab && losses.includes(lossTab) ? lossTab : (failing[0] ?? losses[0]);
  const main = d && loss ? d.risks[loss] : null;
  const variants = view?.variants ?? [];
  const selectedId = currentVariant(calcOf(data) as Parameters<typeof currentVariant>[0]);
  const selectedName = variants.find((v) => v.id === selectedId)?.name ?? "vaše nastavení";
  const identification = data.identification;

  return (
    <div>
      {(busy || error || calcIssues.length > 0) && !view && (
        <div className="mx-auto max-w-7xl space-y-3 px-4 py-6">
          {busy && <Spinner label={busy} />}
          {error && <Notice tone="error">{error}</Notice>}
          {calcIssues.length > 0 && (
            <ul className="list-disc pl-5 text-sm">
              {calcIssues.map((i) => (
                <li key={i.path + i.message}>
                  {STEPS.find((s) => s.slug === stepForPath(i.path))?.title}: {i.message}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {view && d && u && main && (
        <>
          <div className={`text-white ${failing.length ? "bg-bad" : "bg-ok"}`} aria-live="polite" aria-busy={busy != null}>
            <div className="mx-auto flex max-w-7xl flex-wrap items-end justify-between gap-x-10 gap-y-4 px-4 py-7">
              <div className="min-w-0">
                <h2 className="type-wide text-[1.9rem] font-extrabold sm:text-[2.6rem]">
                  {failing.length ? "Nevyhovuje" : "Vyhovuje"}: {selectedName}
                </h2>
                <p className="mt-1.5 text-lg">
                  {main.exceeds
                    ? `${LOSS[loss]}: ${timesText(main.total / main.tolerable)} přípustná hodnota.`
                    : `${LOSS[loss]}: ${Math.max(1, Math.round((main.total / main.tolerable) * 100))} % přípustné hodnoty.`}
                </p>
              </div>
              <dl className="flex gap-9">
                <div>
                  <dt>R{loss.slice(1)}</dt>
                  <dd className="text-2xl font-bold whitespace-nowrap sm:text-3xl">{fmtRisk(main.total)}</dd>
                </div>
                <div>
                  <dt>Přípustné RT</dt>
                  <dd className="text-2xl font-bold whitespace-nowrap sm:text-3xl">{fmtRisk(main.tolerable)}</dd>
                </div>
              </dl>
            </div>
          </div>

          <div className="mx-auto grid max-w-7xl items-start gap-8 px-4 py-8 lg:grid-cols-[minmax(0,1fr)_22rem]">
            <div className="min-w-0 space-y-9">
              {error && <Notice tone="error">{error}</Notice>}
              {!view.verification.fullyVerified && (
                <Notice tone="warning" title="Neověřený výpočet">
                  Výpočetní jádro zatím neprošlo nezávislým odborným ověřením (ověřeno {view.verification.verified} z {view.verification.total} položek). Výsledek ani dokument
                  nelze považovat za normově ověřené.{" "}
                  <Link href="/metodika" className="link">
                    Stav ověření
                  </Link>
                </Notice>
              )}

              {(calcOf(data).lines ?? []).length === 0 && (
                <Notice tone="warning" title="V zadání není žádné přívodní vedení">
                  Výpočet proto neobsahuje rizika od úderu do vedení. Pokud do objektu vede elektřina nebo metalický datový kabel,{" "}
                  <button className="link font-semibold" onClick={() => go("vedeni")}>
                    doplňte přívodní vedení
                  </button>
                  .
                </Notice>
              )}

              <section aria-labelledby="varianty">
                <div className="flex flex-wrap items-end justify-between gap-3">
                  <div>
                    <h2 id="varianty" className="text-2xl">
                      Vyberte ochranu do projektu
                    </h2>
                    <p className="mt-1 text-ink-soft">Volba se propíše do závěru dokumentu. Svislá čára je přípustné riziko, měřítko je logaritmické.</p>
                  </div>
                  {losses.length > 1 && (
                    <div className="flex gap-1.5" role="group" aria-label="Zobrazené riziko">
                      {losses.map((l) => (
                        <button
                          key={l}
                          type="button"
                          aria-pressed={l === loss}
                          onClick={() => setLossTab(l)}
                          className={`min-h-11 rounded-sm border px-3.5 font-semibold ${l === loss ? "border-ink bg-ink text-white" : "border-[#8fa1ba] bg-sheet"}`}
                        >
                          R{l.slice(1)}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
                <div className="mt-4 space-y-2.5" role="group" aria-label="Varianty ochrany">
                  {selectedId == null && (
                    <VariantRow name="Vaše nastavení" note="Vlastní kombinace LPS a SPD z kroku Ochranná opatření" total={main.total} tolerable={main.tolerable} ok={failing.length === 0} selected disabled />
                  )}
                  {variants.map((v) => (
                    <VariantRow
                      key={v.id}
                      name={v.name}
                      note={v.note}
                      total={v.risks[loss].total}
                      tolerable={v.risks[loss].tolerable}
                      ok={v.ok}
                      selected={v.id === selectedId}
                      disabled={busy != null}
                      onPick={() => pick(PROTECTION_VARIANTS.find((x) => x.id === v.id)!)}
                    />
                  ))}
                </div>
                {variants.length > 0 && variants.every((v) => !v.ok) && (
                  <div className="mt-4">
                    <Notice tone="warning" title="Samotná třída LPS a SPD na vstupu nestačí">
                      Doplňte další opatření, například požární, stínění nebo koordinovaný systém SPD.
                    </Notice>
                  </div>
                )}
                <p className="mt-4">
                  <button className="link font-semibold" onClick={() => go("opatreni")}>
                    Upravit další opatření
                  </button>{" "}
                  <span className="text-ink-soft">(požární opatření, koordinované SPD, stínění, dotykové napětí)</span>
                </p>
              </section>

              <section aria-labelledby="slozky">
                <h2 id="slozky" className="text-2xl">
                  Z čeho riziko vzniká
                </h2>
                <ul className="mt-3 space-y-1">
                  {main.dominant
                    .filter((x) => x.share > 0)
                    .slice(0, 5)
                    .map((x, i) => (
                      <li key={x.component} className="grid items-center gap-x-5 gap-y-1 py-1.5 sm:grid-cols-[17rem_minmax(0,1fr)_3.5rem]">
                        <span>
                          {x.component}: {COMP[x.component]}
                        </span>
                        <span className="block h-5 overflow-hidden rounded-[3px] bg-line-soft">
                          <span className="block h-full" style={{ width: `${Math.max(0.6, x.share * 100)}%`, background: ["#e0651f", "#1f5fae", "#7a5bb5", "#0f766e", "#7b8aa1"][i] }} />
                        </span>
                        <span className="font-bold sm:text-right">{x.share < 0.01 ? "< 1" : Math.round(x.share * 100)} %</span>
                      </li>
                    ))}
                </ul>
              </section>

              <section aria-labelledby="prehled">
                <h2 id="prehled" className="text-2xl">
                  Přehled hodnocených rizik
                </h2>
                <div className="mt-3 overflow-x-auto">
                  <table className="table-tech bg-sheet">
                    <thead>
                      <tr>
                        <th>Riziko</th>
                        <th className="num">Bez ochranných opatření</th>
                        <th className="num">Navržený stav</th>
                        <th className="num">Přípustné RT</th>
                        <th>Vyhodnocení</th>
                      </tr>
                    </thead>
                    <tbody>
                      {losses.map((l) => {
                        const r = d.risks[l];
                        return (
                          <tr key={l} className={r.exceeds ? "bg-bad-soft" : "bg-ok-soft"}>
                            <td>{LOSS[l]}</td>
                            <td className="num">{fmtRisk(u.risks[l].total)}</td>
                            <td className="num font-semibold">{fmtRisk(r.total)}</td>
                            <td className="num">
                              {fmtRisk(r.tolerable)}
                              {l === "L4" && r.tolerableSource !== "user" && <span className="block text-xs font-normal text-muted">informativně</span>}
                            </td>
                            <td className="font-semibold">{r.exceeds ? "R > RT – nevyhovuje" : "R ≤ RT – vyhovuje"}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </section>

              {d.messages.filter((m) => m.severity === "warning").length > 0 && (
                <Notice tone="warning" title="Upozornění k výpočtu">
                  <ul className="list-disc pl-5">
                    {d.messages
                      .filter((m) => m.severity === "warning")
                      .map((m) => (
                        <li key={m.message}>{m.message}</li>
                      ))}
                  </ul>
                </Notice>
              )}
              <p className="text-sm text-muted">
                {view.level === "summary" && "Podrobný rozpis složek rizika po zónách a úplná stopa výpočtu jsou součástí dokumentace. "}
                {RESULT_DISCLAIMER}
              </p>
            </div>

            <aside className="overflow-hidden rounded-md bg-sheet shadow-[0_2px_10px_rgba(20,33,61,0.14)]">
              <div className="flex h-56 justify-center overflow-hidden bg-signal px-6 pt-6" aria-hidden="true">
                <div className="h-72 w-52 bg-white p-4 text-[0.8rem] leading-snug shadow-[0_8px_22px_rgba(20,33,61,0.3)]">
                  <p className="text-lg font-bold">Analýza rizika</p>
                  <p className="mt-1 line-clamp-2 break-words">{identification.building.name || identification.projectName || project.name}</p>
                  <dl className="mt-3">
                    {[
                      ["Ochrana", selectedName],
                      [`R${loss.slice(1)}`, fmtRisk(main.total)],
                      ["Závěr", failing.length ? "nevyhovuje" : "vyhovuje"],
                    ].map(([k, v]) => (
                      <div key={k} className="flex justify-between gap-2 border-t border-line py-1.5">
                        <dt>{k}</dt>
                        <dd className="text-right font-bold">{v}</dd>
                      </div>
                    ))}
                  </dl>
                </div>
              </div>
              <div className="space-y-3 p-5">
                <div className="flex items-baseline justify-between gap-3">
                  <h2 className="text-xl">PDF a DOCX</h2>
                  {!unlocked && !canUnlockFree && single && <strong className="text-2xl">{(single.priceHaler / 100).toLocaleString("cs-CZ")} Kč</strong>}
                </div>
                <p className="text-sm text-ink-soft">
                  <button className="link" onClick={() => go("identifikace")}>
                    Zkontrolovat údaje do razítka
                  </button>
                </p>
                {busy && <Spinner label={busy} />}
            {unlocked ? (
              <>
                <p className="text-sm text-ink-soft">Dokumenty se vygenerují z posledního uloženého výpočtu{runInfo ? ` (${new Date(runInfo.createdAt).toLocaleString("cs-CZ")})` : ""}.</p>
                <div className="flex flex-wrap gap-2">
                  <a className="btn btn-primary" href={`/api/projects/${project.id}/export?format=pdf`}>
                    Stáhnout PDF
                  </a>
                  <a className="btn btn-secondary" href={`/api/projects/${project.id}/export?format=docx`}>
                    Stáhnout DOCX (Word)
                  </a>
                </div>
              </>
            ) : null}
            {!unlocked && (
              <div className="rounded-md border border-signal bg-signal-soft p-3">
                <Checkbox checked={liability} onChange={setLiability} label={<span className="text-sm">{LIABILITY_CONFIRMATION}</span>} />
                <p className="mt-2 text-xs text-ink-soft">
                  Odemčením žádáte o okamžité zpřístupnění dokumentace (digitální obsah) a berete na vědomí, že u odemčené analýzy zaniká právo odstoupit od smlouvy
                  ve 14denní lhůtě (
                  <Link className="link" href="/pravni/obchodni-podminky" target="_blank">
                    obchodní podmínky
                  </Link>
                  ).
                </p>
              </div>
            )}
            {unlocked ? null : billing && !canUnlockFree && !billing.payments.available && !billing.bank?.available ? (
              <Notice tone="warning">{billing.payments.reason}</Notice>
            ) : canUnlockFree ? (
              <>
                <p className="text-sm">
                  {project.gifted
                    ? "Tuto analýzu máte od nás zdarma, stačí ji odemknout."
                    : billing!.isAdmin
                    ? "Účet správce – dokumentace se odemkne bez platby."
                    : billing!.subscription
                      ? `Odemčení proběhne v rámci tarifu ${billing!.subscription.productName}.`
                      : `Odemčení spotřebuje 1 kredit (zůstatek ${billing!.balance}).`}{" "}
                  Po odemčení už nelze měnit adresu a polohu objektu.
                </p>
                <button
                  className="btn btn-primary"
                  disabled={busy != null || !liability}
                  onClick={async () => {
                    setBusy("Odemykám…");
                    try {
                      await api(`/api/projects/${project.id}/unlock`, { body: { acceptLiability: true } });
                      setUnlocked(true);
                      onUnlocked();
                    } catch (e) {
                      setError(e instanceof ApiError ? e.message : "Odemčení se nezdařilo.");
                    } finally {
                      setBusy(null);
                    }
                  }}
                >
                  Odemknout dokumentaci
                </button>
              </>
            ) : (
              <>
                <p className="text-sm">
                  {billing?.isGuest
                    ? "Jako host zaplatíte jednorázově tuto analýzu. Balíčky a měsíční přístup vyžadují registraci."
                    : "Pro stažení PDF a DOCX zaplaťte analýzu, nebo použijte balíček či měsíční přístup."}
                </p>
                {billing?.isGuest && (
                  <TextInput
                    label="E-mail pro doklad o platbě"
                    type="email"
                    autoComplete="email"
                    value={guestEmail}
                    onChange={setGuestEmail}
                    help="Použijeme jen pro doklad a případnou reklamaci. Registrace není nutná."
                  />
                )}
                <div className="grid gap-2">
                  {billing?.payments.available && (
                    <button
                      className="btn btn-primary"
                      disabled={busy != null || !single || !liability || (billing?.isGuest === true && !guestEmail.includes("@"))}
                      onClick={async () => {
                        setBusy("Přesměrovávám na platební bránu…");
                        try {
                          await saveNow();
                          await startPayment("SINGLE", project.id, {
                            method: "CARD",
                            acceptLiability: true,
                            ...(billing?.isGuest ? { email: guestEmail } : {}),
                          });
                        } catch (e) {
                          setError(e instanceof ApiError ? e.message : "Platbu se nepodařilo zahájit.");
                          setBusy(null);
                        }
                      }}
                    >
                      Zaplatit online{single ? ` (${(single.priceHaler / 100).toLocaleString("cs-CZ")} Kč)` : ""}
                    </button>
                  )}
                  {billing?.bank?.available && (
                    <button
                      className={billing.payments.available ? "btn btn-secondary" : "btn btn-primary"}
                      disabled={busy != null || !single || !liability || (billing?.isGuest === true && !guestEmail.includes("@"))}
                      onClick={async () => {
                        setBusy("Zakládám objednávku…");
                        try {
                          await saveNow();
                          await startPayment("SINGLE", project.id, {
                            method: "BANK",
                            acceptLiability: true,
                            ...(billing?.isGuest ? { email: guestEmail } : {}),
                          });
                        } catch (e) {
                          setError(e instanceof ApiError ? e.message : "Objednávku se nepodařilo založit.");
                          setBusy(null);
                        }
                      }}
                    >
                      {billing.payments.available ? "Zaplatit převodem" : "Zaplatit QR kódem"}{single ? ` (${(single.priceHaler / 100).toLocaleString("cs-CZ")} Kč)` : ""}
                    </button>
                  )}
                  <Link className="btn btn-secondary" href={billing?.isGuest ? "/app/profil" : "/app/predplatne"}>
                    {billing?.isGuest ? "Zaregistrovat se (balíčky a měsíční přístup)" : "Balíčky a měsíční přístup"}
                  </Link>
                </div>
                {billing && !billing.payments.available && billing.bank?.available && (
                  <p className="text-sm text-muted" data-testid="gateway-soon">
                    Platební brána (karta) již brzy. Zatím zaplatíte QR kódem v bankovní aplikaci – analýzu odemkneme, jakmile platbu uvidíme na účtu.
                  </p>
                )}
              </>
            )}
              </div>
            </aside>
          </div>
          <div className="mx-auto max-w-7xl px-4 pb-10">
            <FvsolPromo variant="results" context="vysledky" />
          </div>
        </>
      )}
    </div>
  );
}

function VariantRow({
  name,
  note,
  total,
  tolerable,
  ok,
  selected,
  disabled,
  onPick,
}: {
  name: string;
  note: string;
  total: number;
  tolerable: number;
  ok: boolean;
  selected: boolean;
  disabled?: boolean;
  onPick?: () => void;
}) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      aria-disabled={disabled || undefined}
      onClick={() => !disabled && !selected && onPick?.()}
      className={`grid w-full grid-cols-[minmax(0,1fr)_auto] items-center gap-x-5 gap-y-2 rounded-md border px-4 py-3 text-left sm:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)_6.5rem_6rem] ${
        selected ? `border-ink ring-2 ring-ink ${ok ? "bg-ok-soft" : "bg-bad-soft"}` : "border-line bg-sheet hover:border-ink"
      }`}
    >
      <span className="min-w-0">
        <span className="block text-lg leading-tight font-bold">{name}</span>
        <span className="block text-sm text-ink-soft">{note}</span>
      </span>
      <span className="relative order-last col-span-2 block h-8 sm:order-none sm:col-span-1" aria-hidden="true">
        <span className="absolute inset-x-0 top-1.5 h-5 rounded-[3px] bg-line-soft" />
        <span className="absolute top-1.5 left-0 h-5 rounded-[3px]" style={{ width: `${riskBarWidth(total, tolerable)}%`, background: riskColor(total, tolerable) }} />
        <span className="absolute inset-y-0 w-[3px] bg-ink" style={{ left: `${RT_POSITION}%` }} />
      </span>
      <span className="hidden text-right font-bold whitespace-nowrap sm:block">{fmtRisk(total)}</span>
      <span className={`font-bold ${ok ? "text-ok" : "text-bad"}`}>{ok ? "Vyhovuje" : "Nevyhovuje"}</span>
    </button>
  );
}
