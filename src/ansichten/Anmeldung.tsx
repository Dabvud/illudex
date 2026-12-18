import { useEffect, useState } from "react";
import { nameSchluessel } from "../sammlung/schluessel";

type Stand = "pruefe" | "fehler" | "neu" | number;

/** Anmeldung nur mit Namen. Vor dem Anmelden wird nachgesehen, ob es die Sammlung schon gibt – so fällt ein Tippfehler auf. */
export function Anmeldung({ anmelden, zaehle, bekannte }: {
  anmelden: (name: string) => void; zaehle: (name: string) => Promise<number | null>; bekannte: string[];
}) {
  const [text, setText] = useState("");
  const schluessel = nameSchluessel(text);
  const [stand, setStand] = useState<Stand>("pruefe");
  useEffect(() => {
    if (!schluessel) return;
    let aktuell = true;
    setStand("pruefe");
    const warte = setTimeout(() => {
      const zeit = new Promise<never>((_, nein) => setTimeout(() => nein(new Error("zu langsam")), 6000));
      Promise.race([zaehle(schluessel), zeit]).then(n => aktuell && setStand(n ?? "neu"), () => aktuell && setStand("fehler"));
    }, 350);
    return () => { aktuell = false; clearTimeout(warte); };
  }, [schluessel, zaehle]);

  const hinweis = !text.trim() ? null : !schluessel ? "Bitte Buchstaben oder Ziffern verwenden."
    : stand === "pruefe" ? "Suche deine Sammlung …"
    : stand === "fehler" ? "Konnte gerade nicht nachsehen (keine Verbindung?). Du kannst trotzdem weitermachen."
    : stand === "neu" ? <>Unter „{schluessel}“ gibt es noch keine Sammlung. Prüf die Schreibweise – oder leg eine neue an.</>
    : `Sammlung gefunden: ${stand} ${stand === 1 ? "Karte" : "Karten"}`;
  const knopf = !schluessel || stand === "pruefe" ? "Weiter" : stand === "neu" ? `Neue Sammlung „${schluessel}“ anlegen` : `Weiter als „${schluessel}“`;

  return (
    <main className="anmeldung">
      <img src={import.meta.env.BASE_URL + "logo.svg"} alt="" width={96} height={96} />
      <h1>Illudex</h1>
      <p className="leise">Deine Pokémon-Sammlung, auf jedem Gerät</p>
      <div className="anmeldung-karte">
        {bekannte.length > 0 && <section aria-label="Zuletzt auf diesem Gerät">
          <p className="leise">Zuletzt auf diesem Gerät</p>
          <div className="bekannte">{bekannte.map(n => <button key={n} type="button" onClick={() => anmelden(n)}>{n}</button>)}</div>
        </section>}
        <form onSubmit={e => { e.preventDefault(); if (schluessel && stand !== "pruefe") anmelden(schluessel); }}>
          <label>Dein Name <input value={text} onChange={e => setText(e.target.value)} autoComplete="nickname" autoCapitalize="none"
            autoFocus={!bekannte.length} maxLength={30} aria-describedby="name-hinweis" enterKeyHint="go" /></label>
          <p id="name-hinweis" className={"name-hinweis" + (typeof stand === "number" && schluessel ? " gefunden" : stand === "neu" && schluessel ? " neu" : "")}
             aria-live="polite">{hinweis}</p>
          <button type="submit" className="primaer" disabled={!schluessel || stand === "pruefe"}>{knopf}</button>
        </form>
        <p className="leise klein">Ohne Passwort: Merk dir deinen Namen genau, er ist der Schlüssel zu deiner Sammlung.</p>
      </div>
    </main>
  );
}
