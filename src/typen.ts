export type SetInfo = { id: string; name: string; serie: string; erschienen: string; logo: string | null; anzahl: number };
export type Karte = { id: string; nr: string; name: string; bild: string | null; set: string };
/** Karten-IDs in TCGdex-Reihenfolge, nur mit deutscher Fassung. */
export type IlludexEintrag = { dex: number; name: string; karten: string[] };
/** Genau 9 Fächer (3×3). */
export type BinderSeite = { name: string; faecher: (string | null)[] };
/** Schlüssel kodiert (siehe sammlung/schluessel.ts). */
export type Sammlung = { besitz: Record<string, true>; seiten: Record<string, BinderSeite> };
