import type { Karte } from "../typen";
import type { Speicher } from "../sammlung/speicher";
import type { useSammlung } from "../sammlung/useSammlung";

/** Was jede Ansicht (Illudex, Sets, Binder) von der App bekommt. */
export type AnsichtProps = {
  name: string;
  speicher: Speicher;
  s: ReturnType<typeof useSammlung>;
  oeffnen: (k: Karte) => void; // Kartendialog
};
