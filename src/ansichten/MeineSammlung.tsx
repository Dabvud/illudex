import { Skelett } from "./Skelett";
import { useEffect, useMemo, useState } from "react";
import { kategorien } from "../daten/kategorien";
import { ladeAlle, ladeJson } from "../daten/laden";
import namen from "../daten/pokemon_namen.json";
import { kartenText } from "../daten/reihe";
import { setKarten, summe } from "./sammlung/summen";
import { usePreisStand } from "../daten/preise";
import { useOrt } from "../ort";
import type { IlludexEintrag, Karte, SetInfo } from "../typen";
import { KartenRaster } from "./KartenRaster";
import type { AnsichtProps } from "./props";
import { Auswertung } from "./sammlung/Auswertung";
import "../stil/sammlung.css";

type Daten = [Karte[], SetInfo[], IlludexEintrag[]];

export function MeineSammlung(props: AnsichtProps) {
  const [daten, setDaten] = useState<Daten>();
  const [fehler, setFehler] = useState(false);
  const [versuch, setVersuch] = useState(0);
  useEffect(() => {
    setFehler(false);
    Promise.all([ladeAlle(), ladeJson<SetInfo[]>("sets.json"), ladeJson<IlludexEintrag[]>("illudex.json")])
      .then(setDaten, () => setFehler(true));
  }, [versuch]);
  if (fehler) return <p role="alert">Sammlung konnte nicht geladen werden. <button onClick={() => setVersuch(v => v + 1)}>Nochmal</button></p>;
  return <Uebersicht key={props.name} {...props} daten={daten} />;
}

function illudexStand(illudex: IlludexEintrag[], alle: Karte[], hat: (k: Karte) => boolean) {
  const gesamt = new Set(illudex.map(e => e.dex));
  const eigene = new Set(illudex.filter(e => e.karten.some(hat)).map(e => e.dex));
  if (localStorage.getItem("illudex.basis") !== "0") {
    for (const k of alle) for (const dex of k.dex ?? []) {
      if (dex < 1 || dex > namen.length) continue;
      gesamt.add(dex);
      if (hat(k)) eigene.add(dex);
    }
  }
  return eigene.size + "/" + gesamt.size;
}

const setsText = (n: number) => n + (n === 1 ? " Set" : " Sets");

function Uebersicht({ daten, s, oeffnen, name }: AnsichtProps & { daten?: Daten }) {
  const [alle, sets, illudex] = daten ?? [[], [], []];
  const [{ sa, kat }, gehe] = useOrt();
  usePreisStand();
  const key = "illudex.sammlung.pokemon." + name;
  const [zuletzt, setZuletzt] = useState<number[]>(() => {
    try {
      const ids = JSON.parse(localStorage.getItem(key) ?? "[]");
      return Array.isArray(ids) ? [...new Set<number>(ids.filter(d => Number.isInteger(d) && namen[d - 1]))] : [];
    } catch { return []; }
  });
  function merke(ids: number[]) {
    setZuletzt(ids);
    try { localStorage.setItem(key, JSON.stringify(ids)); }
    catch { s.setFehler("Meine Pokémon konnten nicht gespeichert werden."); }
  }
  function pokemon(dex: number) {
    merke([dex, ...zuletzt.filter(d => d !== dex)]);
    gehe({ sa: "pokemon", kat: String(dex) });
  }

  const gruppen = useMemo(() => [
    ...setKarten(alle, sets).map(({ set, karten }) => ({ art: "sets", id: set.id,
      name: [set.name, set.kuerzel].filter(Boolean).join(" · "), karten })),
    ...kategorien.map(k => ({ art: "kategorien", id: k.id, name: k.name, karten: alle.filter(k.passt) })),
  ], [alle, sets]);

  const hat = (k: Karte) => s.hat(k.id);
  function stand(g: typeof gruppen[number]) {
    const fehlen = g.karten.filter(k => !hat(k));
    return { ...g, fehlen, rest: summe(fehlen), anzahl: g.karten.length - fehlen.length };
  }
  const eigene = alle.filter(hat);
  const wert = summe(eigene, s.anzahl).text("~");
  const alleGruppen = gruppen.map(stand);
  const begonnen = alleGruppen.filter(g => g.anzahl);
  const master = begonnen.filter(g => g.art === "sets");
  const fast = begonnen.filter(g => g.fehlen.length).sort((a, b) =>
    a.fehlen.length - b.fehlen.length || a.rest.sortierung - b.rest.sortierung);
  const komplett = begonnen.filter(g => !g.fehlen.length);
  const offen = new Map<string, Karte>();
  if (sa === "fast") for (const g of fast) for (const k of g.fehlen) offen.set(k.id, k);
  const listen = Object.keys(s.sammlung.listen).length;
  const kacheln = [
    ["kategorien", "Kategorien", (begonnen.length - master.length) + " begonnen"],
    ["sets", "Mastersets", setsText(master.length)],
    ["illudex", "Illudex", illudexStand(illudex, alle, hat)],
    ["fast", "Fast komplett", fast.length + " offen"],
    ["listen", "Listen", listen + (listen === 1 ? " Liste" : " Listen")],
    ["auswertung", "Auswertung", wert],
  ];

  function fortschritt(g: ReturnType<typeof stand>) {
    return <>
      <strong>{g.name}</strong>
      <progress aria-label={g.name} value={g.anzahl} max={g.karten.length || 1} />
      <small>{g.anzahl}/{g.karten.length} {g.fehlen.length ? <>· noch {kartenText(g.fehlen.length)} · {g.rest.text("fehlt noch ~", true)}</> : g.anzahl > 0 && "· komplett ✓"}</small>
    </>;
  }
  function zeilen(liste: ReturnType<typeof stand>[]) {
    return liste.map(g => <article className="sa-zeile" key={g.art + g.id}>
      <div>{sa === "fast" && <small>{g.art === "sets" ? "Set" : "Kategorie"}</small>}{fortschritt(g)}</div>
      <button onClick={() => gehe({ sa: g.art, kat: g.id })}>Ansehen</button>
    </article>);
  }
  const auswahl = alleGruppen.find(g => g.art === sa && g.id === kat);
  const detail = auswahl ?? (sa === "pokemon" && namen[Number(kat) - 1]
    ? stand({ art: sa, id: kat, name: namen[Number(kat) - 1], karten: alle.filter(k => k.dex?.includes(Number(kat))) })
    : null);

  function kachel(id: string) {
    if (id === "listen") gehe({ r: "binder", b: "listen", liste: null, sa: null, kat: null });
    else if (id === "illudex") gehe({ r: id, dex: null, gen: null, sa: null, kat: null });
    else gehe({ sa: id, kat: null });
  }

  return <section className="sa">
    <h2>Meine Sammlung</h2>
    <div className="sa-felder">{kacheln.map(([id, titel, zahl]) =>
      <button key={id} aria-pressed={sa === id} onClick={() => kachel(id)}>
        <strong>{titel}</strong><small>{daten ? zahl : "…"}</small>
      </button>)}</div>
    {!daten ? <Skelett /> : detail ? <>
      <button onClick={() => gehe({ kat: null })}>← Zurück zur {sa === "sets" ? "Set" : sa === "kategorien" ? "Kategorie" : "Pokémon"}-Auswahl</button>
      <h3>{fortschritt(detail)}</h3>
      <KartenRaster key={detail.art + detail.id} karten={detail.karten} besitz={s.hat} umschalten={s.umschalten} wunsch={s.wunsch} umschaltenWunsch={s.umschaltenWunsch} anzahl={s.anzahl}
        oeffnen={oeffnen} standard={sa === "sets" ? undefined : { art: "datum", auf: false }} />
    </> : sa === "auswertung" ? <Auswertung s={s} eigene={eigene} wert={wert} oeffnen={oeffnen}
      sets={master.map(g => ({ ...g, wert: summe(g.karten.filter(hat), s.anzahl) }))} />
    : sa === "fast" ? <>
      <h3>Fast komplett</h3>
      {!begonnen.length && <p>Noch keine Gruppe begonnen. Markiere eine Karte im Katalog als vorhanden.</p>}
      {fast.length > 0 && <p>{fast.length} fast komplett · {summe([...offen.values()]).text("zusammen noch ~", true)}</p>}
      {zeilen(fast)}
      {komplett.length > 0 && <><h3>Komplett ✓</h3>{zeilen(komplett)}</>}
    </> : sa === "sets" ? <>
      <h3>Meine Sets</h3>{master.length ? zeilen(master) : "Noch keine Sets in der Sammlung. Markiere eine Karte im Katalog als vorhanden."}
    </> : sa === "kategorien" ? <>
      <h3>Meine Kategorien</h3>{zeilen(alleGruppen.filter(g => g.art === sa))}
    </> : <>
      <h3>Meine Pokémon</h3>
      <select aria-label="Pokémon auswählen" value="" onChange={e => pokemon(Number(e.target.value))}>
        <option disabled value="">Pokémon auswählen</option>
        {namen.map((n, i) => <option key={i} value={i + 1}>#{i + 1} {n}</option>)}
      </select>
      {zuletzt.map(d => <div key={d} className="sa-zeile">
        <button onClick={() => pokemon(d)}>#{d} {namen[d - 1]}</button>
        <button aria-label={namen[d - 1] + " entfernen"} onClick={() => merke(zuletzt.filter(id => id !== d))}>×</button>
      </div>)}
    </>}
    {daten && sa && !detail && <p><button onClick={() => gehe({ sa: null, kat: null })}>← Meine Sammlung</button></p>}
  </section>;
}
