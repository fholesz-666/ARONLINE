"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";
import { api, ApiError } from "@/lib/api";
import { saveStartAddress } from "@/lib/start-address";

interface Suggestion {
  text: string;
  magicKey: string;
  type: "address" | "parcel" | "other";
}

/**
 * Zadání adresy na úvodní stránce: vybraná adresa rovnou založí analýzu a otevře ji v kroku Objekt.
 * Nepřihlášený pokračuje jako host – souhlas s podmínkami dává zaškrtnutím přímo zde.
 */
export function AddressStart({ loggedIn, dark = true }: { loggedIn: boolean; dark?: boolean }) {
  const router = useRouter();
  const id = useId();
  const [q, setQ] = useState("");
  const [picked, setPicked] = useState<Suggestion | null>(null);
  const [sugs, setSugs] = useState<Suggestion[]>([]);
  const [active, setActive] = useState(-1);
  const [accept, setAccept] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (q.trim().length < 3 || picked?.text === q) {
      setSugs([]);
      return;
    }
    let stale = false;
    const t = setTimeout(async () => {
      try {
        const r = await api<{ suggestions: Suggestion[] }>(`/api/geo/suggest?q=${encodeURIComponent(q.trim())}`);
        if (stale) return;
        setSugs(r.suggestions);
        setActive(-1);
        setError(null);
      } catch (e) {
        if (stale) return;
        setSugs([]);
        setError(e instanceof ApiError ? e.message : "Adresy se teď nedaří vyhledat.");
      }
    }, 300);
    return () => {
      stale = true;
      clearTimeout(t);
    };
  }, [q, picked]);

  const pick = (s: Suggestion) => {
    setPicked(s);
    setQ(s.text);
    setSugs([]);
    setError(null);
  };

  async function start(e: React.FormEvent) {
    e.preventDefault();
    if (!picked) {
      setError(q.trim().length < 3 ? "Zadejte adresu nebo parcelu stavby." : "Vyberte adresu ze seznamu pod polem.");
      input.current?.focus();
      return;
    }
    if (!loggedIn && !accept) {
      setError("Potvrďte prosím souhlas s obchodními podmínkami.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      if (!loggedIn) await api("/api/auth/guest", { body: { acceptTerms: true } });
      const p = await api<{ id: string }>("/api/projects", { body: { name: picked.text.slice(0, 200), buildingType: "family_house" } });
      saveStartAddress({ projectId: p.id, text: picked.text, magicKey: picked.magicKey });
      router.push(`/app/projekty/${p.id}?krok=objekt`);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Analýzu se nepodařilo založit.");
      setBusy(false);
    }
  }

  const soft = dark ? "text-[#d6dfec]" : "text-ink-soft";
  return (
    <form onSubmit={start} noValidate>
      <label htmlFor={id} className="mb-2 block font-semibold">
        Adresa nebo parcela stavby
      </label>
      <div className="relative">
        <input
          ref={input}
          id={id}
          className="h-14 w-full rounded-md border border-[#8fa1ba] bg-white px-4 text-lg text-ink"
          placeholder="Obec, ulice a číslo"
          value={q}
          autoComplete="off"
          role="combobox"
          aria-expanded={sugs.length > 0}
          aria-controls={`${id}-list`}
          aria-activedescendant={active >= 0 ? `${id}-${active}` : undefined}
          onChange={(e) => {
            setQ(e.target.value);
            setPicked(null);
          }}
          onKeyDown={(e) => {
            if (!sugs.length) return;
            if (e.key === "ArrowDown" || e.key === "ArrowUp") {
              e.preventDefault();
              setActive((a) => (a + (e.key === "ArrowDown" ? 1 : sugs.length - 1) + (a < 0 && e.key === "ArrowUp" ? 1 : 0)) % sugs.length);
            } else if (e.key === "Enter") {
              e.preventDefault();
              pick(sugs[Math.max(active, 0)]);
            } else if (e.key === "Escape") setSugs([]);
          }}
        />
        {sugs.length > 0 && (
          <ul id={`${id}-list`} role="listbox" className="absolute z-20 mt-1 max-h-72 w-full overflow-y-auto rounded-md border border-line bg-white text-ink shadow-xl">
            {sugs.map((s, i) => (
              <li
                key={s.magicKey}
                id={`${id}-${i}`}
                role="option"
                aria-selected={i === active}
                className={`cursor-pointer px-4 py-3 text-[0.95rem] ${i === active ? "bg-signal-soft" : "hover:bg-line-soft"}`}
                onMouseDown={(e) => {
                  e.preventDefault();
                  pick(s);
                }}
              >
                {s.text}
                {s.type === "parcel" && <span className="text-muted"> parcela</span>}
              </li>
            ))}
          </ul>
        )}
      </div>
      {!loggedIn && q.length > 0 && (
        <label className={`mt-3 flex items-start gap-2.5 text-sm ${soft}`}>
          <input type="checkbox" className="mt-0.5 h-5 w-5 shrink-0 accent-[#f2b705]" checked={accept} onChange={(e) => setAccept(e.target.checked)} />
          <span>
            Souhlasím s{" "}
            <Link href="/pravni/obchodni-podminky" target="_blank" className="text-inherit underline">
              obchodními podmínkami
            </Link>{" "}
            a beru na vědomí{" "}
            <Link href="/pravni/ochrana-osobnich-udaju" target="_blank" className="text-inherit underline">
              zásady ochrany osobních údajů
            </Link>
            .
          </span>
        </label>
      )}
      <button className="btn btn-primary mt-3 h-14 w-full text-lg" disabled={busy}>
        {busy ? "Načítám budovu…" : "Načíst budovu"}
      </button>
      {error && (
        <p role="alert" className={`mt-3 rounded-md px-3 py-2 text-sm font-medium ${dark ? "bg-[#ffd9d2] text-[#8a1c12]" : "bg-bad-soft text-bad"}`}>
          {error}
        </p>
      )}
    </form>
  );
}
