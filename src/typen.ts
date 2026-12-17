/** teile: eigene ID plus Untersets (Galerien), deren Karten beim Hauptset mitzählen – wie in Bisasaldo. */
export type SetInfo = { id: string; name: string; serie: string; erschienen: string; logo: string | null; anzahl: number;
  kuerzel: string | null; teile: string[]; englisch?: true };
export type Karte = { id: string; nr: string; name: string; bild: string | null; set: string };
/** Vollbild-Karten in TCGdex-Reihenfolge, nur mit deutscher Fassung (direkt mitgeliefert, damit der Start klein bleibt). */
export type IlludexEintrag = { dex: number; name: string; karten: Karte[] };
/** Genau 9 Fächer (3×3). */
export type BinderSeite = { name: string; faecher: (string | null)[] };
/** Schlüssel kodiert (siehe sammlung/schluessel.ts). */
export type Sammlung = { besitz: Record<string, true>; seiten: Record<string, BinderSeite> };
