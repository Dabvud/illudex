import { useState } from "react";
import { kartenText } from "../../daten/reihe";
import { summe } from "./summen";
import { bildKlein } from "../../daten/laden";
import { aktualisierePreise, euro, preis, preis30 } from "../../daten/preise";
import type { Karte } from "../../typen";
import type { AnsichtProps } from "../props";

const exemplarText = (n: number) => n + (n === 1 ? " Exemplar" : " Exemplare");

function Preise({ karten }: { karten: Karte[] }) {
  const [stand, setStand] = useState("");
  return <button disabled={!!stand || !karten.length} onClick={async () => {
    setStand("0/" + karten.length);
    try {
      await aktualisierePreise(karten, (n, gesamt) => setStand(n + "/" + gesamt));
    } finally { setStand(""); }
  }}>Preise aktualisieren {stand}</button>;
}

type Props = Pick<AnsichtProps, "s" | "oeffnen"> & {
  eigene: Karte[];
  wert: string;
  sets: { id: string; name: string; wert: ReturnType<typeof summe>; anzahl: number }[];
};

export function Auswertung({ eigene, wert, sets, s, oeffnen }: Props) {
  const menge = (k: Karte) => s.anzahl(k.id);
  const exemplare = eigene.reduce((n, k) => n + menge(k), 0);
  const extras = (k: Karte) => (menge(k) - 1) * (preis(k) ?? 0);
  const doppelte = eigene.filter(k => menge(k) > 1).sort((a, b) => extras(b) - extras(a));
  const bekannt = eigene.filter(k => preis(k) !== undefined).sort((a, b) => preis(b)! - preis(a)!);
  const trend = (k: Karte) => (preis(k)! / preis30(k)! - 1) * 100;
  const trends = bekannt.filter(k => (preis30(k) ?? 0) >= 100 && preis(k)! > 0).sort((a, b) => trend(b) - trend(a));
  const nachWert = [...sets].sort((a, b) => b.wert.cent - a.wert.cent).slice(0, 10);

  function liste(karten: Karte[], art: "trend" | "top" | "extras") {
    return karten.map((k, i) => {
      const bild = bildKlein(k);
      return <button key={k.id} className="sa-zeile" onClick={() => oeffnen(k, karten)}>
        {art === "top" && <b>{i + 1}.</b>}
        {bild ? <img width="40" height="56" loading="lazy" src={bild} alt="" /> : <span className="sa-ohne-bild" aria-hidden />}
        <span>{k.name}<small>{k.set} · {k.nr}</small>
          {art === "trend" && trend(k) >= 25 && preis(k)! >= 1000 && <small>Preisspitze – Verkauf prüfen</small>}
        </span>
        <span>{art === "extras" && menge(k) + "× je "}{euro(preis(k))}
          {art === "extras" && <small>Extras {preis(k) === undefined ? "Preis unbekannt" : euro(extras(k))}</small>}
          {art === "trend" && <small>{euro(preis30(k))} → {trend(k) > 0 && "+"}{trend(k).toLocaleString("de-DE", { maximumFractionDigits: 1 })} %</small>}
        </span>
      </button>;
    });
  }

  return <>
    <h2>Auswertung</h2>
    <Preise karten={eigene} />
    <div className="sa-felder">
      <div><h3>Sammlungswert</h3><strong>{wert}</strong></div>
      <div><h3>Anzahl Karten</h3>{kartenText(eigene.length)}
        {exemplare !== eigene.length && " · " + exemplarText(exemplare)}</div>
    </div>
    <p className="leise">Im Vergleich zum 30-Tage-Durchschnitt ab 1 €</p>
    <div className="sa-spalten">
      {[true, false].map(hoch => {
        const auswahl = hoch ? trends.filter(k => trend(k) > 0) : trends.filter(k => trend(k) < 0).reverse();
        return <div key={String(hoch)}><h3>{hoch ? "Steigt gerade" : "Fällt gerade"}</h3>
          {auswahl.length ? liste(auswahl.slice(0, 8), "trend") : "Kein passender Preistrend. Aktualisiere die Preise."}</div>;
      })}
      <div><h3>Wertvollste Karten</h3>
        {bekannt.length ? liste(bekannt.slice(0, 10), "top") : "Noch keine Karten mit Preis. Markiere Karten im Katalog und aktualisiere die Preise."}</div>
      <div><h3>Wert je Set</h3>
        {!sets.length && "Noch keine Sets in der Sammlung. Markiere eine Karte im Katalog als vorhanden."}
        {nachWert.map(set => <p key={set.id}>{set.name} · {kartenText(set.anzahl)} · {set.wert.text("~")}
          <progress aria-label={set.name} value={set.wert.cent} max={nachWert[0].wert.cent || 1} /></p>)}</div>
    </div>
    <h3>Doppelte Karten</h3>
    {doppelte.length ? <>
      <p>Summe der Extras: {summe(doppelte, id => s.anzahl(id) - 1).text("")}</p>
      {liste(doppelte, "extras")}
    </> : "Noch keine doppelten Karten. Die Anzahl stellst du im Kartendialog mit −/+ ein."}
  </>;
}
