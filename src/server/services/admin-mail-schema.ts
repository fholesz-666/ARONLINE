import { z } from "zod";

/** Zpráva správce uživateli (předmět na jeden řádek – ochrana hlaviček e-mailu). */
export const zAdminMail = z.object({
  subject: z
    .string()
    .trim()
    .min(3, "Vyplňte předmět e-mailu.")
    .max(150)
    .refine((s) => !/[\r\n]/.test(s), "Předmět musí být na jednom řádku."),
  text: z.string().trim().min(10, "Vyplňte text e-mailu.").max(4000),
});
