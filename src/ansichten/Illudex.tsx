import { useEffect, useMemo, useState } from "react";
import type { IlludexEintrag } from "../typen";
import { bildKlein, ladeJson } from "../daten/laden";
import { KartenRaster } from "./KartenRaster";
import type { AnsichtProps } from "./props";

const FILTER = ["Alle", "Fehlende", "Eigene"] as const;
const suchtext = (t: string) => t.normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase().trim();

export function Illudex({ s, oeffnen }: AnsichtProps) {
  const [eintraege, setEintraege] = useState<IlludexEintrag[] | null>(null);
  const [fehler, setFehler] = useState(false);
  const [versuch, setVersuch] = useState(0);
  const [text, setText] = useState("");
  const [filter, setFilter] = useState<(typeof FILTER)[number]>("Alle");
  const [dex, setDex] = useState<number | null>(null);

  useEffect(() => {
    setFehler(false);
    ladeJson<IlludexEintrag[]>("illudex.json").then(setEintraege, () => setFehler(true));
  }, [versuch]);

  const eigene = useMemo(() => new Set((eintraege ?? []).filter(e => e.karten.some(k => s.hat(k.id))).map(e => e.dex)), [eintraege, s]);
  const sichtbar = useMemo(() => {
    const q = suchtext(text);
    return (eintraege ?? []).filter(e =>
      (!q || suchtext(e.name).includes(q) || String(e.dex) === q.replace(/^#/, ""))
      && (filter === "Alle" || (filter === "Eigene") === eigene.has(e.dex)));
  }, [eintraege, text, filter, eigene]);

  if (fehler) return <p className="fehler">Illudex konnte nicht geladen werden. <button onClick={() => setVersuch(v => v + 1)}>Nochmal</button></p>;
  if (!eintraege) return <p className="leise">Illudex lädt …</p>;

  const gewaehlt = dex === null ? null : eintraege.find(e => e.dex === dex);
  if (gewaehlt) {
    const n = gewaehlt.karten.filter(k => s.hat(k.id)).length;
    return (
      <section>
        <div className="illu-kopf">
          <button type="button" onClick={() => setDex(null)}>← Illudex</button>
          <h2>#{gewaehlt.dex} {gewaehlt.name}</h2>
          <span className="leise">{n}/{gewaehlt.karten.length} Vollbilder</span>
        </div>
        <KartenRaster karten={gewaehlt.karten} besitz={s.hat} umschalten={s.umschalten} oeffnen={oeffnen} />
      </section>
    );
  }

  return (
    <section>
      <div className="illu-leiste">
        <input type="search" placeholder="Pokémon oder Nummer" aria-label="Pokémon suchen" value={text} onChange={e => setText(e.target.value)} />
        <div role="group" aria-label="Filter">
          {FILTER.map(f => <button key={f} type="button" aria-pressed={f === filter} onClick={() => setFilter(f)}>{f}</button>)}
        </div>
        <span className="leise">{eigene.size} / {eintraege.length} Pokémon</span>
      </div>
      <ul className="illu-raster">
        {sichtbar.map(e => {
          const titel = e.karten.find(k => s.hat(k.id)) ?? e.karten[0];
          const bild = titel && bildKlein(titel);
          return (
            <li key={e.dex} className={"illu-feld" + (eigene.has(e.dex) ? " besitz" : "")}>
              <button type="button" onClick={() => setDex(e.dex)} aria-label={`#${e.dex} ${e.name}${eigene.has(e.dex) ? ", im Besitz" : ""}`}>
                {bild ? <img src={bild} alt="" loading="lazy" /> : <span className="ohne-bild">{e.name}</span>}
                <span className="illu-name"><small>#{e.dex}</small> {e.name}</span>
              </button>
            </li>
          );
        })}
      </ul>
      {!sichtbar.length && <p className="leise">Nichts gefunden.</p>}
    </section>
  );
}
