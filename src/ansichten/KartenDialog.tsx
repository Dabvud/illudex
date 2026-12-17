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

// Wie cardmarketLink in Bisasaldo: Name, Set-Kürzel und Nummer („Lavados (30C 130)“);
// Promos mit eigenem Präfix findet Cardmarket nur über Name und Nummer („Gengar (052)“).
export function cardmarketLink(k: Karte, kuerzel: string | null | undefined) {
  const reihe = /^([a-z]+)p$/i.exec(kuerzel ?? "")?.[1];
  const zahl = /^(?:swsh|sm|xy)(\d.*)/i.exec(k.nr)?.[1];
  const promo = !!zahl || (!!reihe && new RegExp(`^${reihe}\\d`, "i").test(k.nr));
  const suche = (promo ? [k.name, zahl || k.nr] : [k.name, kuerzel, k.nr]).filter(Boolean).join(" ");
  // sellerCountry=7: nur Verkäufer mit Standort Deutschland
  return "https://www.cardmarket.com/de/Pokemon/Products/Search?sellerCountry=7&searchString=" + encodeURIComponent(suche);
}

// Wie ebayVerkauftLink/ebayListingsLink in Bisasaldo: Verkauftes neueste zuerst, Angebote Preis + Versand aufsteigend.
export function ebayLinks(k: Karte) {
  const basis = "https://www.ebay.de/sch/i.html?_nkw=" + encodeURIComponent(`${k.name} ${k.nr.trim()}`.trim());
  return { verkauft: basis + "&LH_Sold=1&LH_Complete=1&LH_PrefLoc=1&_sop=13", angebote: basis + "&LH_PrefLoc=1&_sop=15" };
}

export function KartenDialog({ karte, liste, schliessen }: { karte: Karte; liste?: Karte[]; schliessen: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [sets, setSets] = useState<SetInfo[]>([]);
  const [preis, setPreis] = useState("Preis lädt …");
  const [index, setIndex] = useState(() => liste?.findIndex(k => k.id === karte.id) ?? -1);
  const blaettern = !!liste && index >= 0;
  const k = blaettern ? liste[index] : karte;
  const bild = bildGross(k);
  const set = sets.find(s => s.teile.includes(k.set));
  const ebay = ebayLinks(k);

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
    ladePreis(k.id).then(wert => { if (aktiv) setPreis(wert); });
    return () => { aktiv = false; };
  }, [k.id]);

  const letzte = (liste?.length ?? 1) - 1;
  const gehe = (schritt: number) => setIndex(i => Math.min(letzte, Math.max(0, i + schritt)));

  useEffect(() => {
    function taste(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.preventDefault();
        schliessen();
      } else if (blaettern && (event.key === "ArrowLeft" || event.key === "ArrowRight")
                 && !event.altKey && !event.ctrlKey && !event.metaKey) {
        event.preventDefault();
        gehe(event.key === "ArrowLeft" ? -1 : 1);
      }
    }
    document.addEventListener("keydown", taste);
    return () => document.removeEventListener("keydown", taste);
  });

  return (
    <dialog ref={dialog} className="dialog-karte" aria-label={k.name} onCancel={schliessen}
            onClick={e => { if (e.target === e.currentTarget) schliessen(); }}>
      <div className="dialog-inhalt">
        {bild ? <img src={bild} alt={k.name} /> : <span className="dialog-ohne-bild">Kein Bild</span>}
        {blaettern && (
          <div className="dialog-blaettern">
            <button type="button" aria-label="Vorherige Karte" disabled={index === 0} onClick={() => gehe(-1)}>‹</button>
            <span aria-live="polite">{index + 1} / {liste.length}</span>
            <button type="button" aria-label="Nächste Karte" disabled={index === letzte} onClick={() => gehe(1)}>›</button>
          </div>
        )}
        <h2>{k.name}</h2>
        <p>{set?.name ?? k.set}{set?.kuerzel && ` (${set.kuerzel})`} · Nr. {k.nr}</p>
        <section className="dialog-maerkte" aria-labelledby="dialog-markt-titel">
          <h3 id="dialog-markt-titel">Preise &amp; Märkte</h3>
          <p role="status">{preis}</p>
          <div className="dialog-links">
            <a href={cardmarketLink(k, set?.kuerzel)} target="_blank" rel="noopener">Auf Cardmarket suchen</a>
            <a href={ebay.verkauft} target="_blank" rel="noopener">eBay: Verkauft</a>
            <a href={ebay.angebote} target="_blank" rel="noopener">eBay: Angebote</a>
          </div>
        </section>
        <button type="button" className="dialog-schliessen" onClick={schliessen}>Schließen</button>
      </div>
    </dialog>
  );
}
