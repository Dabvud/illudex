import { Skelett } from "./Skelett";
import { useEffect, useMemo, useRef, useState, type MouseEvent } from "react";
import type { Karte } from "../typen";
import { ladeAlle } from "../daten/laden";
import namen from "../daten/pokemon_namen.json";
import { GENERATIONEN, dexRang, dexText, inGen, kartenText, ladeReihe, sprite, suchtext } from "../daten/reihe";
import { tiefe, useOrt } from "../ort";
import { KartenRaster } from "./KartenRaster";
import type { AnsichtProps } from "./props";
import "../stil/pokedex.css";

const SCHRITT = 120;

// Sprite fehlt (neue Pokémon): Platz behalten, nichts Kaputtes zeigen
const ohneSprite = (e: { currentTarget: HTMLImageElement }) => { e.currentTarget.style.visibility = "hidden"; };

/** Pokédex wie im Katalog von Bisasaldo: 1–1025 mit Kartenzahl, Klick zeigt alle Karten, Strg+Klick die ganze Reihe.
 *  Ort: m=pokedex, dex, gen, reihe=1, fehlend=1, vollbild=1 („✦ Vollbilder der Reihe“). */
export function Pokedex({ s, oeffnen }: AnsichtProps) {
  const [ort, setzeOrt] = useOrt();
  const [alle, setAlle] = useState<Karte[] | null>(null);
  const [fehler, setFehler] = useState(false);
  const [versuch, setVersuch] = useState(0);
  const [text, setText] = useState("");
  const [reihe, setReihe] = useState<number[] | null>(null);
  const [nur, setNur] = useState<number | null>(null);
  const dex = Number(ort.dex) >= 1 && Number(ort.dex) <= namen.length ? Number(ort.dex) : null;
  const generation = Number(ort.gen) || 0;
  const mitReihe = ort.reihe === "1";

  useEffect(() => {
    setFehler(false);
    ladeAlle().then(setAlle, () => setFehler(true));
  }, [versuch]);
  useEffect(() => {
    setReihe(null); setNur(null);
    if (dex && mitReihe) ladeReihe(dex).then(setReihe, () => setReihe([dex])); // ohne Reihendaten: nur das Pokémon
  }, [dex, mitReihe]);
  const [limit, setLimit] = useState(SCHRITT);
  const waechter = useRef<HTMLButtonElement>(null);
  const mehr = () => setLimit(n => n + SCHRITT);
  useEffect(() => {
    if (!waechter.current || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(([eintrag]) => {
      if (eintrag.isIntersecting) mehr();
    });
    observer.observe(waechter.current);
    return () => observer.disconnect();
  }, [alle, dex, limit, generation, text, ort.fehlend]);

  const [zuletzt, setZuletzt] = useState<number | null>(null);
  useEffect(() => {
    if (dex) { setZuletzt(dex); document.documentElement.scrollTop = 0; }
    else if (alle && zuletzt) {
      document.querySelector(`[data-pokemon="${zuletzt}"]`)?.scrollIntoView?.({ block: "center" });
      setZuletzt(null);
    }
  }, [dex, alle, zuletzt]);

  const jeDex = useMemo(() => {
    const m = new Map<number, Karte[]>();
    for (const k of alle ?? []) for (const d of new Set(k.dex ?? [])) m.set(d, [...(m.get(d) ?? []), k]);
    return m;
  }, [alle]);

  if (fehler) return <p className="fehler">Pokédex konnte nicht geladen werden. <button onClick={() => setVersuch(v => v + 1)}>Nochmal</button></p>;
  if (!alle) return <Skelett />;

  const name = (d: number) => namen[d - 1] ?? `#${d}`;
  if (dex) {
    const gruppe = mitReihe ? reihe : [dex];
    const ids = new Set(nur ? [nur] : gruppe ?? []);
    const karten = [...new Map((gruppe ? [...ids] : []).flatMap(d => jeDex.get(d) ?? []).map(k => [k.id, k])).values()]
      .filter(k => ort.vollbild !== "1" || k.vollbild);
    return (
      <section>
        <div className="illu-kopf pokedex-kopf">
          <button type="button" onClick={() => tiefe() > 0 ? history.back() : setzeOrt({ dex: null, reihe: null, vollbild: null })}>← Zurück zum Pokédex</button>
          <img className="pokedex-sprite gross" src={sprite(dex)} width={72} height={72} alt="" onError={ohneSprite} />
          <h2>{name(dex)}{mitReihe ? " · Entwicklungsreihe" : ""}</h2>
          <button type="button" aria-pressed={mitReihe} onClick={() => setzeOrt({ reihe: mitReihe ? null : "1" }, true)}>
            {mitReihe ? "Nur " + name(dex) : "Ganze Entwicklungsreihe"}</button>
        </div>
        {mitReihe && !gruppe && <Skelett />}
        {gruppe && gruppe.length > 1 && (
          <div className="pokedex-chips" role="group" aria-label="Pokémon der Entwicklungsreihe filtern">
            <button type="button" className="chip" aria-pressed={nur === null} onClick={() => setNur(null)}>
              Alle ({new Set(gruppe.flatMap(d => (jeDex.get(d) ?? []).map(k => k.id))).size})</button>
            {gruppe.map(d => (
              <button key={d} type="button" className="chip" aria-pressed={nur === d} onClick={() => setNur(d)}>
                <img className="reihe-sprite" src={sprite(d)} width={24} height={24} alt="" loading="lazy" onError={ohneSprite} />
                {name(d)} ({jeDex.get(d)?.length ?? 0})</button>
            ))}
          </div>
        )}
        {gruppe && <KartenRaster anzahl={s.anzahl} key={[...ids].join()} karten={karten} besitz={s.hat} umschalten={s.umschalten} wunsch={s.wunsch} umschaltenWunsch={s.umschaltenWunsch} oeffnen={oeffnen} standard={{ art: "datum", auf: false }} />}
      </section>
    );
  }

  const pokemon = namen.map((n, i) => {
    const karten = jeDex.get(i + 1) ?? [];
    return { dex: i + 1, name: n, anzahl: karten.length, besitz: karten.filter(k => s.hat(k.id)).length };
  });
  const gruppen = [0, ...GENERATIONEN.map((_, i) => i + 1)].map(g => pokemon.filter(p => inGen(p.dex, g)));
  const stand = gruppen.map(g => ({ gesamt: g.length, besitz: g.filter(p => p.besitz > 0).length }));
  const { gesamt, besitz } = stand[generation] ?? stand[0];
  const q = suchtext(text).replace(/^#/, "");
  const liste = (gruppen[generation] ?? pokemon)
    .filter(p => (ort.fehlend !== "1" || p.besitz === 0) && (!q || suchtext(p.name).includes(q) || String(p.dex).padStart(3, "0").includes(q)))
    .sort((a, b) => dexRang(a.dex) - dexRang(b.dex));
  const position = zuletzt ? liste.findIndex(p => p.dex === zuletzt) + 1 : 0;
  if (position > limit) setLimit(Math.ceil(position / SCHRITT) * SCHRITT);
  const klick = (e: MouseEvent, d: number) => setzeOrt({ dex: String(d), reihe: e.ctrlKey || e.metaKey ? "1" : null, vollbild: null });

  return (
    <section>
      <div className="pokedex-filter">
        <label>Generation <select aria-label="Generation" value={generation} onChange={e => setzeOrt({ gen: e.target.value === "0" ? null : e.target.value }, true)}>
          {stand.map((st, i) => <option key={i} value={i}>
            {i ? `Gen ${i} (${GENERATIONEN[i - 1][0]}–${GENERATIONEN[i - 1][1]})` : "Alle"} · {st.besitz}/{st.gesamt}</option>)}
        </select></label>
        <label>Pokémon filtern <input type="search" enterKeyHint="search" autoComplete="off" autoCapitalize="none" autoCorrect="off" spellCheck={false}
          placeholder="Nummer oder Name" value={text} onChange={e => setText(e.target.value)} /></label>
        <label className="pokedex-fehlend"><input type="checkbox" checked={ort.fehlend === "1"}
          onChange={e => setzeOrt({ fehlend: e.target.checked ? "1" : null }, true)} /> Nur fehlende</label>
      </div>
      <div className="pokedex-fortschritt">
        <p id="pokedex-stand">{besitz} von {gesamt} Pokémon mit Karte ({gesamt ? Math.round(besitz / gesamt * 100) : 0} %)</p>
        <progress max={gesamt || 1} value={besitz} aria-labelledby="pokedex-stand" />
      </div>
      <p className="leise">{liste.length ? `${liste.length} Pokémon` : "Keine passenden Pokémon gefunden."}</p>
      <div className="pokedex-liste" aria-label="Pokémon im Pokédex">
        {liste.slice(0, limit).map(p => (
          <button key={p.dex} type="button" data-pokemon={p.dex} className={"pokedex-zeile" + (p.anzahl ? "" : " pokedex-leer")}
                  title="Strg+Klick: ganze Entwicklungsreihe" onClick={e => klick(e, p.dex)}>
            <img className="pokedex-sprite" src={sprite(p.dex)} width={48} height={48} loading="lazy" alt="" onError={ohneSprite} />
            <strong>{dexText(p.dex)} {p.name}</strong>
            <span className="leise">{kartenText(p.anzahl)}{p.besitz > 0 ? ` · ${p.besitz} ✓` : ""}</span>
          </button>
        ))}
      </div>
      {liste.length > limit && <button type="button" ref={waechter} onClick={mehr}>
        Mehr zeigen (noch {liste.length - limit})
      </button>}
    </section>
  );
}
