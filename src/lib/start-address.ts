/** Předání adresy z úvodní stránky do průvodce (sessionStorage – adresa se nedostane do URL ani do logů). */
const KEY = "aronline:start";

export interface StartAddress {
  projectId: string;
  text: string;
  magicKey: string;
}

export function saveStartAddress(a: StartAddress) {
  try {
    sessionStorage.setItem(KEY, JSON.stringify(a));
  } catch {
    /* úložiště nedostupné – adresa se v průvodci zadá znovu */
  }
}

/** Vrátí a smaže adresu určenou pro daný projekt. */
export function takeStartAddress(projectId: string): StartAddress | null {
  try {
    const a = JSON.parse(sessionStorage.getItem(KEY) ?? "null") as StartAddress | null;
    if (a?.projectId !== projectId) return null;
    sessionStorage.removeItem(KEY);
    return a;
  } catch {
    return null;
  }
}
