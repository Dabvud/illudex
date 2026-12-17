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
const SYMBOL: Record<Reiter, string> = { Illudex: "✦", Katalog: "🗂", Sammlung: "★", Binder: "📒" };
const NAME_KEY = "illudex.name";

export function App({ speicherFabrik = firebaseSpeicher }: { speicherFabrik?: () => Promise<Speicher> }) {
  const [name, setName] = useState(() => localStorage.getItem(NAME_KEY) ?? "");
  const [ort] = useOrt();
  // Direktlink ?karte=<id> ohne Reiter öffnet den Katalog
  const reiter: Reiter = REITER.find(r => r.toLowerCase() === ort.r) ?? (ort.karte ? "Katalog" : "Illudex");
  // Neuer Reiter beginnt leer; Ansichten legen ihre eigenen Schlüssel dazu
  const setReiter = (r: Reiter) => gehe(location.pathname + "?r=" + r.toLowerCase());
  const [speicher, setSpeicher] = useState<Speicher | null>(null);
  const [dialog, setDialog] = useState<{ karte: Karte; liste?: Karte[] } | null>(null);
  const [offline, setOffline] = useState(false);
  const s = useSammlung(speicher, name);

  useEffect(() => {
    if (!name || speicher) return;
    // Ohne Firebase Karten trotzdem zeigen; Häkchen gelten dann nur bis zum Neuladen.
    speicherFabrik().then(setSpeicher, () => { setSpeicher(speicherImSpeicher()); setOffline(true); });
  }, [name, speicher, speicherFabrik]);

  if (!name) return <Anmeldung anmelden={n => { localStorage.setItem(NAME_KEY, n); setName(n); }} />;

  const props = speicher && { name, speicher, s, oeffnen: (karte: Karte, liste?: Karte[]) => setDialog({ karte, liste }) };
  return (
    <div className="app">
      <header className="kopf">
        {/* Immer sichtbar: einen Schritt zurück in der App; ganz am Anfang zur Startseite */}
        <button type="button" className="zurueck" aria-label="Zurück" disabled={!tiefe() && !location.search}
          onClick={() => (tiefe() ? history.back() : gehe(location.pathname, true))}>‹ Zurück</button>
        <img src={import.meta.env.BASE_URL + "logo.svg"} alt="" width={32} height={32} />
        <span className="kopf-titel">Illudex <small>{name}</small></span>
        <button type="button" className="abmelden" onClick={() => { localStorage.removeItem(NAME_KEY); setName(""); }}
                title={`Abmelden (${name})`} aria-label={`Abmelden (${name})`}>⎋</button>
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
            <span className="reiter-symbol" aria-hidden="true">{SYMBOL[r]}</span>{r}</button>
        ))}
      </nav>
      {dialog && <KartenDialog karte={dialog.karte} liste={dialog.liste} schliessen={() => setDialog(null)} s={s} speicher={speicher} name={name} />}
    </div>
  );
}
