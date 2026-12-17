import { useEffect, useState } from "react";
import type { Karte } from "./typen";
import { firebaseSpeicher, type Speicher } from "./sammlung/speicher";
import { useSammlung } from "./sammlung/useSammlung";
import { Anmeldung } from "./ansichten/Anmeldung";
import { Illudex } from "./ansichten/Illudex";
import { Sets } from "./ansichten/Sets";
import { Binder } from "./ansichten/Binder";
import { KartenDialog } from "./ansichten/KartenDialog";

const REITER = ["Illudex", "Sets", "Binder"] as const;
type Reiter = (typeof REITER)[number];
const NAME_KEY = "illudex.name";

export function App({ speicherFabrik = firebaseSpeicher }: { speicherFabrik?: () => Promise<Speicher> }) {
  const [name, setName] = useState(() => localStorage.getItem(NAME_KEY) ?? "");
  const [reiter, setReiter] = useState<Reiter>("Illudex");
  const [speicher, setSpeicher] = useState<Speicher | null>(null);
  const [dialog, setDialog] = useState<Karte | null>(null);
  const s = useSammlung(speicher, name);

  useEffect(() => {
    if (!name || speicher) return;
    speicherFabrik().then(setSpeicher, () => s.setFehler("Speichern gerade nicht möglich"));
  }, [name, speicher, speicherFabrik, s.setFehler]);

  if (!name) return <Anmeldung anmelden={n => { localStorage.setItem(NAME_KEY, n); setName(n); }} />;

  const props = speicher && { name, speicher, s, oeffnen: setDialog };
  return (
    <div className="app">
      <header className="kopf">
        <img src={import.meta.env.BASE_URL + "logo.svg"} alt="" width={32} height={32} />
        <nav className="reiter" aria-label="Bereiche">
          {REITER.map(r => (
            <button key={r} type="button" aria-current={r === reiter ? "page" : undefined} onClick={() => setReiter(r)}>{r}</button>
          ))}
        </nav>
        <button type="button" className="abmelden" onClick={() => { localStorage.removeItem(NAME_KEY); setName(""); }}
                title="Abmelden">{name} ⎋</button>
      </header>
      {s.fehler && <p className="fehler" role="alert">{s.fehler}</p>}
      <main>
        {!props ? <p className="leise">Lädt …</p>
          : reiter === "Illudex" ? <Illudex {...props} />
          : reiter === "Sets" ? <Sets {...props} />
          : <Binder {...props} />}
      </main>
      {dialog && <KartenDialog karte={dialog} schliessen={() => setDialog(null)} />}
    </div>
  );
}
