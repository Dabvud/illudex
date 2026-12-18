import { Skelett } from "./Skelett";
﻿import { useEffect, useMemo, useState } from "react";
import type { Karte, SetInfo } from "../typen";
import type { TrainerEintrag } from "../../scripts/katalog";
import { ladeAlle, ladeJson } from "../daten/laden";
import { sucheKarten, suchtext, vorschlaege } from "../daten/suche";
import namen from "../daten/pokemon_namen.json";
import { form, formen } from "../daten/form";
import { useOrt } from "../ort";
import { KartenRaster } from "./KartenRaster";
import type { AnsichtProps } from "./props";

const pokemon = namen.map((name, i) => ({ name, dex: i + 1, text: suchtext(name) }));
type Daten = { alle: Karte[]; sets: SetInfo[]; trainer: TrainerEintrag[]; themen: TrainerEintrag[] };
type Tipp = { gruppe: string; text: string; ziel: Record<string, string> };

function tippsFuer(d: Daten, q: string) {
  const passt = (e: { name: string }) => suchtext(e.name).includes(q);
  const tipps: Tipp[] = [
    ...pokemon.filter(p => p.text.startsWith(q)).sort((a,b) => a.name.length - b.name.length).slice(0, 5)
      .map(p => ({ gruppe: "Pokémon", text: p.name, ziel: { q: p.name } })),
    ...d.trainer.filter(passt).sort((a,b) => Number(suchtext(b.name) === q) - Number(suchtext(a.name) === q)).slice(0, 5).map(t => ({ gruppe: "Trainer", text: t.name, ziel: { m: "trainer", trainer: t.schluessel } })),
    ...d.themen.filter(passt).map(t => ({ gruppe: "Themen", text: t.name, ziel: { m: "themen", thema: t.schluessel } })),
    ...d.sets.filter(s => passt(s) || suchtext(s.kuerzel ?? "").startsWith(q)).slice(0, 3)
      .map(s => ({ gruppe: "Sets", text: [s.kuerzel, s.name].filter(Boolean).join(" – "), ziel: { m: "sets", set: s.id } })),
    ...vorschlaege(d.alle, [], q).map(t => ({ gruppe: "Karten", text: t.text, ziel: { q: t.wert } })),
  ];
  return tipps.sort((a,b) => Number(suchtext(b.text) === q) - Number(suchtext(a.text) === q));
}

const leer = { set: null, trainer: null, thema: null, dex: null, form: null, filter: null, karte: null };

export function KartenSuche({ s, oeffnen, children }: React.PropsWithChildren<AnsichtProps>) {
  const [{ q = "", form: art }, gehe] = useOrt();
  const frage = suchtext(q.trim());
  const [daten, setDaten] = useState<Daten>();
  const [fehler, setFehler] = useState(false);
  const [offen, zeige] = useState(false);
  const [aktiv, markiere] = useState(-1);
  const [enter, setEnter] = useState(false);
  const braucht = !!frage;
  useEffect(() => {
    if (!braucht || daten || fehler) return;
    Promise.all([ladeAlle(), ladeJson<SetInfo[]>("sets.json"), ladeJson<TrainerEintrag[]>("trainer.json"),
      ladeJson<TrainerEintrag[]>("themen.json")])
      .then(([alle, sets, trainer, themen]) => setDaten({ alle, sets, trainer, themen }), () => setFehler(true));
  }, [braucht, daten, fehler]);

  const tipps = useMemo(() => daten && frage ? tippsFuer(daten, frage) : [], [daten, frage]);
  const sichtbar = offen && tipps.length > 0;
  useEffect(() => {
    if (!enter || !daten) return;
    setEnter(false);
    zeige(false);
    const tipp = tipps[aktiv] ?? tipps.find(t => suchtext(t.text) === frage);
    if (tipp) gehe({ ...leer, q: null, ...tipp.ziel });
    markiere(-1);
  }, [enter, daten, tipps, aktiv, frage, gehe]);

  const ergebnis = useMemo(() => {
    if (!daten || frage.length < 2) return;
    const p = pokemon.find(p => p.text === frage);
    const passt = (k: Karte) => !art || art === "alle" || form(k.name) === art;
    if (p) return { treffer: daten.alle.filter(k => k.dex?.includes(p.dex) && passt(k)), mehr: false };
    return sucheKarten(daten.alle, daten.sets, frage, passt);
  }, [daten, frage, art]);

  return <section className="suche">
    <div className="katalog-eingabe">
      <label className="suche-feld">Karten suchen
        <input type="search" enterKeyHint="search" autoComplete="off" autoCapitalize="none" autoCorrect="off" spellCheck={false}
          role="combobox" placeholder="Name oder Set + Nummer, z. B. MEW 199"
          aria-expanded={sichtbar} aria-controls="suche-vorschlaege" aria-autocomplete="list"
          aria-activedescendant={sichtbar && tipps[aktiv] ? "tipp-" + aktiv : undefined}
          value={q} onFocus={() => zeige(true)} onBlur={() => zeige(false)}
          onChange={e => {
            gehe({ form: null, karte: null, q: e.target.value || null }, !!q);
            setFehler(false); setEnter(false); markiere(-1); zeige(true);
          }}
          onKeyDown={e => {
            if (e.key === "Escape") { e.preventDefault(); zeige(false); markiere(-1); setEnter(false); }
            if (e.key === "Enter" && frage) { e.preventDefault(); setEnter(true); }
            if (tipps.length && (e.key === "ArrowDown" || e.key === "ArrowUp")) {
              e.preventDefault(); zeige(true);
              const i = e.key === "ArrowDown" ? (aktiv + 1) % tipps.length : (aktiv <= 0 ? tipps.length : aktiv) - 1;
              markiere(i);
              requestAnimationFrame(() => document.getElementById("tipp-" + i)?.scrollIntoView?.({ block: "nearest" }));
            }
          }} />
      </label>
      <div id="suche-vorschlaege" role="listbox" aria-label="Vorschläge" hidden={!sichtbar}>
        {tipps.map((t, i) => <div key={i} id={"tipp-" + i} role="option" aria-selected={aktiv === i}
          onMouseDown={e => e.preventDefault()} onClick={() => { markiere(i); setEnter(true); }}>
          <small>{t.gruppe}</small> {t.text}
        </div>)}
      </div>
    </div>
    {children}
    {braucht && (fehler ? <p role="alert">Suche gerade nicht verfügbar. <button onClick={() => setFehler(false)}>Nochmal</button></p>
      : frage.length < 2 ? <p className="leise">Mindestens 2 Zeichen eingeben</p>
      : !daten ? <Skelett />
      : ergebnis && <>
        <div className="katalog-filter" role="group" aria-label="Form">
          {formen.map(f => <button key={f} aria-pressed={(art ?? "alle") === f.toLowerCase()}
            onClick={() => gehe({ form: f === "Alle" ? null : f.toLowerCase() })}>{f}</button>)}
        </div>
        {!ergebnis.treffer.length ? <p>Keine passende Karte. <button onClick={() => gehe({ q: null, form: null }, true)}>Suche löschen</button></p>
          : <KartenRaster key={frage} karten={ergebnis.treffer} besitz={s.hat} umschalten={s.umschalten} wunsch={s.wunsch} umschaltenWunsch={s.umschaltenWunsch} anzahl={s.anzahl}
          standard={{ art: "datum", auf: false }} oeffnen={oeffnen} />}
        {ergebnis.mehr && <p className="leise suche-mehr">Mehr als 200 Treffer – genauer suchen</p>}
      </>)}
  </section>;
}
