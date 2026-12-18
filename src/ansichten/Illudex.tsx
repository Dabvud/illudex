import { useEffect, useMemo, useRef, useState } from "react";
import type { IlludexEintrag, Karte, SetInfo } from "../typen";
import { bildGross, bildKlein, ladeAlle, ladeJson } from "../daten/laden";
import { euro, preis, usePreisStand } from "../daten/preise";
import { GENERATIONEN, dexText, inGen, kartenText, suchtext } from "../daten/reihe";
import { kartenSchluessel } from "../sammlung/schluessel";
import { tiefe, useOrt } from "../ort";
import type { AnsichtProps } from "./props";
import "../stil/pokedex.css";
import { KartenAktionen } from "./KartenAktionen";
import namen from "../daten/pokemon_namen.json" with { type: "json" };

const FILTER = ["Alle", "Fehlende", "Eigene"] as const;
const BASIS_KEY = "illudex.basis", BUDGET_KEY = "illudex.budget";
export const gen = (dex: number) => GENERATIONEN.findIndex(([, bis]) => dex <= bis) + 1;
type S = AnsichtProps["s"];

/** Ohne bekannten Preis ans Ende. */
const preisOder = (k: Karte, sonst: number) => preis(k) ?? sonst;
const guenstigste = (karten: Karte[]) =>
  karten.filter(k => preis(k) !== undefined).sort((a, b) => preis(a)! - preis(b)!)[0];
/** „12,50“ → 1250; null = ungültig. */
const centAus = (text: string) => {
  const t = text.trim().replace(/\s|€/g, "").replace(/\.(?=\d{3}(\D|$))/g, "").replace(",", ".");
  const wert = Number(t);
  return t !== "" && Number.isFinite(wert) && wert >= 0 ? Math.round(wert * 100) : null;
};

/** Kartenkacheln mit Preis und ♡ (Illudex-Pokémon, Wunschliste). Tippen schaltet Besitz, Lupe öffnet den Dialog. */
export function Kacheln({ karten, s, oeffnen, gross = false, herz }: {
  karten: Karte[]; s: S; oeffnen: AnsichtProps["oeffnen"]; gross?: boolean; herz: (k: Karte) => boolean;
}) {
  // Set-Kürzel (z. B. MEW) neben der Nummer, damit gleiche Namen unterscheidbar sind
  const [kurz, setKurz] = useState<Map<string, string>>(new Map());
  useEffect(() => {
    ladeJson<SetInfo[]>("sets.json").then(l => setKurz(new Map(l.flatMap(s => (s.teile ?? [s.id]).map(t => [t, s.kuerzel ?? ""] as const)))), () => {});
  }, []);
  return (
    <ul className={"raster" + (gross ? " illu-gross" : "")}>
      {karten.map(k => {
        const bild = gross ? bildGross(k) : bildKlein(k);
        const meins = s.hat(k.id), gewuenscht = s.wunsch(k.id), p = preis(k);
        return (
          <li key={k.id} className={"karte" + (meins ? " besitz" : "")}>
            {/* Tippen öffnet die Karte (Märkte, Limitless …); Besitz und Wunsch über die Knöpfe darunter */}
            <button type="button" className="karte-knopf"
                    aria-label={`${k.name} ${k.nr}${meins ? ", im Besitz" : ""} ansehen`} onClick={() => oeffnen(k, karten)}>
              {bild ? <img src={bild} alt="" loading="lazy" /> : <span className="ohne-bild">Kein Bild</span>}
              {meins && <span className="haken" aria-hidden>✓</span>}
            </button>
            <div className="karte-zeile">
              <span className="karte-name">{k.name} <small>{kurz.get(k.set) ? kurz.get(k.set) + " " : ""}{k.nr}</small></span>
            </div>
            <KartenAktionen k={k} meins={meins} umschalten={s.umschalten} gewuenscht={gewuenscht}
              umschaltenWunsch={herz(k) || gewuenscht ? s.umschaltenWunsch : undefined} />
            <span className="karte-preis leise">{meins ? (p === undefined ? "Preis unbekannt" : "~" + euro(p)) : "fehlt" + (p === undefined ? "" : " · ~" + euro(p))}</span>
          </li>
        );
      })}
    </ul>
  );
}

export function Illudex({ s, oeffnen }: AnsichtProps) {
  usePreisStand();
  const [ort, setzeOrt] = useOrt();
  const [eintraege, setEintraege] = useState<IlludexEintrag[] | null>(null);
  const [fehler, setFehler] = useState(false);
  const [versuch, setVersuch] = useState(0);
  const [text, setText] = useState("");
  const [filter, setFilter] = useState<(typeof FILTER)[number]>("Alle");
  // Bulk (normale Karten für Pokémon ohne Vollbild) ist an, bis man es ausschaltet
  const [basis, setBasis] = useState(() => localStorage.getItem(BASIS_KEY) !== "0");
  const [alle, setAlle] = useState<Karte[] | null>(null);
  const [bulk, setBulk] = useState<{ dex: number; karten: Karte[] }[] | null>(null);
  const [panel, setPanel] = useState<"alle" | "budget" | null>(null);
  const [budgetText, setBudgetText] = useState(() => localStorage.getItem(BUDGET_KEY) ?? "");
  const [abgewaehlt, setAbgewaehlt] = useState(new Set<number>());
  const [nurFehlendeDetail, setNurFehlendeDetail] = useState(false);
  const generation = Number(ort.gen) || 0;
  const dex = Number(ort.dex) || null;
  // Nur sichtbare Felder bauen (alle 1025 auf einmal kosteten am Handy Sekunden Layout); beim Scrollen nachladen
  const SCHRITT = 36;
  const [limit, setLimit] = useState(SCHRITT);
  const waechter = useRef<HTMLLIElement>(null);
  useEffect(() => { setLimit(SCHRITT); }, [generation, filter, text]);
  useEffect(() => {
    if (!waechter.current || typeof IntersectionObserver === "undefined") return;
    const o = new IntersectionObserver(([e]) => { if (e.isIntersecting) setLimit(n => n + SCHRITT * 2); }, { rootMargin: "800px" });
    o.observe(waechter.current);
    return () => o.disconnect();
  });

  useEffect(() => {
    setFehler(false);
    ladeJson<IlludexEintrag[]>("illudex.json").then(setEintraege, () => setFehler(true));
  }, [versuch]);
  // Normale Karten erst laden, wenn der Schalter an ist (suche.json ist groß)
  const [alleFehler, setAlleFehler] = useState(false);
  useEffect(() => { if (basis && !bulk) ladeJson<{ dex: number; karten: Karte[] }[]>("bulk.json").then(setBulk, () => {}); }, [basis, bulk]);
  useEffect(() => {
    if (!(basis || dex) || alle || alleFehler) return;
    // In der Übersicht braucht es die Suche nur für Zusatz-Zähler: erst nach den ersten Bildern holen
    const t = setTimeout(() => ladeAlle().then(setAlle, () => { setAlleFehler(true); s.setFehler("Normale Karten konnten nicht geladen werden"); }), dex ? 0 : 1500);
    return () => clearTimeout(t);
  }, [basis, dex, alle, alleFehler, s]);
  // Zurück aus einem Pokémon: dort weiter, wo es in der Liste steht
  const [zuletzt, setZuletzt] = useState<number | null>(null);
  useEffect(() => {
    if (dex) { setZuletzt(dex); document.documentElement.scrollTop = 0; }
    else if (zuletzt) document.querySelector(`[data-dex="${zuletzt}"]`)?.scrollIntoView?.({ block: "center" });
  }, [dex]); // eslint-disable-line react-hooks/exhaustive-deps

  // Mit Bulk: Pokémon ohne jede Vollbild-Karte bekommen ein Feld mit ihren normalen Karten (Bisasaldo: „nur normale Karten“)
  const liste = useMemo<(IlludexEintrag & { bulk?: true })[]>(() => {
    if (!eintraege || !basis || !(bulk || alle)) return eintraege ?? [];
    const da = new Set(eintraege.map(e => e.dex)), m = new Map<number, Karte[]>(bulk?.map(b => [b.dex, b.karten]));
    // Ersatz, falls bulk.json fehlt: aus allen Karten ableiten
    if (!bulk) for (const k of alle!) for (const d of k.dex ?? []) if (!da.has(d) && d <= namen.length) m.set(d, [...(m.get(d) ?? []), k]);
    return [...eintraege, ...[...m].map(([d, karten]) => ({ dex: d, name: namen[d - 1], karten, bulk: true as const }))]
      .sort((a, b) => a.dex - b.dex);
  }, [eintraege, basis, alle, bulk]);
  const zeilen = useMemo(() => liste.map(e => {
    const eigene = e.karten.filter(k => s.hat(k.id));
    const ab = eigene.length ? undefined : guenstigste(e.karten);
    return { e, eigene, ab, titel: [...eigene].sort((a, b) => preisOder(b, -1) - preisOder(a, -1))[0] };
  }), [liste, s]);
  // Eigene normale Karten je Pokémon (nicht schon als Vollbild im Illudex), wertvollste vorn
  const normale = useMemo(() => {
    const m = new Map<number, Karte[]>();
    if (!basis || !alle || !eintraege) return m;
    const vollbild = new Set(eintraege.flatMap(e => e.karten.map(k => k.id)));
    for (const k of alle) if (k.dex && !vollbild.has(k.id) && s.hat(k.id))
      for (const d of k.dex) m.set(d, [...(m.get(d) ?? []), k]);
    for (const l of m.values()) l.sort((a, b) => preisOder(b, -1) - preisOder(a, -1));
    return m;
  }, [basis, alle, eintraege, s]);

  if (fehler) return <p className="fehler">Illudex konnte nicht geladen werden. <button onClick={() => setVersuch(v => v + 1)}>Nochmal</button></p>;
  // Mit Bulk erst zeigen, wenn alles da ist – sonst sortieren sich Felder unter dem Finger neu ein
  if (!eintraege || (basis && !bulk && !alle && !alleFehler)) return (
    <ul className="illu-raster" aria-busy="true" aria-label="Illudex lädt">
      {Array.from({ length: 9 }, (_, i) => <li key={i} className="illu-feld skelett" />)}
    </ul>
  );

  const gewaehlt = dex === null ? undefined : liste.find(e => e.dex === dex);
  if (gewaehlt) {
    const n = gewaehlt.karten.filter(k => s.hat(k.id)).length;
    // eigene zuerst (wertvollste vorn), dann fehlende günstigste zuerst, ohne Preis ans Ende
    const karten = [...gewaehlt.karten].sort((a, b) => Number(s.hat(b.id)) - Number(s.hat(a.id))
      || (s.hat(a.id) ? preisOder(b, -1) - preisOder(a, -1) : preisOder(a, Infinity) - preisOder(b, Infinity)));
    const summe = (l: Karte[]) => l.reduce((x, k) => x + (preis(k) ?? 0) * Math.max(1, s.anzahl(k.id)), 0);
    const fehlt = karten.filter(k => !s.hat(k.id));
    // Alle übrigen Karten des Pokémon (keine Vollbilder), gleiche Reihenfolge
    const vollbildIds = new Set(gewaehlt.karten.map(k => k.id));
    const weitere = (alle ?? []).filter(k => k.dex?.includes(gewaehlt.dex) && !vollbildIds.has(k.id))
      .sort((a, b) => Number(s.hat(b.id)) - Number(s.hat(a.id)) || preisOder(b, -1) - preisOder(a, -1));
    return (
      <section>
        <div className="illu-kopf">
          <button type="button" onClick={() => (tiefe() ? history.back() : setzeOrt({ dex: null }))}>← Zurück zum Illudex</button>
          <h2>{dexText(gewaehlt.dex)} {gewaehlt.name}</h2>
          <span className="leise">{n}/{gewaehlt.karten.length} {gewaehlt.bulk ? "Karten" : "Vollbilder"}</span>
          <button type="button" onClick={() => setzeOrt({ r: "katalog", m: "pokedex", dex: String(gewaehlt.dex), reihe: null })}>Im Katalog zeigen</button>
        </div>
        <p className="leise">Wert ~{euro(summe(karten.filter(k => s.hat(k.id))))}
          {fehlt.some(k => preis(k) !== undefined) && ` · fehlt noch ~${euro(fehlt.reduce((x, k) => x + (preis(k) ?? 0), 0))}`}</p>
        {/* Sammelaufgabe: nur zeigen, was noch fehlt */}
        <button type="button" aria-pressed={nurFehlendeDetail} onClick={() => setNurFehlendeDetail(v => !v)}>
          Nur fehlende ({fehlt.length + weitere.filter(k => !s.hat(k.id)).length})</button>
        <h3>{gewaehlt.bulk ? "Keine Vollbild-Karte – normale Karten" : "Vollbilder"} ({nurFehlendeDetail ? `${fehlt.length} fehlen` : karten.length})</h3>
        <Kacheln karten={nurFehlendeDetail ? fehlt : karten} s={s} oeffnen={oeffnen} gross herz={k => !s.hat(k.id)} />
        {!gewaehlt.bulk && <><h3>Weitere Karten {alle ? `(${weitere.filter(k => s.hat(k.id)).length}/${weitere.length})` : ""}</h3>
        {alle ? <Kacheln karten={nurFehlendeDetail ? weitere.filter(k => !s.hat(k.id)) : weitere} s={s} oeffnen={oeffnen} herz={k => !s.hat(k.id)} /> : <p className="leise">Karten laden …</p>}</>}
      </section>
    );
  }

  const inGeneration = zeilen.filter(z => inGen(z.e.dex, generation));
  const q = suchtext(text);
  const sichtbar = inGeneration.filter(({ e, eigene }) =>
    (!q || suchtext(e.name).includes(q) || String(e.dex) === q.replace(/^#0*/, ""))
    && (filter === "Alle" || (filter === "Eigene") === eigene.length > 0));
  const besitz = inGeneration.filter(z => z.eigene.length);
  // Zählung „x/y Pokémon“ wie die Sammlung-Kachel: mit Bulk zählt auch eine eigene normale Karte
  const hatEine = (z: (typeof zeilen)[number]) => z.eigene.length > 0 || (basis && (normale.get(z.e.dex)?.length ?? 0) > 0);
  const eigeneKarten = new Map(besitz.flatMap(z => z.eigene).map(k => [k.id, k]));
  const wert = [...eigeneKarten.values()].reduce((x, k) => x + (preis(k) ?? 0) * Math.max(1, s.anzahl(k.id)), 0);
  const fehlend = inGeneration.filter(z => !hatEine(z)); // gleiche Regel wie die Zählung oben
  const mitPreis = fehlend.filter(z => z.ab);
  const wunschIds = [...new Set(mitPreis.map(z => z.ab!.id))];
  const kandidaten = [...mitPreis].sort((a, b) => preis(a.ab!)! - preis(b.ab!)! || a.e.dex - b.e.dex);
  const budget = centAus(budgetText);
  // Günstigste zuerst, solange das Budget reicht (zu teure überspringen, wie Bisasaldo); Haken lassen sich abwählen
  // Abgewählte zählen nicht; dieselbe Karte für zwei Pokémon (z. B. Tag-Team) nur einmal bezahlen
  let rest = budget ?? 0;
  const gekauft = new Set<string>();
  const auswahl = budget === null ? [] : kandidaten.filter(z => {
    if (abgewaehlt.has(z.e.dex)) return false;
    if (gekauft.has(z.ab!.id)) return true;
    if (preis(z.ab!)! > rest) return false;
    rest -= preis(z.ab!)!; gekauft.add(z.ab!.id);
    return true;
  });
  const auswahlSumme = [...new Map(auswahl.map(z => [z.ab!.id, preis(z.ab!)!])).values()].reduce((x, p) => x + p, 0);
  const wuenschen = (ids: string[]) => { for (const id of ids) if (!s.wunsch(id)) s.setze(["wunsch", kartenSchluessel(id)], true); setPanel(null); };
  const genText = (i: number) => {
    const g = zeilen.filter(z => inGen(z.e.dex, i));
    return ` · ${g.filter(hatEine).length}/${g.length}`;
  };

  return (
    <section>
      <div className="illu-leiste">
        <input type="search" enterKeyHint="search" autoComplete="off" autoCapitalize="none" autoCorrect="off" spellCheck={false} placeholder="Pokémon oder Nummer" aria-label="Pokémon suchen" value={text} onChange={e => setText(e.target.value)} />
        <div role="group" aria-label="Filter">
          {FILTER.map(f => <button key={f} type="button" aria-pressed={f === filter} onClick={() => setFilter(f)}>{f}</button>)}
        </div>
        <select aria-label="Generation" value={generation} onChange={e => setzeOrt({ gen: e.target.value === "0" ? null : e.target.value })}>
          <option value={0}>Alle{genText(0)}</option>
          {GENERATIONEN.map(([von, bis], i) => <option key={i} value={i + 1}>Gen {i + 1} ({von}–{bis}){genText(i + 1)}</option>)}
        </select>
        <label><input type="checkbox" checked={basis}
          onChange={e => { setBasis(e.target.checked); localStorage.setItem(BASIS_KEY, e.target.checked ? "1" : "0"); }} /> Bulk zeigen (Pokémon ohne Vollbild mit normaler Karte)</label>
      </div>
      <p className="illu-werte" aria-live="polite">{inGeneration.filter(hatEine).length}/{inGeneration.length} Pokémon · {kartenText(eigeneKarten.size)} · Wert ~{euro(wert)}</p>
      <div className="illu-aktionen">
        <span className="leise">Fehlen {fehlend.length} · günstigst zusammen ~{euro([...new Map(mitPreis.map(z => [z.ab!.id, preis(z.ab!)!])).values()].reduce((x, p) => x + p, 0))}
          {fehlend.length > mitPreis.length && ` · ${fehlend.length - mitPreis.length} ohne Preis`}</span>
        {wunschIds.length > 0 && <button type="button" onClick={() => setPanel(p => (p === "alle" ? null : "alle"))}>
          Alle fehlenden{generation ? " dieser Generation" : ""} wünschen ({wunschIds.length})</button>}
        <button type="button" disabled={!kandidaten.length} onClick={() => { setAbgewaehlt(new Set()); setPanel(p => (p === "budget" ? null : "budget")); }}>
          Mit Budget vervollständigen</button>
      </div>
      {panel === "alle" && (
        <div className="illu-panel" role="group" aria-label="Fehlende Karten wünschen?">
          <p>{kartenText(wunschIds.length)} für fehlende Pokémon {generation ? "aus Generation " + generation : "aller Generationen"} auf
            die Wunschliste setzen? Bestehende Wünsche bleiben erhalten.</p>
          <div className="zeile"><button type="button" onClick={() => setPanel(null)}>Abbrechen</button>
            <button type="button" onClick={() => wuenschen(wunschIds)}>Auf die Wunschliste</button></div>
        </div>
      )}
      {panel === "budget" && (
        <div className="illu-panel" role="group" aria-label="Mit Budget vervollständigen">
          <label>Budget in € <input type="text" inputMode="decimal" autoComplete="off" value={budgetText} aria-invalid={budget === null && budgetText.trim() !== ""}
            onChange={e => { setBudgetText(e.target.value); setAbgewaehlt(new Set()); localStorage.setItem(BUDGET_KEY, e.target.value); }} /></label>
          {budget === null ? <p className={budgetText.trim() ? "negativ" : "leise"}>{budgetText.trim() ? "Bitte ein gültiges Budget ab 0 € eingeben." : "Budget eingeben – die günstigsten fehlenden Pokémon werden vorgeschlagen."}</p>
            : <p aria-live="polite">{auswahl.length} Pokémon für {euro(auswahlSumme)} (Budget {euro(budget)})</p>}
          <div className="illu-budget-liste" role="group" aria-label="Fehlende Pokémon, günstigste zuerst">
            {kandidaten.map(z => {
              const an = auswahl.includes(z);
              const moeglich = an || abgewaehlt.has(z.e.dex);
              return (
                <label key={z.e.dex} className={an ? "" : "aus"}>
                  <input type="checkbox" checked={an} disabled={!moeglich}
                    onChange={() => setAbgewaehlt(a => { const n = new Set(a); if (n.has(z.e.dex)) n.delete(z.e.dex); else n.add(z.e.dex); return n; })} />
                  <span>{dexText(z.e.dex)} {z.e.name}{s.wunsch(z.ab!.id) && " ♥"}</span>
                  <span className="illu-budget-preis">{euro(preis(z.ab!))}</span>
                </label>
              );
            })}
          </div>
          <div className="zeile"><button type="button" onClick={() => setPanel(null)}>Abbrechen</button>
            <button type="button" disabled={!auswahl.length} onClick={() => wuenschen([...new Set(auswahl.map(z => z.ab!.id))])}>
              Auf die Wunschliste ({auswahl.length})</button></div>
        </div>
      )}
      <ul className="illu-raster">
        {sichtbar.slice(0, Math.max(limit, zuletzt ? sichtbar.findIndex(z => z.e.dex === zuletzt) + SCHRITT : 0)).map(({ e, eigene, ab, titel }) => {
          const bulk = "bulk" in e;
          const normal = eigene.length || bulk ? undefined : normale.get(e.dex)?.[0];
          const bildKarte = titel ?? normal ?? e.karten[0];
          const bild = bildKarte && bildKlein(bildKarte);
          const zusatz = bulk ? 0 : normale.get(e.dex)?.length ?? 0; // Bulk-Felder zählen ihre normalen Karten schon in eigene
          const preisZeile = eigene.length ? "" : ab ? (normal ? "Vollbild ab ~" : "fehlt · ab ~") + euro(preis(ab)) : normal ? "" : "fehlt";
          const bulkText = bulk ? "nur Bulk" : "";
          return (
            <li key={e.dex} data-dex={e.dex} className={"illu-feld" + (eigene.length ? " besitz" : normal ? " normal" : "") + (bulk ? " bulk" : "")}>
              <button type="button" onClick={() => setzeOrt({ dex: String(e.dex) })}
                      aria-label={`#${e.dex} ${e.name}${eigene.length ? ", im Besitz" : normal ? ", normale Karte vorhanden" : ""}`}>
                {bild ? <img src={bild} alt="" loading="lazy" /> : <span className="ohne-bild">{e.name}</span>}
                <span className="illu-name"><small>{dexText(e.dex)}</small> {e.name}</span>
                <small className="illu-info">{eigene.length}/{e.karten.length}{zusatz ? ` · ${kartenText(eigene.length + zusatz)}` : ""}</small>
                {bulkText && <small className="normale-karte">{bulkText}</small>}
                {normal && <small className="normale-karte">{normal.bild?.includes("/en/") ? "nur auf Englisch" : "normale Karte"}</small>}
                {preisZeile && <small className="illu-info">{preisZeile}</small>}
              </button>
              {ab && <button type="button" className="illu-herz" aria-pressed={s.wunsch(ab.id)}
                aria-label={`Günstigste Karte (~${euro(preis(ab))}) auf die Wunschliste`} title={`Günstigste Karte (~${euro(preis(ab))}) auf die Wunschliste`}
                onClick={() => s.umschaltenWunsch(ab.id)}>{s.wunsch(ab.id) ? "♥" : "♡"}</button>}
            </li>
          );
        })}
      </ul>
      {!sichtbar.length && <p className="leise">Nichts gefunden.</p>}
      {sichtbar.length > limit && <ul className="illu-raster"><li ref={waechter} className="illu-feld skelett" aria-hidden="true" /></ul>}
    </section>
  );
}
