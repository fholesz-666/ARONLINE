"use client";

import { useState } from "react";
import { api, ApiError, fieldErrors } from "@/lib/api";
import { Notice, TextInput } from "./ui";

/** Dvoufázové odstoupení od smlouvy: vyplnění údajů → výslovné potvrzení. */
export function WithdrawalForm({ order: initialOrder }: { order: string }) {
  const [name, setName] = useState("");
  const [order, setOrder] = useState(initialOrder);
  const [email, setEmail] = useState("");
  const [step, setStep] = useState<"form" | "confirm" | "done">("form");
  const [at, setAt] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});

  if (step === "done") {
    return (
      <div className="mt-8">
        <Notice tone="ok" title="Odstoupení jsme přijali">
          Odesláno {at}. Potvrzení s kopií podání jsme poslali na {email}. Pokud nedorazí, podívejte se do nevyžádané pošty.
        </Notice>
      </div>
    );
  }

  if (step === "confirm") {
    return (
      <div className="panel mt-8 space-y-4 p-6">
        <h2 className="text-lg">Zkontrolujte a potvrďte</h2>
        {error && <Notice tone="error">{error}</Notice>}
        <p>Oznamuji, že odstupuji od smlouvy uzavřené na webu aronline.cz.</p>
        <dl className="grid grid-cols-[8rem_1fr] gap-y-1.5 text-sm">
          <dt className="text-ink-soft">Jméno</dt>
          <dd>{name}</dd>
          <dt className="text-ink-soft">Objednávka</dt>
          <dd>{order}</dd>
          <dt className="text-ink-soft">E-mail</dt>
          <dd>{email}</dd>
        </dl>
        <div className="flex flex-wrap gap-2">
          <button
            className="btn btn-primary"
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              setError(null);
              try {
                const r = await api<{ at: string }>("/api/withdrawal", { body: { name, order, email } });
                setAt(r.at);
                setStep("done");
              } catch (e) {
                const f = fieldErrors(e);
                setErrors(f);
                if (Object.keys(f).length) setStep("form");
                else setError(e instanceof ApiError ? e.message : "Odeslání se nezdařilo. Zkuste to prosím znovu.");
              } finally {
                setBusy(false);
              }
            }}
          >
            {busy ? "Odesílám…" : "Potvrdit odstoupení od smlouvy"}
          </button>
          <button className="btn btn-ghost" disabled={busy} onClick={() => setStep("form")}>
            Zpět
          </button>
        </div>
      </div>
    );
  }

  return (
    <form
      className="panel mt-8 space-y-4 p-6"
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        const f: Record<string, string> = {};
        if (name.trim().length < 2) f.name = "Zadejte jméno";
        if (order.trim().length < 3) f.order = "Zadejte číslo objednávky";
        if (!/^\S+@\S+\.\S+$/.test(email.trim())) f.email = "Zadejte platný e-mail";
        setErrors(f);
        if (!Object.keys(f).length) setStep("confirm");
      }}
    >
      <TextInput label="Jméno a příjmení" autoComplete="name" value={name} onChange={setName} error={errors.name} />
      <TextInput
        label="Číslo objednávky"
        value={order}
        onChange={setOrder}
        error={errors.order}
        help="Začíná AR… a najdete ho v e-mailu o platbě nebo v aplikaci v sekci Předplatné a kredity."
      />
      <TextInput label="E-mail pro potvrzení" type="email" autoComplete="email" value={email} onChange={setEmail} error={errors.email} />
      <button className="btn btn-primary">Odstoupit od smlouvy</button>
    </form>
  );
}
