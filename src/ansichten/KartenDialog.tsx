import { useEffect, useRef, useState } from "react";
import { bildGross, ladeJson } from "../daten/laden";
import type { Karte, SetInfo } from "../typen";

const euro = new Intl.NumberFormat("de-DE", { style: "currency", currency: "EUR" });
const preise = new Map<string, Promise<string>>();
const keinPreis = "Kein Preis bekannt";

function ladePreis(id: string) {
  const vorhanden = preise.get(id);
  if (vorhanden) return vorhanden;
  const preis = fetch("https://api.tcgdex.net/v2/de/cards/" + encodeURIComponent(id))
    .then(async antwort => {
      if (!antwort.ok) throw new Error(antwort.statusText);
      const markt = (await antwort.json()).pricing?.cardmarket;
      const teile = [];
      if (Number.isFinite(markt?.avg)) teile.push("Cardmarket Ø " + euro.format(markt.avg));
      if (Number.isFinite(markt?.trend)) teile.push("Trend " + euro.format(markt.trend));
      if (!teile.length && Number.isFinite(markt?.low)) teile.push("Cardmarket ab " + euro.format(markt.low));
      return teile.join(" · ") || keinPreis;
    })
    .catch(() => {
      preise.delete(id);
      return keinPreis;
    });
  preise.set(id, preis);
  return preis;
}

export function KartenDialog({ karte, schliessen }: { karte: Karte; schliessen: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [sets, setSets] = useState<SetInfo[]>([]);
  const [preis, setPreis] = useState("Preis lädt …");
  const bild = bildGross(karte);

  useEffect(() => {
    const element = dialog.current!;
    if (element.showModal) element.showModal();
    else element.open = true;
    ladeJson<SetInfo[]>("sets.json").then(setSets, () => setSets([]));
    return () => element.close?.();
  }, []);

  useEffect(() => {
    let aktiv = true;
    setPreis("Preis lädt …");
    ladePreis(karte.id).then(wert => { if (aktiv) setPreis(wert); });
    return () => { aktiv = false; };
  }, [karte.id]);

  useEffect(() => {
    function taste(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.preventDefault();
        schliessen();
      }
    }
    document.addEventListener("keydown", taste);
    return () => document.removeEventListener("keydown", taste);
  }, [schliessen]);

  return (
    <dialog ref={dialog} className="dialog-karte" aria-label={karte.name} onCancel={schliessen}
            onClick={e => { if (e.target === e.currentTarget) schliessen(); }}>
      <div className="dialog-inhalt">
        {bild && <img src={bild} alt={karte.name} />}
        <h2>{karte.name}</h2>
        <p>{sets.find(set => set.id === karte.set)?.name ?? karte.set} · Nr. {karte.nr}</p>
        <p role="status">{preis}</p>
        <button type="button" onClick={schliessen}>Schließen</button>
      </div>
    </dialog>
  );
}
