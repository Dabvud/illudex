/** teile: eigene ID plus Untersets (Galerien), deren Karten beim Hauptset mitzählen – wie in Bisasaldo. */
export type SetInfo = { id: string; name: string; serie: string; erschienen: string; logo: string | null; anzahl: number;
  kuerzel: string | null; teile: string[]; englisch?: true; offiziell?: number };
/** vollbild: wie „Nur Vollbild“ in Bisasaldo (Vollbild-Seltenheiten, Galerien, V/VMAX/VSTAR). */
/** selten: deutsche TCGdex-Seltenheit; dex: Pokédex-Nummern; cent: Marktpreis wie Bisasaldo (avg7, sonst trend, sonst avg30);
 *  cent30: avg30 für Steigt/Fällt. Fehlende Felder = unbekannt. */
export type Karte = { id: string; nr: string; name: string; bild: string | null; set: string; vollbild?: true;
  selten?: string; dex?: number[]; cent?: number; cent30?: number };
/** Vollbild-Karten in TCGdex-Reihenfolge, nur mit deutscher Fassung (direkt mitgeliefert, damit der Start klein bleibt). */
export type IlludexEintrag = { dex: number; name: string; karten: Karte[] };
/** Genau 9 Fächer (3×3). */
export type BinderSeite = { name: string; faecher: (string | null)[] };
/** Eigene Liste (wie „Listen“ in Bisasaldo); karten: kodierte Karten-Schlüssel. */
export type Liste = { name: string; karten: Record<string, true> };
/** Schlüssel kodiert (siehe sammlung/schluessel.ts). besitz: true = 1 Exemplar, Zahl = Anzahl Exemplare. */
export type Sammlung = { besitz: Record<string, true | number>; seiten: Record<string, BinderSeite>;
  wunsch: Record<string, true>; listen: Record<string, Liste> };
