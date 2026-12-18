import { useState } from "react";
import { nameSchluessel } from "../sammlung/schluessel";

export function Anmeldung({ anmelden }: { anmelden: (name: string) => void }) {
  const [text, setText] = useState("");
  const schluessel = nameSchluessel(text);
  return (
    <main className="anmeldung">
      <img src={import.meta.env.BASE_URL + "logo.svg"} alt="" width={120} height={120} />
      <h1>Illudex</h1>
      <p className="leise">Gib deinen Namen ein. Unter diesem Namen wird deine Sammlung gespeichert, auf jedem Gerät.</p>
      <form onSubmit={e => { e.preventDefault(); if (schluessel) anmelden(schluessel); }}>
        <label>Dein Name <input value={text} onChange={e => setText(e.target.value)} autoComplete="nickname" autoFocus maxLength={30} aria-describedby="name-hinweis" /></label>
        <p id="name-hinweis" className="leise" aria-live="polite">{text.trim() && (schluessel ? <>Gespeichert als „{schluessel}“ – merk dir genau diesen Namen.</> : "Bitte Buchstaben oder Ziffern verwenden.")}</p>
        <button type="submit" className="primaer" disabled={!schluessel}>Los geht's</button>
      </form>
    </main>
  );
}
