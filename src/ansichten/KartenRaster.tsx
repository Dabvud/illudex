import { useEffect, useMemo, useState, type CSSProperties } from "react";
import type { Karte, SetInfo } from "../typen";
import { bildKlein, ladeJson } from "../daten/laden";
import { aktualisierePreise, euro, preis, usePreisStand } from "../daten/preise";
import { kartenText } from "../daten/reihe";
import "../stil/raster.css";
import { KartenAktionen } from "./KartenAktionen";

export type Sortierung = { art: "preis" | "nummer" | "datum"; auf: boolean };

type Props = {
  ohneFehlendeFilter?: boolean;
  setFilterZurueck?: () => void;
  karten: Karte[];
  besitz: (id: string) => boolean;
  umschalten: (id: string) => void;
  oeffnen?: (k: Karte, liste?: Karte[]) => void;
  /** Startsortierung, solange keine gespeichert ist; wie in Bisasaldo schaltet ein zweiter Klick die Richtung um. */
  standard?: Sortierung;
  /** Exemplare je Karte für das Abzeichen „2×“. */
  anzahl?: (id: string) => number;
  wunsch?: (id: string) => boolean;
  umschaltenWunsch?: (id: string) => void;
};

// Wie KURZ in tcgdex_details.py (Bisasaldo); Unbekanntes bleibt ausgeschrieben.
export const KURZ: Record<string, string> = { "Häufig": "C", "Ungewöhnlich": "U", "Selten": "R", "Doppelselten": "RR", "Ultra Selten": "UR",
  "Selten, Illustration": "IR", "Selten, besondere Illustration": "SIR", "Hyperselten": "HR" };
const REIHENFOLGE = Object.values(KURZ);
export const kurz = (k: Karte) => (k.selten ? KURZ[k.selten] ?? k.selten : null);

const nummer = (a: Karte, b: Karte) => a.nr.localeCompare(b.nr, "de", { numeric: true });
const VOLLBILD_KEY = "illudex.nurVollbild";
const SORTIER_KEY = "illudex.sortierung";

export function sortiere(karten: Karte[], s: Sortierung, datum: Map<string, string>): Karte[] {
  const richtung = s.auf ? 1 : -1;
  const tag = (a: Karte, b: Karte) => (datum.get(a.set) ?? "").localeCompare(datum.get(b.set) ?? "");
  // Richtung nur für den Hauptschlüssel, wie in Bisasaldo (Datum ↓, innerhalb des Sets Nummer ↑); ohne Preis ans Ende
  return [...karten].sort((a, b) => {
    if (s.art === "preis") {
      const pa = preis(a), pb = preis(b);
      return Number(pa === undefined) - Number(pb === undefined) || richtung * ((pa ?? 0) - (pb ?? 0)) || nummer(a, b);
    }
    return s.art === "datum" ? richtung * tag(a, b) || nummer(a, b) : richtung * nummer(a, b) || -tag(a, b);
  });
}

function gespeicherteSortierung(): Sortierung | null {
  try {
    const s = JSON.parse(localStorage.getItem(SORTIER_KEY) ?? "null");
    return ["preis", "nummer", "datum"].includes(s?.art) && typeof s.auf === "boolean" ? s : null;
  } catch { return null; }
}

/** Werkzeugleiste wie im Katalog/in der Sammlung von Bisasaldo (Nur Vollbild, Preis/Nummer/Datum, Seltenheiten, nur fehlende,
 *  Auswahl, Preise aktualisieren), dann das Raster. Tippen auf die Karte schaltet Besitz (im Auswahlmodus: wählt), die Lupe öffnet die Großansicht. */
export function KartenRaster({ karten, besitz, umschalten, oeffnen, standard = { art: "nummer", auf: true }, anzahl, wunsch, umschaltenWunsch, ohneFehlendeFilter, setFilterZurueck }: Props) {
  const [sortierung, setSortierung] = useState<Sortierung>(() => gespeicherteSortierung() ?? standard);
  const [nurVollbild, setNurVollbild] = useState(() => localStorage.getItem(VOLLBILD_KEY) === "1");
  const [anfangsOffen] = useState(nurVollbild);
  const [fehlend, setNurFehlende] = useState(false);
  const nurFehlende = !ohneFehlendeFilter && fehlend;
  const [seltenheiten, setSeltenheiten] = useState(new Set<string>());
  const [waehlen, setWaehlen] = useState(false);
  const [auswahl, setAuswahl] = useState(new Set<string>());
  const [fortschritt, setFortschritt] = useState<string | null>(null);
  const [sets, setSets] = useState(new Map<string, SetInfo>());
  const aktiv = Number(nurVollbild) + Number(nurFehlende) + seltenheiten.size;
  const zuruecksetzen = () => {
    setNurVollbild(false);
    localStorage.removeItem(VOLLBILD_KEY);
    setNurFehlende(false);
    setSeltenheiten(new Set());
    setFilterZurueck?.();
  };
  const [meldung, setMeldung] = useState("");
  useEffect(() => {
    if (!meldung) return;
    const timer = setTimeout(() => setMeldung(""), 4000);
    return () => clearTimeout(timer);
  }, [meldung]);
  const stand = usePreisStand();
  useEffect(() => {
    ladeJson<SetInfo[]>("sets.json").then(
      liste => setSets(new Map(liste.flatMap(s => s.teile.map(t => [t, s] as const)))), () => {});
  }, []);
  const datum = useMemo(() => new Map([...sets].map(([t, s]) => [t, s.erschienen])), [sets]);
  const labels = useMemo(() => [...new Set(karten.map(kurz).filter((x): x is string => !!x))]
    .sort((a, b) => (REIHENFOLGE.indexOf(a) + 1 || 99) - (REIHENFOLGE.indexOf(b) + 1 || 99)), [karten]);
  const sichtbar = useMemo(() => sortiere(karten.filter(k => (!nurVollbild || k.vollbild) && (!nurFehlende || !besitz(k.id))
    && (!seltenheiten.size || seltenheiten.has(kurz(k) ?? ""))), sortierung, datum),
    // stand: nach „Preise aktualisieren“ neu sortieren
    [karten, nurVollbild, nurFehlende, seltenheiten, besitz, sortierung, datum, stand]);
  const fehlende = sichtbar.filter(k => !besitz(k.id));

  const klick = (art: Sortierung["art"]) => setSortierung(s => {
    const neu = s.art === art ? { art, auf: !s.auf } : { art, auf: art === "nummer" };
    localStorage.setItem(SORTIER_KEY, JSON.stringify(neu));
    return neu;
  });
  const pfeil = (art: Sortierung["art"]) => (sortierung.art === art ? (sortierung.auf ? " ↑" : " ↓") : "");
  const seltenheit = (l: string) => setSeltenheiten(s => { const n = new Set(s); if (!n.delete(l)) n.add(l); return n; });
  const waehle = (id: string) => setAuswahl(a => { const n = new Set(a); if (!n.delete(id)) n.add(id); return n; });
  const markieren = () => { for (const id of auswahl) if (!besitz(id)) umschalten(id); setAuswahl(new Set()); };
  const preiseHolen = async () => {
    setMeldung("");
    setFortschritt(`0/${sichtbar.length}`);
    try {
      const n = await aktualisierePreise(sichtbar, (f, g) => setFortschritt(`${f}/${g}`));
      setMeldung(n ? (sichtbar.length === 1 ? "1 Preis aktualisiert" : `${n} von ${sichtbar.length} Preisen aktualisiert`)
        : "Preise konnten nicht geladen werden – später erneut versuchen");
    } finally { setFortschritt(null); }
  };

  return (
    <>
      <div className="raster-werkzeuge">
        <div role="group" aria-label="Sortieren">
          {(["preis", "nummer", "datum"] as const).map(art => (
            <button key={art} type="button" aria-pressed={sortierung.art === art} onClick={() => klick(art)}>
              {{ preis: "Preis", nummer: "Nummer", datum: "Datum" }[art]}{pfeil(art)}</button>
          ))}
        </div>
        <span className="leise" aria-live="polite">{kartenText(sichtbar.length)}</span>
      </div>
      <details className="raster-mehr" open={anfangsOffen}>
        <summary>Filter &amp; Aktionen{aktiv ? ` (${aktiv})` : ""}</summary>
        <div className="raster-filter">
          <label><input type="checkbox" checked={nurVollbild}
            onChange={e => { setNurVollbild(e.target.checked); localStorage.setItem(VOLLBILD_KEY, e.target.checked ? "1" : "0"); }} /> Nur Vollbild</label>
          {!ohneFehlendeFilter && <button type="button" className="chip" aria-pressed={nurFehlende} onClick={() => setNurFehlende(n => !n)}>Nur fehlende</button>}
          {labels.length > 1 && (
            <div className="raster-chips" role="group" aria-label="Seltenheiten – keine Auswahl zeigt alle">
              {labels.map(l => <button key={l} type="button" className="chip" aria-pressed={seltenheiten.has(l)} onClick={() => seltenheit(l)}>{l}</button>)}
            </div>
          )}
          <button type="button" disabled={!!fortschritt || !sichtbar.length} onClick={preiseHolen} className={fortschritt ? "laeuft" : undefined}
                  style={fortschritt ? { "--p": `${(100 * +fortschritt.split("/")[0]) / Math.max(1, +fortschritt.split("/")[1])}%` } as CSSProperties : undefined}
                  title="Holt aktuelle Cardmarket-Preise für die sichtbaren Karten">{fortschritt ? `Preise ${fortschritt}` : "Preise aktualisieren"}</button>
          <button type="button" className="chip" aria-pressed={waehlen} onClick={() => { setWaehlen(w => !w); setAuswahl(new Set()); }}>Auswählen</button>
        </div>
      </details>
      {meldung && <p role="status">{meldung}</p>}
      {waehlen && (
        <div className="raster-auswahl">
          <button type="button" disabled={!fehlende.length} onClick={() => setAuswahl(a => new Set([...a, ...fehlende.map(k => k.id)]))}>
            Alle fehlenden auswählen ({fehlende.length})</button>
          <button type="button" disabled={!auswahl.size} onClick={() => setAuswahl(new Set())}>Auswahl leeren</button>
          <button type="button" className="raster-markieren" disabled={!auswahl.size} onClick={markieren}>Als vorhanden markieren ({auswahl.size})</button>
        </div>
      )}
      {!sichtbar.length ? (aktiv || setFilterZurueck ? <>
        <p className="leise">Keine Karten für diese Filter.</p>
        <button type="button" onClick={zuruecksetzen}>Filter zurücksetzen</button>
      </> : <p className="leise">Keine Karten in dieser Auswahl. Wähle eine andere Gruppe.</p>) : (
        <ul className="raster">
          {sichtbar.map(k => {
            const bild = bildKlein(k);
            const meins = besitz(k.id);
            const gewaehlt = auswahl.has(k.id);
            const n = anzahl?.(k.id) ?? 0;
            const set = sets.get(k.set);
            const rang = kurz(k);
            return (
              <li key={k.id} className={"karte" + (meins ? " besitz" : "") + (gewaehlt ? " gewaehlt" : "")}>
                {/* Tippen öffnet die Karte (wie Bisasaldo); Besitz/Wunsch über die Knöpfe darunter. Ohne oeffnen bleibt Tippen = abhaken. */}
                <button type="button" className="karte-knopf" aria-pressed={waehlen ? gewaehlt : undefined} disabled={waehlen && meins}
                        aria-label={`${k.name} ${k.nr}${meins ? ", im Besitz" : ""}${waehlen && !meins ? ", auswählen oder abwählen" : ""}`}
                        onClick={() => (waehlen ? waehle(k.id) : oeffnen ? oeffnen(k, sichtbar) : umschalten(k.id))}>
                  {bild ? <img src={bild} alt="" loading="lazy" /> : <span className="ohne-bild">{k.name}</span>}
                  {(meins || gewaehlt) && <span className="haken" aria-hidden>✓</span>}
                  {n > 1 && <span className="raster-anzahl">{n}×</span>}
                  <span className="raster-selten" title={k.selten ?? "Seltenheit unbekannt"}>{rang ?? "–"}</span>
                </button>
                <div className="karte-zeile">
                  <span className="karte-name">{k.name}</span>
                </div>
                <div className="raster-info leise">
                  {[`${set?.kuerzel ?? k.set} ${k.nr}`, set?.erschienen.slice(0, 4)].filter(Boolean).join(" · ")}
                </div>
                <div className="raster-preis">{preis(k) === undefined ? "Preis unbekannt" : "~" + euro(preis(k))}</div>
                {!waehlen && <KartenAktionen k={k} meins={meins} umschalten={umschalten} gewuenscht={wunsch?.(k.id)} umschaltenWunsch={umschaltenWunsch} />}
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}
