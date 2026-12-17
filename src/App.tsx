import { useEffect, useState } from "react";
import type { Karte } from "./typen";
import { firebaseSpeicher, speicherImSpeicher, type Speicher } from "./sammlung/speicher";
import { FEHLER_SPEICHERN, useSammlung } from "./sammlung/useSammlung";
import { Anmeldung } from "./ansichten/Anmeldung";
import { Illudex } from "./ansichten/Illudex";
import { Katalog } from "./ansichten/Katalog";
import { MeineSammlung } from "./ansichten/MeineSammlung";
import { Binder } from "./ansichten/Binder";
import { useOrt, gehe, tiefe } from "./ort";
import { KartenDialog } from "./ansichten/KartenDialog";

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
  // standbild: Sammlung zum Öffnen-Zeitpunkt – der Hintergrund bleibt ruhig, während man im Fenster ändert
  const [dialog, setDialog] = useState<{ karte: Karte; liste?: Karte[]; standbild: ReturnType<typeof useSammlung> } | null>(null);
  const [offline, setOffline] = useState(false);
  const s = useSammlung(speicher, name);

  useEffect(() => {
    if (!name || speicher) return;
    // Ohne Firebase Karten trotzdem zeigen; Häkchen gelten dann nur bis zum Neuladen.
    speicherFabrik().then(setSpeicher, () => { setSpeicher(speicherImSpeicher()); setOffline(true); });
  }, [name, speicher, speicherFabrik]);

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
  const schliessen = () => { if ((history.state as { dialog?: true } | null)?.dialog) history.back(); else setDialog(null); };

  if (!name) return <Anmeldung anmelden={n => { localStorage.setItem(NAME_KEY, n); setName(n); }} />;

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
      {(s.fehler || offline) && <p className="fehler" role="alert">{s.fehler ?? FEHLER_SPEICHERN}</p>}
      <main>
        {!props ? <p className="leise">Lädt …</p>
          : reiter === "Illudex" ? <Illudex {...props} />
          : reiter === "Katalog" ? <Katalog {...props} />
          : reiter === "Sammlung" ? <MeineSammlung {...props} />
          : <Binder {...props} />}
      </main>
      {/* Große Navigation unten, mit dem Daumen erreichbar */}
      <nav className="reiter" aria-label="Bereiche">
        {REITER.map(r => (
          <button key={r} type="button" aria-current={r === reiter ? "page" : undefined} onClick={() => setReiter(r)}>
            <Symbol d={SYMBOL[r]} />{r}</button>
        ))}
      </nav>
      {dialog && <KartenDialog karte={dialog.karte} liste={dialog.liste} schliessen={schliessen} s={s} speicher={speicher} name={name} />}
    </div>
  );
}
