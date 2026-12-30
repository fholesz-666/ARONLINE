/**
 * Konfigurace serveru z proměnných prostředí (validováno při prvním použití).
 * Tajné hodnoty se nikdy nelogují.
 */
import { z } from "zod";
import { TERMS_VERSION as DEFAULT_TERMS_VERSION } from "@/config/legal";
import { OWNER_ADMIN_EMAILS } from "@/config/operator";

const bool = (def: boolean) =>
  z
    .enum(["true", "false", "1", "0"])
    .optional()
    .transform((v) => (v == null ? def : v === "true" || v === "1"));

const envSchema = z.object({
  APP_URL: z.string().url().default("http://localhost:3000"),
  /** development | test | staging | production */
  APP_ENV: z.enum(["development", "test", "staging", "production"]).default("development"),
  DATABASE_URL: z.string().min(1),
  /** Platby: mock (jen vývoj/test), sandbox (Comgate – testovací platby test=true), production */
  PAYMENTS_MODE: z.enum(["mock", "sandbox", "production"]).default("mock"),
  /** Comgate – identifikátor e-shopu (Merchant ID) z Klientského portálu: Propojení obchodu. */
  COMGATE_MERCHANT: z.string().trim().optional(),
  /** Comgate – heslo (Secret) propojení obchodu. */
  COMGATE_SECRET: z.string().trim().optional(),
  /** Nepoužívá se – měsíční přístup se od 30. 12. 2026 automaticky neobnovuje. Zůstává kvůli nastavení na Renderu. */
  COMGATE_RECURRING_ENABLED: bool(false),
  /** Platební metody pro jednorázové platby (parametr method), výchozí ALL. */
  COMGATE_METHODS: z.string().trim().max(200).default("ALL"),
  /** Tajný klíč pro ruční spuštění úloh plateb (POST /api/cron/payments). */
  CRON_SECRET: z.string().min(24).optional(),
  /** Blokovat platby a export, dokud není výpočetní jádro odborně ověřeno. */
  REQUIRE_VERIFIED_CORE: bool(true),
  /** Rozsah náhledu výsledku před zaplacením: summary | full */
  PREVIEW_DETAIL: z.enum(["summary", "full"]).default("summary"),
  SMTP_HOST: z.string().optional(),
  SMTP_PORT: z.coerce.number().optional(),
  SMTP_USER: z.string().optional(),
  SMTP_PASSWORD: z.string().optional(),
  SMTP_SECURE: bool(false),
  MAIL_FROM: z.string().default("ARONLINE <info@aronline.cz>"),
  /** Resend (HTTPS API) – má přednost před SMTP; Render free blokuje odchozí SMTP porty. */
  RESEND_API_KEY: z.string().optional(),
  /** Verze obchodních podmínek, se kterou uživatel souhlasí při registraci. */
  TERMS_VERSION: z.string().default(DEFAULT_TERMS_VERSION),
  /** Identifikace provozovatele pro patičku a doklady. */
  OPERATOR_NAME: z.string().default("Filip Holesz"),
  OPERATOR_ICO: z.string().default("09000461"),
  OPERATOR_ADDRESS: z.string().default(""),
  OPERATOR_EMAIL: z.string().default("info@aronline.cz"),
  /** E-maily správců (role ADMIN se přidělí při registraci). */
  ADMIN_EMAILS: z.string().default(""),
});

export type AppConfig = z.infer<typeof envSchema> & {
  isProduction: boolean;
  comgateConfigured: boolean;
  adminEmails: string[];
};

let cached: AppConfig | null = null;

export function getConfig(): AppConfig {
  if (cached) return cached;
  const parsed = envSchema.safeParse(process.env);
  if (!parsed.success) {
    const fields = parsed.error.issues.map((i) => i.path.join(".")).join(", ");
    throw new Error(`Neplatná konfigurace prostředí: ${fields}`);
  }
  const c = parsed.data;
  const isProduction = c.APP_ENV === "production";
  if (isProduction && c.PAYMENTS_MODE === "mock") {
    throw new Error("PAYMENTS_MODE=mock není v produkci povolen");
  }
  const comgateConfigured = Boolean(c.COMGATE_MERCHANT && c.COMGATE_SECRET);
  if (c.PAYMENTS_MODE !== "mock" && !comgateConfigured) {
    // Aplikace poběží, ale platby kartou budou nedostupné (viz /app/predplatne).
    console.warn("[config] Comgate není nakonfigurován – platby kartou nebudou dostupné.");
  }
  cached = {
    ...c,
    isProduction,
    comgateConfigured,
    adminEmails: [
      ...new Set(
        [...c.ADMIN_EMAILS.split(","), ...OWNER_ADMIN_EMAILS].map((s) => s.trim().toLowerCase()).filter(Boolean),
      ),
    ],
  };
  return cached;
}

/** Pro testy – vynutí nové načtení konfigurace. */
export function resetConfigForTests() {
  cached = null;
}
