import { useEffect, useMemo, useState } from "react";
import type { Karte, SetInfo } from "../typen";
import { bildKlein, ladeJson } from "../daten/laden";

export type Sortierung = { art: "nummer" | "datum"; auf: boolean };

type Props = {
  karten: Karte[];
  besitz: (id: string) => boolean;
  umschalten: (id: string) => void;
  oeffnen?: (k: Karte, liste?: Karte[]) => void;
  /** Startsortierung; wie in Bisasaldo schaltet ein zweiter Klick die Richtung um. */
  standard?: Sortierung;
};

const nummer = (a: Karte, b: Karte) => a.nr.localeCompare(b.nr, "de", { numeric: true });
const VOLLBILD_KEY = "illudex.nurVollbild";

export function sortiere(karten: Karte[], s: Sortierung, datum: Map<string, string>): Karte[] {
  const richtung = s.auf ? 1 : -1;
  const tag = (a: Karte, b: Karte) => (datum.get(a.set) ?? "").localeCompare(datum.get(b.set) ?? "");
  // Richtung nur für den Hauptschlüssel, wie in Bisasaldo (Datum ↓, innerhalb des Sets Nummer ↑)
  return [...karten].sort((a, b) => s.art === "datum" ? richtung * tag(a, b) || nummer(a, b) : richtung * nummer(a, b) || -tag(a, b));
}

/** Werkzeugleiste wie im Katalog von Bisasaldo (Nur Vollbild, Nummer ↑/↓, Datum), dann das Raster.
 *  Tippen auf die Karte schaltet Besitz, die Lupe öffnet die Großansicht. */
export function KartenRaster({ karten, besitz, umschalten, oeffnen, standard = { art: "nummer", auf: true } }: Props) {
  const [sortierung, setSortierung] = useState<Sortierung>(standard);
  const [nurVollbild, setNurVollbild] = useState(() => localStorage.getItem(VOLLBILD_KEY) === "1");
  const [datum, setDatum] = useState(new Map<string, string>());
  useEffect(() => {
    ladeJson<SetInfo[]>("sets.json").then(
      sets => setDatum(new Map(sets.flatMap(s => s.teile.map(t => [t, s.erschienen] as const)))), () => {});
  }, []);
  const sichtbar = useMemo(() => sortiere(nurVollbild ? karten.filter(k => k.vollbild) : karten, sortierung, datum),
    [karten, nurVollbild, sortierung, datum]);
  const klick = (art: Sortierung["art"]) =>
    setSortierung(s => (s.art === art ? { art, auf: !s.auf } : { art, auf: art === "nummer" }));
  const pfeil = (art: Sortierung["art"]) => (sortierung.art === art ? (sortierung.auf ? " ↑" : " ↓") : "");

  return (
    <>
      <div className="raster-werkzeuge">
        <label><input type="checkbox" checked={nurVollbild}
          onChange={e => { setNurVollbild(e.target.checked); localStorage.setItem(VOLLBILD_KEY, e.target.checked ? "1" : "0"); }} /> Nur Vollbild</label>
        <div role="group" aria-label="Sortieren">
          <button type="button" aria-pressed={sortierung.art === "nummer"} onClick={() => klick("nummer")}>Nummer{pfeil("nummer")}</button>
          <button type="button" aria-pressed={sortierung.art === "datum"} onClick={() => klick("datum")}>Datum{pfeil("datum")}</button>
        </div>
        <span className="leise">{sichtbar.length} Karten</span>
      </div>
      {!sichtbar.length ? <p className="leise">Keine Karten.</p> : <Raster karten={sichtbar} besitz={besitz} umschalten={umschalten} oeffnen={oeffnen} />}
    </>
  );
}

function Raster({ karten, besitz, umschalten, oeffnen }: Omit<Props, "standard">) {
  return (
    <ul className="raster">
      {karten.map(k => {
        const bild = bildKlein(k);
        const meins = besitz(k.id);
        return (
          <li key={k.id} className={"karte" + (meins ? " besitz" : "")}>
            <button type="button" className="karte-knopf" aria-pressed={meins}
                    aria-label={`${k.name} ${k.nr}${meins ? ", im Besitz" : ""}`} onClick={() => umschalten(k.id)}>
              {bild ? <img src={bild} alt="" loading="lazy" /> : <span className="ohne-bild">{k.name}</span>}
              {meins && <span className="haken" aria-hidden>✓</span>}
            </button>
            <div className="karte-zeile">
              <span className="karte-name">{k.name} <small>{k.nr}</small></span>
              {oeffnen && <button type="button" className="lupe" aria-label={`${k.name} groß ansehen`} onClick={() => oeffnen(k, karten)}>🔍</button>}
            </div>
          </li>
        );
      })}
    </ul>
  );
}
