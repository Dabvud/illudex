import type { Karte } from "../typen";
import type { Speicher } from "../sammlung/speicher";
import type { useSammlung } from "../sammlung/useSammlung";

/** Was jede Ansicht (Illudex, Sets, Binder) von der App bekommt. */
export type AnsichtProps = {
  name: string;
  speicher: Speicher;
  s: ReturnType<typeof useSammlung>;
  /** Kartendialog; liste = sichtbare Karten in angezeigter Reihenfolge zum Blättern ‹ › */
  oeffnen: (k: Karte, liste?: Karte[]) => void;
};
