import type { Karte } from "../typen";
import { bildKlein } from "../daten/laden";

type Props = {
  karten: Karte[];
  besitz: (id: string) => boolean;
  umschalten: (id: string) => void;
  oeffnen?: (k: Karte) => void;
};

/** Tippen auf die Karte schaltet Besitz, die Lupe öffnet die Großansicht. */
export function KartenRaster({ karten, besitz, umschalten, oeffnen }: Props) {
  if (!karten.length) return <p className="leise">Keine Karten.</p>;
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
              {oeffnen && <button type="button" className="lupe" aria-label={`${k.name} groß ansehen`} onClick={() => oeffnen(k)}>🔍</button>}
            </div>
          </li>
        );
      })}
    </ul>
  );
}
