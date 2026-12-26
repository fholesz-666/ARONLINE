"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo } from "react";
import { zEd2Input } from "@/core/risk/methodologies/csn-en-62305-2-ed2/schema";
import { Notice, Spinner } from "../ui";
import { RiskBar } from "./risk-bar";
import { StepIdentification } from "./steps/identification";
import { StepLightning } from "./steps/lightning";
import { StepLines } from "./steps/lines";
import { StepObject } from "./steps/object";
import { StepProtection } from "./steps/protection";
import { StepResults } from "./steps/results";
import { StepReview } from "./steps/review";
import { StepSurroundings } from "./steps/surroundings";
import { StepZones } from "./steps/zones";
import { useProject, type SaveState } from "./use-project";

export const STEPS = [
  { slug: "objekt", title: "Objekt" },
  { slug: "okoli", title: "Okolí" },
  { slug: "blesky", title: "Bouřková činnost" },
  { slug: "vedeni", title: "Přívodní vedení" },
  { slug: "zony", title: "Zóny a ztráty" },
  { slug: "opatreni", title: "Ochranná opatření" },
  { slug: "identifikace", title: "Identifikace a razítko" },
  { slug: "kontrola", title: "Kontrola údajů" },
  { slug: "vysledky", title: "Výsledek a dokumentace" },
] as const;
export type StepSlug = (typeof STEPS)[number]["slug"];

/** Pět kroků, které vidí projektant; některé mají dvě části. */
const GROUPS: { title: string; steps: StepSlug[] }[] = [
  { title: "Objekt a okolí", steps: ["objekt", "okoli"] },
  { title: "Blesky a vedení", steps: ["blesky", "vedeni"] },
  { title: "Zóny a opatření", steps: ["zony", "opatreni"] },
  { title: "Razítko a kontrola", steps: ["identifikace", "kontrola"] },
  { title: "Výsledek a dokument", steps: ["vysledky"] },
];

/** Přiřazení chyby validace ke kroku průvodce podle cesty ve vstupu. */
export function stepForPath(path: string): StepSlug {
  if (path.startsWith("lightning")) return "blesky";
  if (path.startsWith("lines")) return "vedeni";
  if (path === "structure.cd") return "okoli";
  if (path === "structure.lps") return "opatreni";
  if (path.startsWith("structure.totalPersons") || path.startsWith("structure.totalServedUsers")) return "zony";
  if (path.startsWith("structure")) return "objekt";
  if (/^zones\[\d+\]\.(pta|ptu|fireProvisions|shieldExternal|shieldInternal)/.test(path) || /internalSystems\[\d+\]\.pspd/.test(path)) return "opatreni";
  return "zony";
}

function SaveIndicator({ state, error, onReload }: { state: SaveState; error: string | null; onReload: () => void }) {
  if (state === "conflict")
    return (
      <span className="text-sm text-bad">
        Konflikt verzí.{" "}
        <button className="link" onClick={onReload}>
          Načíst aktuální
        </button>
      </span>
    );
  if (state === "error") return <span className="text-sm text-bad">{error ?? "Neuloženo"}</span>;
  const text = { idle: "Uloženo", saved: "Uloženo", dirty: "Neuložené změny…", saving: "Ukládám…" }[state];
  return <span className={`text-sm ${state === "dirty" || state === "saving" ? "text-muted" : "text-ok"}`}>{text}</span>;
}

export function ProjectWizard({ id }: { id: string }) {
  const router = useRouter();
  const sp = useSearchParams();
  const slug = (STEPS.find((s) => s.slug === sp.get("krok"))?.slug ?? "objekt") as StepSlug;
  const p = useProject(id);
  const { data, project } = p;

  const issues = useMemo(() => {
    if (!data) return [];
    const r = zEd2Input.safeParse(data.calc);
    return r.success ? [] : r.error.issues.map((i) => ({ path: i.path.map((x) => (typeof x === "number" ? `[${x}]` : x)).join(".").replace(/\.\[/g, "["), message: i.message }));
  }, [data]);
  const issuesByStep = useMemo(() => {
    const m = new Map<StepSlug, number>();
    for (const i of issues) m.set(stepForPath(i.path), (m.get(stepForPath(i.path)) ?? 0) + 1);
    return m;
  }, [issues]);
  const unconfirmed = data ? Object.values(data.provenance).filter((m) => !m.confirmed).length : 0;
  // na mobilu je seznam kroků vodorovný – aktivní krok posunout do zorného pole
  const loaded = !!data;
  useEffect(() => {
    if (!loaded || window.matchMedia("(min-width: 1024px)").matches) return;
    document.querySelector<HTMLElement>('nav[aria-label="Kroky analýzy"] [aria-current="step"]')?.scrollIntoView({ inline: "center", block: "nearest" });
  }, [slug, loaded]);

  if (p.loadError) return <div className="mx-auto max-w-3xl px-4 py-10"><Notice tone="error">{p.loadError}</Notice></div>;
  if (!data || !project) return <div className="mx-auto max-w-3xl px-4 py-10"><Spinner label="Načítám projekt…" /></div>;

  const idx = STEPS.findIndex((s) => s.slug === slug);
  const go = (s: StepSlug) => {
    router.replace(`/app/projekty/${id}?krok=${s}`, { scroll: false });
    window.scrollTo({ top: 0 });
  };
  const stepProps = { data, update: p.update, project, issues, go };

  const group = GROUPS.find((g) => g.steps.includes(slug))!;
  const title = (x: StepSlug) => STEPS.find((t) => t.slug === x)!.title;
  /** Počet chybějících údajů (nebo nepotvrzených u kontroly). */
  const badge = (x: StepSlug): { n: number; kind: "missing" | "confirm" } | null => {
    if (x === "vysledky") return null;
    if (x === "kontrola") return unconfirmed > 0 ? { n: unconfirmed, kind: "confirm" } : null;
    const n = issuesByStep.get(x) ?? 0;
    return n > 0 ? { n, kind: "missing" } : null;
  };

  return (
    <>
      <div className="bg-ink text-white">
        <div className="mx-auto max-w-7xl px-4">
          <nav aria-label="Kroky analýzy">
            <ol className="flex gap-1 overflow-x-auto pt-2 pb-3">
              {GROUPS.map((g, i) => {
                const active = g === group;
                const missing = g.steps.reduce((sum, x) => sum + (badge(x)?.kind === "missing" ? badge(x)!.n : 0), 0);
                return (
                  <li key={g.title} className="shrink-0">
                    <button
                      onClick={() => go(g.steps[0])}
                      aria-current={active ? "step" : undefined}
                      className={`flex min-h-11 items-center gap-2 rounded-sm px-3.5 py-2 text-[0.95rem] ${active ? "bg-signal font-bold text-ink" : "bg-white/10 text-white hover:bg-white/20"}`}
                    >
                      <span>
                        {i + 1}. {g.title}
                      </span>
                      {missing > 0 && (
                        <span className="rounded-full bg-white px-1.5 text-xs font-bold text-bad" title={`${missing} chybějících nebo chybných údajů`}>
                          {missing}
                        </span>
                      )}
                    </button>
                  </li>
                );
              })}
            </ol>
          </nav>
        </div>
      </div>
      <div className={slug === "vysledky" ? "" : "mx-auto max-w-7xl px-4 pt-5 pb-8"}>
        <div className={`flex flex-wrap items-center justify-between gap-3 ${slug === "vysledky" ? "mx-auto max-w-7xl px-4 py-3" : "pb-4"}`}>
          <p className="min-w-0 text-[0.95rem]">
            <Link href="/app" className="link">
              Analýzy
            </Link>
            <span className="text-muted"> / </span>
            <span className="font-semibold">{data.identification.projectName || project.name}</span>
          </p>
          <div className="flex items-center gap-3">
            <SaveIndicator state={p.saveState} error={p.saveError} onReload={p.reload} />
            <Link href={`/app/projekty/${id}/historie`} className="link text-sm">
              Historie
            </Link>
          </div>
        </div>
        {project.objectLockedAt && slug !== "vysledky" && (
          <div className="mb-4">
            <Notice tone="info">Analýza je odemčená. Výpočet můžete upravovat a dokumentaci stahovat znovu, adresu a polohu objektu už nelze změnit.</Notice>
          </div>
        )}
        <section aria-labelledby="step-title" className="min-w-0">
          {group.steps.length > 1 && (
            <div className="mb-5 flex flex-wrap gap-2" role="group" aria-label={group.title}>
              {group.steps.map((x) => {
                const b = badge(x);
                return (
                  <button
                    key={x}
                    onClick={() => go(x)}
                    aria-current={x === slug ? "true" : undefined}
                    className={`flex min-h-11 items-center gap-2 rounded-sm border px-4 text-[0.95rem] font-semibold ${x === slug ? "border-ink bg-ink text-white" : "border-[#8fa1ba] bg-sheet hover:border-ink"}`}
                  >
                    {title(x)}
                    {b && (
                      <span className={`rounded-full px-1.5 text-xs ${b.kind === "missing" ? "bg-bad-soft text-bad" : "bg-signal-soft text-preset"}`} title={b.kind === "missing" ? "Chybějící údaje" : "Nepotvrzené údaje"}>
                        {b.n}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          )}
          <h1 id="step-title" className={slug === "vysledky" ? "sr-only" : "text-[1.7rem]"}>
            {STEPS[idx].title}
          </h1>
          <div className={slug === "vysledky" ? "" : "mt-5"}>
            {slug === "identifikace" && <StepIdentification {...stepProps} />}
            {slug === "objekt" && <StepObject {...stepProps} />}
            {slug === "okoli" && <StepSurroundings {...stepProps} />}
            {slug === "blesky" && <StepLightning {...stepProps} />}
            {slug === "vedeni" && <StepLines {...stepProps} />}
            {slug === "zony" && <StepZones {...stepProps} />}
            {slug === "opatreni" && <StepProtection {...stepProps} />}
            {slug === "kontrola" && <StepReview {...stepProps} />}
            {slug === "vysledky" && <StepResults {...stepProps} saveNow={p.saveNow} onUnlocked={() => p.reload()} />}
          </div>
        </section>
      </div>
      {slug !== "vysledky" && (
        <RiskBar data={data} issueCount={issues.length}>
          {idx > 0 && (
            <button className="btn border-white/60 px-3 text-white hover:border-white" onClick={() => go(STEPS[idx - 1].slug)}>
              Zpět
            </button>
          )}
          <button className="btn btn-primary min-w-0" onClick={() => go(STEPS[idx + 1].slug)}>
            <span className="truncate">Pokračovat: {STEPS[idx + 1].title}</span>
          </button>
        </RiskBar>
      )}
    </>
  );
}

export type StepProps = {
  data: NonNullable<ReturnType<typeof useProject>["data"]>;
  update: ReturnType<typeof useProject>["update"];
  project: NonNullable<ReturnType<typeof useProject>["project"]>;
  issues: { path: string; message: string }[];
  go: (s: StepSlug) => void;
};

export function issueFor(issues: StepProps["issues"], path: string): string | null {
  return issues.find((i) => i.path === path)?.message ?? null;
}
