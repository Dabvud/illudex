import { lazy, Suspense, useCallback, useEffect, useState, useRef, type CSSProperties } from "react";
import type { Karte } from "./typen";
import { firebaseSpeicher, spaeterSpeicher, speicherImSpeicher, type Speicher } from "./sammlung/speicher";
import { gemerkterStand, gemerkteNamen, useSammlung } from "./sammlung/useSammlung";
import { Anmeldung } from "./ansichten/Anmeldung";
import { Illudex } from "./ansichten/Illudex";
// Nur der Startbereich (Illudex) ist im ersten Paket; der Rest lädt beim ersten Öffnen
const Katalog = lazy(() => import("./ansichten/Katalog").then(m => ({ default: m.Katalog })));
const MeineSammlung = lazy(() => import("./ansichten/MeineSammlung").then(m => ({ default: m.MeineSammlung })));
const Binder = lazy(() => import("./ansichten/Binder").then(m => ({ default: m.Binder })));
const KartenDialog = lazy(() => import("./ansichten/KartenDialog").then(m => ({ default: m.KartenDialog })));
import { useOrt, gehe, tiefe } from "./ort";
import type { Aenderung } from "./hinweis";
import { kartenSchluessel } from "./sammlung/schluessel";
import { ladeJson } from "./daten/laden";
import "./zeiger";

// Reiter wie die Bereiche in Bisasaldo; der aktive steht in der Adresse (?r=…)
const REITER = ["Illudex", "Katalog", "Sammlung", "Binder"] as const;
type Reiter = (typeof REITER)[number];
/** Einheitliche Linien-Symbole (24er-Raster, currentColor) statt gemischter Emojis. */
const Symbol = ({ d }: { d: string }) => (
  <svg className="reiter-symbol" viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" strokeWidth="1.8"
       strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={d} /></svg>
);
const SYMBOL: Record<Reiter, string> = {
  Illudex: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM3 12h6m6 0h6M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z",
  Katalog: "M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z",
  Sammlung: "M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8-4.3-4.1 5.9-.9z",
  Binder: "M6 3h11a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6zM6 3v18M10 8h5M10 12h5",
};
const NAME_KEY = "illudex.name";

export function App({ speicherFabrik = firebaseSpeicher }: { speicherFabrik?: () => Promise<Speicher> }) {
  const [name, setName] = useState(() => localStorage.getItem(NAME_KEY) ?? "");
  const [ort] = useOrt();
  // Direktlink ?karte=<id> ohne Reiter öffnet den Katalog
  const reiter: Reiter = REITER.find(r => r.toLowerCase() === ort.r) ?? (ort.karte ? "Katalog" : "Illudex");
  // Neuer Reiter beginnt leer; Ansichten legen ihre eigenen Schlüssel dazu
  const setReiter = (r: Reiter) => gehe(location.pathname + "?r=" + r.toLowerCase());
  const [speicher, setSpeicher] = useState<Speicher | null>(null);
  // Eine Verbindung für Anmeldung und App: die Prüfung beim Namen wärmt Firebase schon vor
  const fabrik = useRef<Promise<Speicher> | null>(null);
  const holeSpeicher = useCallback(() => (fabrik.current ??= speicherFabrik()), [speicherFabrik]);
  const zaehle = useCallback((n: string) => holeSpeicher().then(sp => sp.zaehle(n)), [holeSpeicher]);
  // standbild: Sammlung zum Öffnen-Zeitpunkt – der Hintergrund bleibt ruhig, während man im Fenster ändert
  const [dialog, setDialog] = useState<{ karte: Karte; liste?: Karte[]; standbild: ReturnType<typeof useSammlung> } | null>(null);
  const [offline, setOffline] = useState(false);
  const s = useSammlung(speicher, name, !offline);

  // Große Daten schon laden, während Firebase sich anmeldet (Puffer verhindert Doppelabrufe)
  useEffect(() => {
    if (!name) return;
    ladeJson("illudex.json").catch(() => {});
    // Nur was der Start braucht; die große Suche (suche.json) lädt die Ansicht später nach, damit sie den Bildern keine Leitung wegnimmt
    if (localStorage.getItem("illudex.basis") !== "0") ladeJson("bulk.json").catch(() => {});
  }, [name]);
  useEffect(() => {
    if (!name || speicher) return;
    // Ohne Firebase Karten trotzdem zeigen; Häkchen gelten dann nur bis zum Neuladen.
    // Sofort benutzbar (Ansicht wartet nicht auf die Firebase-Module); ohne Firebase mit dem letzten Stand im Arbeitsspeicher
    setSpeicher(spaeterSpeicher(holeSpeicher().catch(() => {
      setOffline(true);
      const g = gemerkterStand(name);
      return speicherImSpeicher(g ? { [name]: g } : {});
    })));
  }, [name, speicher, holeSpeicher]);

  // Fenster hat einen eigenen Verlaufseintrag: Zurück (Handy-Geste, Browser) schließt erst das Fenster
  useEffect(() => {
    const zu = () => { if (!(history.state as { dialog?: true } | null)?.dialog) setDialog(null); };
    addEventListener("popstate", zu);
    return () => removeEventListener("popstate", zu);
  }, []);
  const oeffnen = (karte: Karte, liste?: Karte[]) => {
    if (!(history.state as { dialog?: true } | null)?.dialog) history.pushState({ tiefe: tiefe() + 1, dialog: true }, "", location.href);
    setDialog(d => ({ karte, liste, standbild: d?.standbild ?? s }));
  };
  // Rückmeldung mit Rückgängig: alter Stand wird beim Melden (vor dem Umschalten) festgehalten
  const sRef = useRef(s); sRef.current = s;
  const [hinweis, setHinweis] = useState<{ text: string; zurueck: () => void } | null>(null);
  useEffect(() => {
    let uhr = 0;
    const neu = (e: Event) => {
      const { id, name: kname, art } = (e as CustomEvent<Aenderung>).detail, s0 = sRef.current;
      const text = art === "kauf" ? `${kname} gekauft – von der Wunschliste genommen` : art === "besitz"
        ? (s0.anzahl(id) ? `${kname} aus der Sammlung genommen${s0.anzahl(id) > 1 ? ` (${s0.anzahl(id)} Exemplare)` : ""}` : `${kname} zur Sammlung hinzugefügt`)
        : (s0.wunsch(id) ? `${kname} von der Wunschliste genommen` : `${kname} auf die Wunschliste gesetzt`);
      const vorher = art === "wunsch" ? s0.wunsch(id) : s0.anzahl(id);
      setHinweis({ text, zurueck: () => {
        if (art !== "wunsch") sRef.current.setzeAnzahl(id, vorher as number);
        if (art !== "besitz") sRef.current.setze(["wunsch", kartenSchluessel(id)], art === "kauf" || vorher ? true : null);
      } });
      clearTimeout(uhr); uhr = window.setTimeout(() => setHinweis(null), 5000);
    };
    addEventListener("illudex-aenderung", neu);
    return () => { removeEventListener("illudex-aenderung", neu); clearTimeout(uhr); };
  }, []);
  useEffect(() => { document.title = reiter === "Illudex" ? "Illudex" : `${reiter} – Illudex`; }, [reiter]);
  // Reiterwechsel: Fokus auf die Überschrift der neuen Ansicht (Screenreader hören, wo sie sind); nicht beim Start
  const ueberschrift = useRef<HTMLHeadingElement>(null), ersterReiter = useRef(true);
  useEffect(() => { if (ersterReiter.current) ersterReiter.current = false; else ueberschrift.current?.focus({ preventScroll: true }); }, [reiter]);
  const schliessen = () => { if ((history.state as { dialog?: true } | null)?.dialog) history.back(); else setDialog(null); };

  if (!name) return <Anmeldung anmelden={n => { localStorage.setItem(NAME_KEY, n); setName(n); }}
    zaehle={zaehle} bekannte={gemerkteNamen()} />;

  const props = speicher && { name, speicher, s: dialog?.standbild ?? s, oeffnen };
  return (
    <div className="app">
      <header className="kopf">
        {/* Immer sichtbar: einen Schritt zurück in der App; ganz am Anfang zur Startseite */}
        <button type="button" className="zurueck" aria-label="Zurück" disabled={!tiefe() && !location.search}
          onClick={() => (tiefe() ? history.back() : gehe(location.pathname, true))}>‹ Zurück</button>
        <img src={import.meta.env.BASE_URL + "logo.svg"} alt="" width={32} height={32} />
        <span className="kopf-titel">Illudex <small>{name}</small></span>
        <button type="button" className="abmelden" onClick={() => { localStorage.removeItem(NAME_KEY); setName(""); }}
                title={`Abmelden (${name})`} aria-label={`Abmelden (${name})`}>
          <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3M10 16l-4-4 4-4M6 12h10" /></svg></button>
      </header>
      {offline ? <p className="fehler" role="alert">Keine Verbindung zum Speicher – Änderungen gelten nur bis zum Neuladen.</p>
        : s.fehler && <p className="fehler" role="alert">{s.fehler}</p>}
      <main><h1 className="nur-sr" tabIndex={-1} ref={ueberschrift}>{reiter}</h1><Suspense fallback={<p className="leise laden" role="status">Lädt …</p>}>
        {s.ladeFehler ? <div className="fehler laden" role="alert"><p>Sammlung konnte nicht geladen werden. Deine Karten sind nicht weg – bitte Verbindung prüfen.</p>
            <button type="button" onClick={s.neuLaden}>Erneut versuchen</button></div>
          : !props || !s.geladen ? <p className="leise laden" role="status">Sammlung wird geladen …</p>
          : reiter === "Illudex" ? <Illudex {...props} />
          : reiter === "Katalog" ? <Katalog {...props} />
          : reiter === "Sammlung" ? <MeineSammlung {...props} />
          : <Binder {...props} />}
      </Suspense></main>
      {hinweis && <div className="hinweis" role="status">
        <span>{hinweis.text}</span>
        <button type="button" onClick={() => { hinweis.zurueck(); setHinweis(null); }}>Rückgängig</button>
      </div>}
      {/* Große Navigation unten, mit dem Daumen erreichbar */}
      <nav className="reiter" aria-label="Bereiche">
        {/* Markierung gleitet zum gewählten Reiter */}
        <span className="reiter-pille" aria-hidden="true" style={{ "--i": REITER.indexOf(reiter) } as CSSProperties} />
        {REITER.map(r => (
          <button key={r} type="button" aria-current={r === reiter ? "page" : undefined} onClick={() => setReiter(r)}>
            <Symbol d={SYMBOL[r]} />{r}</button>
        ))}
      </nav>
      {dialog && <Suspense fallback={null}><KartenDialog karte={dialog.karte} liste={dialog.liste} schliessen={schliessen} s={s} speicher={speicher} name={name} /></Suspense>}
    </div>
  );
}
