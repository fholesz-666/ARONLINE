"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { api, ApiError } from "@/lib/api";
import type { Block } from "@/server/documents/model";
import type { ProjectStage } from "@/server/services/admin";
import { giftMail, MailEditor, mailResult, type MailDraft } from "./admin-panels";
import { Checkbox, Notice, Spinner, TextInput } from "./ui";

interface Row {
  id: string;
  name: string;
  createdAt: string;
  updatedAt: string;
  buildingType: string;
  address: string | null;
  userId: string;
  userName: string;
  userEmail: string;
  isGuest: boolean;
  runs: number;
  exports: number;
  giftedAt: string | null;
  unlockedAt: string | null;
  stage: ProjectStage;
}

interface Detail extends Row {
  missing: string[];
  events: { action: string; at: string }[];
  report: { createdAt: string; stamp: [string, string][]; blocks: Block[] } | null;
}

const STAGE: Record<ProjectStage, [string, string]> = {
  draft: ["rozpracovaná", "bg-line-soft"],
  calculated: ["spočítaná, neobjednaná", "bg-signal-soft"],
  ordered: ["objednaná, nezaplacená", "bg-signal-soft"],
  gifted: ["zdarma, zatím neodemčená", "bg-auto-soft"],
  unlocked: ["odemčená, nestažená", "bg-ok-soft"],
  downloaded: ["stažená", "bg-ok-soft"],
};

const EVENT: Record<string, string> = {
  "project.create": "založení analýzy",
  "project.duplicate": "kopie analýzy",
  "project.calculate": "výpočet",
  "project.liability_accepted": "potvrzení odpovědnosti",
  "project.unlock": "odemčení",
  "admin.project_gifted": "zpřístupněno zdarma správcem",
  "export.PDF": "stažení PDF",
  "export.DOCX": "stažení Wordu",
};

const dt = (d: string) => new Date(d).toLocaleString("cs-CZ", { dateStyle: "short", timeStyle: "short" });
const errText = (e: unknown, f: string) => (e instanceof ApiError ? e.message : f);

function Stage({ stage }: { stage: ProjectStage }) {
  const [label, tone] = STAGE[stage];
  return <span className={`inline-block rounded-sm px-1.5 py-0.5 text-xs ${tone}`}>{label}</span>;
}

export function AdminProjects({ initialQ, initialGuests }: { initialQ: string; initialGuests: boolean }) {
  const [q, setQ] = useState(initialQ);
  const [guests, setGuests] = useState(initialGuests);
  const [rows, setRows] = useState<Row[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(
    () =>
      api<{ projects: Row[] }>(`/api/admin/projects?q=${encodeURIComponent(q)}&guests=${guests ? 1 : 0}`)
        .then((r) => setRows(r.projects))
        .catch((e) => setError(errText(e, "Analýzy se nepodařilo načíst."))),
    [q, guests],
  );
  useEffect(() => {
    const t = setTimeout(load, 250);
    return () => clearTimeout(t);
  }, [load]);
  return (
    <div className="space-y-4">
      {error && <Notice tone="error">{error}</Notice>}
      <div className="flex flex-wrap items-end gap-4">
        <div className="w-72">
          <TextInput label="Hledat (analýza, e-mail nebo jméno)" value={q} onChange={setQ} />
        </div>
        <Checkbox label="Zobrazit i hosty" checked={guests} onChange={setGuests} />
      </div>
      {!rows ? (
        <Spinner />
      ) : rows.length === 0 ? (
        <p className="text-ink-soft">Nic tu není.</p>
      ) : (
        <div className="panel overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-line text-left text-ink-soft">
                <th className="px-3 py-2">Analýza</th>
                <th className="px-3 py-2">Uživatel</th>
                <th className="px-3 py-2">Stav</th>
                <th className="px-3 py-2">Založena / upravena</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id} className="border-b border-line-soft align-top last:border-0">
                  <td className="px-3 py-2">
                    <Link className="link font-semibold" href={`/app/admin/analyzy/${r.id}`}>
                      {r.name}
                    </Link>
                    <p className="text-xs text-ink-soft">
                      {r.buildingType}
                      {r.address ? `, ${r.address}` : ""}
                    </p>
                  </td>
                  <td className="px-3 py-2">
                    {r.isGuest ? "" : r.userName}
                    <p className="text-xs text-ink-soft">{r.userEmail}</p>
                  </td>
                  <td className="px-3 py-2">
                    <Stage stage={r.stage} />
                  </td>
                  <td className="whitespace-nowrap px-3 py-2 text-xs">
                    {dt(r.createdAt)}
                    <br />
                    {dt(r.updatedAt)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

export function AdminProjectDetail({ id }: { id: string }) {
  const [p, setP] = useState<Detail | null>(null);
  const [msg, setMsg] = useState<{ tone: "ok" | "error"; text: string } | null>(null);
  const [mail, setMail] = useState<MailDraft | null>(null);
  const [busy, setBusy] = useState(false);
  const load = useCallback(
    () =>
      api<{ project: Detail }>(`/api/admin/projects/${id}`)
        .then((r) => {
          setP(r.project);
          return r.project;
        })
        .catch((e) => {
          setMsg({ tone: "error", text: errText(e, "Analýzu se nepodařilo načíst.") });
          return null;
        }),
    [id],
  );
  useEffect(() => {
    void load().then((d) => {
      if (d && !d.isGuest) setMail(giftMail(d));
    });
  }, [load]);

  if (!p) return msg ? <Notice tone="error">{msg.text}</Notice> : <Spinner />;
  const canGift = !p.giftedAt && !p.unlockedAt;
  return (
    <div className="space-y-6">
      <p className="text-sm">
        <Link className="link" href="/app/admin/analyzy">
          ← Analýzy uživatelů
        </Link>
      </p>
      {msg && <Notice tone={msg.tone}>{msg.text}</Notice>}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-xl">{p.name}</h2>
          <p className="mt-1 text-sm text-ink-soft">
            {p.buildingType}, {p.address ?? "adresa nevyplněná"}
          </p>
          <p className="text-sm text-ink-soft">
            {p.isGuest ? p.userEmail : `${p.userName}, ${p.userEmail}`}
          </p>
          <p className="mt-2">
            <Stage stage={p.stage} />
          </p>
        </div>
        {p.report && (
          <a className="btn btn-secondary" href={`/api/admin/projects/${p.id}/document`} target="_blank" rel="noopener">
            Otevřít dokument (PDF)
          </a>
        )}
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="panel min-w-0 p-5 text-sm">
          <h3 className="text-base">Průběh</h3>
          <ul className="mt-2 space-y-1">
            {[...p.events]
              .sort((a, b) => a.at.localeCompare(b.at))
              .map((e, i) => (
                <li key={i}>
                  {dt(e.at)} – {EVENT[e.action] ?? e.action}
                </li>
              ))}
            <li className="text-ink-soft">Poslední úprava {dt(p.updatedAt)}</li>
          </ul>
          {p.missing.length > 0 && (
            <>
              <p className="mt-4 font-semibold">K výpočtu ještě chybí</p>
              <ul className="mt-1 list-disc pl-5">
                {p.missing.slice(0, 15).map((m, i) => (
                  <li key={i}>{m}</li>
                ))}
              </ul>
            </>
          )}
        </section>

        <section className="panel min-w-0 p-5">
          <h3 className="text-base">Odemknout zdarma</h3>
          {canGift ? (
            <form
              className="mt-2 space-y-3 text-sm"
              onSubmit={async (e) => {
                e.preventDefault();
                setBusy(true);
                try {
                  const r = await api<{ mailSent: boolean | null }>(`/api/admin/projects/${p.id}/gift`, { body: mail ? { mail } : {} });
                  setMsg(mailResult("Analýza je pro zákazníka zdarma.", r.mailSent));
                  await load();
                } catch (err) {
                  setMsg({ tone: "error", text: errText(err, "Odemčení se nezdařilo.") });
                } finally {
                  setBusy(false);
                }
              }}
            >
              <p className="text-ink-soft">
                Zákazník si ji odemkne v posledním kroku bez placení, jen potvrdí odpovědnost zpracovatele. Do té doby může údaje ještě opravit.
              </p>
              {!p.isGuest && <MailEditor to={p.userEmail} mail={mail} onChange={setMail} template={() => giftMail(p)} />}
              <button className="btn btn-primary" disabled={busy}>
                {busy ? "Odemykám…" : mail ? "Odemknout zdarma a poslat e-mail" : "Odemknout zdarma"}
              </button>
            </form>
          ) : (
            <p className="mt-2 text-sm">
              {p.unlockedAt ? `Odemčená ${dt(p.unlockedAt)}.` : `Zdarma od ${dt(p.giftedAt!)}, zákazník ji zatím neodemkl.`}
            </p>
          )}
        </section>
      </div>

      {p.report ? (
        <section className="panel min-w-0 p-5">
          <p className="text-sm text-ink-soft">Poslední výpočet, {dt(p.report.createdAt)}. Pozdější úpravy bez přepočtu tu nejsou.</p>
          <KeyValue rows={p.report.stamp} />
          <ReportBlocks blocks={p.report.blocks} />
        </section>
      ) : (
        <Notice tone="info">Analýza zatím nemá výpočet, proto není co zobrazit.</Notice>
      )}
    </div>
  );
}

function KeyValue({ rows }: { rows: [string, string][] }) {
  return (
    <dl className="my-3 grid gap-x-4 gap-y-1 text-sm sm:grid-cols-[14rem_1fr]">
      {rows.map(([k, v], i) => (
        <div key={i} className="contents">
          <dt className="text-ink-soft">{k}</dt>
          <dd className="min-w-0 [overflow-wrap:anywhere]">{v}</dd>
        </div>
      ))}
    </dl>
  );
}

function ReportBlocks({ blocks }: { blocks: Block[] }) {
  return (
    <>
      {blocks.map((b, i) => {
        switch (b.type) {
          case "heading":
            return b.level === 1 ? (
              <h3 key={i} className="mt-8 text-lg">
                {b.text}
              </h3>
            ) : (
              <h4 key={i} className="mt-5 text-base">
                {b.text}
              </h4>
            );
          case "paragraph":
            return (
              <p key={i} className={`mt-2 text-sm ${b.style === "strong" ? "font-semibold" : ""} ${b.style === "small" || b.style === "note" ? "text-ink-soft" : ""}`}>
                {b.text}
              </p>
            );
          case "bullets":
            return (
              <ul key={i} className="mt-2 list-disc space-y-1 pl-5 text-sm">
                {b.items.map((t, j) => (
                  <li key={j}>{t}</li>
                ))}
              </ul>
            );
          case "keyvalue":
            return <KeyValue key={i} rows={b.rows} />;
          case "table":
            return (
              <div key={i} className="mt-3 overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-line text-left text-ink-soft">
                      {b.columns.map((c, j) => (
                        <th key={j} className="px-2 py-1.5">
                          {c}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {b.rows.map((r, j) => {
                      const tone = b.highlightRows?.find((h) => h.index === j)?.tone;
                      return (
                        <tr key={j} className={`border-b border-line-soft align-top ${tone === "bad" ? "bg-bad-soft" : tone === "ok" ? "bg-ok-soft" : ""}`}>
                          {r.map((c, k) => (
                            <td key={k} className="px-2 py-1.5">
                              {c}
                            </td>
                          ))}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            );
          case "link":
            return (
              <p key={i} className="mt-2 text-sm">
                <a className="link" href={b.url} rel="noopener">
                  {b.text}
                </a>
              </p>
            );
          default:
            return null;
        }
      })}
    </>
  );
}
