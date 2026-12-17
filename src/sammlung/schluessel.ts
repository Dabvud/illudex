/** Name → Firebase-Schlüssel; null, wenn nichts Brauchbares übrig bleibt. */
export function nameSchluessel(name: string): string | null {
  const s = name.trim().toLowerCase().replace(/\s+/g, "-").replace(/[^a-z0-9äöüß-]/g, "").slice(0, 30);
  return s.replace(/-/g, "") ? s : null;
}

// Firebase verbietet „.“ in Schlüsseln; Karten-IDs enthalten nie „,“.
export const kartenSchluessel = (id: string) => id.replaceAll(".", ",");
export const kartenId = (schluessel: string) => schluessel.replaceAll(",", ".");
