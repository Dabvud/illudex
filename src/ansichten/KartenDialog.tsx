import { useEffect, useRef, useState, type ReactNode } from "react";
import { bildGross, ladeJson } from "../daten/laden";
import { zeiger } from "../zeiger";
import { euro, preis, preis30, usePreisStand } from "../daten/preise";
import namen from "../daten/pokemon_namen.json" with { type: "json" };
import { useOrt } from "../ort";
import type { Speicher } from "../sammlung/speicher";
import type { useSammlung } from "../sammlung/useSammlung";
import type { Karte, SetInfo } from "../typen";
import "../stil/dialog.css";
import { melde } from "../hinweis";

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

// Wie limitlessLink in Bisasaldo: CRZ:GG + gg028 → CRZ/GG28; Promo-Präfix entfernen (SMP + SM137 → SMP/137), SWSHP/swshp → SP.
export function limitlessLink(k: Karte, kuerzel: string | null | undefined) {
  let kz = String(kuerzel ?? "").split(":")[0].trim().toUpperCase();
  if (kz === "SWSHP" || (!kz && k.set === "swshp")) kz = "SP";
  let nr = k.nr.trim();
  if (!kz || !/\d/.test(nr)) return null;
  const reihe = kz === "SP" ? "SWSH" : /^([A-Z]+)P$/.exec(kz)?.[1];
  if (reihe) nr = nr.replace(new RegExp(`^${reihe}(?=\\d)`, "i"), "");
  const normalisiert = nr.replace(/^([a-z]*)0*(\d+)/i, (_, praefix: string, zahl: string) => praefix.toUpperCase() + zahl);
  return "https://limitlesstcg.com/cards/" + encodeURIComponent(kz) + "/" + encodeURIComponent(normalisiert);
}

// Wie ebayVerkauftLink/ebayListingsLink in Bisasaldo: Verkauftes neueste zuerst, Angebote Preis + Versand aufsteigend.
export function ebayLinks(k: Karte) {
  const basis = "https://www.ebay.de/sch/i.html?_nkw=" + encodeURIComponent(`${k.name} ${k.nr.trim()}`.trim());
  return { verkauft: basis + "&LH_Sold=1&LH_Complete=1&LH_PrefLoc=1&_sop=13", angebote: basis + "&LH_PrefLoc=1&_sop=15" };
}

const mitVorzeichen = (cent: number) => (cent > 0 ? "+" : "") + euro(cent);

type Props = {
  karte: Karte; liste?: Karte[]; schliessen: () => void;
  /** Ohne s/speicher/name zeigt der Dialog nur Bild, Daten, Märkte und Sprünge. */
  s?: ReturnType<typeof useSammlung>; speicher?: Speicher | null; name?: string;
};

export function KartenDialog({ karte, liste, schliessen, s, speicher, name }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [sets, setSets] = useState<SetInfo[] | null>(null); // null = lädt noch
  const [index, setIndex] = useState(() => liste?.findIndex(k => k.id === karte.id) ?? -1);
  const [kaputt, setKaputt] = useState<string | null>(null);
  const [entfernenFrage, setEntfernenFrage] = useState(false);
  const [seiteId, setSeiteId] = useState("");
  const [meldung, setMeldung] = useState("");
  const [ort, setzeOrt] = useOrt();
  usePreisStand();
  const blaettern = !!liste && index >= 0;
  const k = blaettern ? liste[index] : karte;
  const bild = bildGross(k);
  const set = sets?.find(x => x.teile.includes(k.set));
  const ebay = ebayLinks(k);
  const limitless = limitlessLink(k, set?.kuerzel);
  const cent = preis(k), cent30 = preis30(k);
  const n = s?.anzahl(k.id) ?? 0;
  const seiten = Object.entries(s?.sammlung.seiten ?? {});
  const seite = seiten.find(([id]) => id === seiteId) ?? seiten[0];

  useEffect(() => {
    const element = dialog.current!;
    if (element.showModal) element.showModal();
    else element.open = true;
    // Aus der angetippten Stelle aufgehen
    const r = element.getBoundingClientRect();
    element.style.setProperty("--ox", `${Math.round(zeiger.x - r.left)}px`);
    element.style.setProperty("--oy", `${Math.round(zeiger.y - r.top)}px`);
    ladeJson<SetInfo[]>("sets.json").then(setSets, () => setSets([]));
    return () => element.close?.();
  }, []);
  useEffect(() => { setEntfernenFrage(false); setMeldung(""); }, [k.id]);

  const letzte = (liste?.length ?? 1) - 1;
  const gehe = (schritt: number) => setIndex(i => Math.min(letzte, Math.max(0, i + schritt)));

  useEffect(() => {
    function taste(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.preventDefault();
        schliessen();
      } else if (blaettern && (event.key === "ArrowLeft" || event.key === "ArrowRight")
                 && !event.altKey && !event.ctrlKey && !event.metaKey
                 && !(event.target as HTMLElement | null)?.closest?.("select, input")) {
        event.preventDefault();
        gehe(event.key === "ArrowLeft" ? -1 : 1);
      }
    }
    document.addEventListener("keydown", taste);
    return () => document.removeEventListener("keydown", taste);
  });

  // Sprung in eine andere Ansicht: alte Schlüssel der Adresse weg, dann Dialog zu
  const sprung = (ziel: Record<string, string>, text: ReactNode, schluessel = String(text)) => (
    <a key={schluessel} href={"?" + new URLSearchParams(ziel)}
       onClick={e => {
         if (e.ctrlKey || e.metaKey || e.shiftKey || e.button > 0) return;
         e.preventDefault();
         // Ersetzt den Fenster-Eintrag, damit Zurück danach nicht wieder beim Fenster landet
         setzeOrt({ ...Object.fromEntries(Object.keys(ort).map(x => [x, null])), ...ziel }, !!(history.state as { dialog?: true } | null)?.dialog);
         schliessen();
       }}>{text}</a>
  );
  const dexe = [...new Set(k.dex ?? [])].filter(d => Number.isInteger(d) && d >= 1);
  const pokemon = (d: number) => namen[d - 1] ?? "#" + d;

  const aufSeite = () => {
    if (!seite || !speicher || !name) return;
    const frei = seite[1].faecher.indexOf(null);
    if (frei < 0) return setMeldung(`„${seite[1].name}“ ist voll.`);
    const faecher = [...seite[1].faecher];
    faecher[frei] = k.id;
    speicher.speichereSeite(name, seite[0], { ...seite[1], faecher })
      .then(() => setMeldung(`Auf „${seite[1].name}“ gelegt (Fach ${frei + 1}).`), () => setMeldung("Speichern gerade nicht möglich"));
  };

  const setInhalt = <><strong>{set?.name ?? k.set}{set && <small className="leise"> {set.erschienen.slice(0, 4)}</small>}</strong>
    <span>{[set?.kuerzel, k.nr].filter(Boolean).join(" · ")}</span></>;

  return (
    <dialog ref={dialog} className="dialog-karte" aria-label={k.name} onCancel={schliessen}
            onClick={e => { if (e.target === e.currentTarget) schliessen(); }}>
      <button type="button" className="dialog-x" aria-label="Fenster schließen" onClick={schliessen}>
        <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg></button>
      <div className="dialog-inhalt">
        {s?.fehler && <p className="fehler" role="alert">{s.fehler}</p>}
        {bild && kaputt !== bild ? <img src={bild} alt={k.name} onError={() => setKaputt(bild)} />
          : <span className="dialog-ohne-bild">Kein Bild</span>}
        {blaettern && (
          <div className="dialog-blaettern">
            <button type="button" aria-label="Vorherige Karte" disabled={index === 0} onClick={() => gehe(-1)}>‹</button>
            <span aria-live="polite">{index + 1} / {liste.length}</span>
            <button type="button" aria-label="Nächste Karte" disabled={index === letzte} onClick={() => gehe(1)}>›</button>
          </div>
        )}
        <h2>{k.name}</h2>
        <p className="dialog-set">{set ? sprung({ r: "katalog", m: "sets", set: set.id }, setInhalt, "set") : setInhalt}</p>
        <p>{k.selten ?? "Seltenheit unbekannt"}</p>

        <section className="dialog-gruppe dialog-maerkte" aria-labelledby="dialog-markt-titel">
          <h3 id="dialog-markt-titel">Preise &amp; Märkte</h3>
          <p>Cardmarket: {cent === undefined ? "Kein Preis verfügbar" : "~" + euro(cent)}</p>
          {cent30 !== undefined && (
            <p>30-Tage-Schnitt ~{euro(cent30)}{cent !== undefined && <> · <span className={cent > cent30 ? "positiv" : cent < cent30 ? "negativ" : ""}>
              {mitVorzeichen(cent - cent30)}</span></>}</p>
          )}
          {/* Erst zeigen, wenn klar ist, ob es Limitless gibt – sonst springt die Anordnung */}
          <div className="dialog-links" aria-busy={!sets}>{sets && <>
            <a className="markt cm" href={cardmarketLink(k, set?.kuerzel)} target="_blank" rel="noopener" aria-label="Auf Cardmarket suchen"><strong>Cardmarket</strong><small>suchen</small></a>
            {limitless && <a className="markt" href={limitless} target="_blank" rel="noopener" aria-label="Auf Limitless ansehen"><strong>Limitless</strong><small>Preisverlauf</small></a>}
            <a className="markt" href={ebay.verkauft} target="_blank" rel="noopener" aria-label="eBay: Verkauft"><strong>eBay</strong><small>verkauft</small></a>
            <a className="markt" href={ebay.angebote} target="_blank" rel="noopener" aria-label="eBay: Angebote"><strong>eBay</strong><small>Angebote</small></a>
          </>}</div>
        </section>

        {s && !n && (
          <section className="dialog-gruppe" aria-labelledby="dialog-wunsch-titel">
            <h3 id="dialog-wunsch-titel">Wunschliste</h3>
            <button type="button" aria-pressed={s.wunsch(k.id)} onClick={() => s.umschaltenWunsch(k.id)}>
              {s.wunsch(k.id) ? "♥ Auf der Wunschliste" : "♡ Auf Wunschliste"}</button>
          </section>
        )}

        <section className="dialog-gruppe" aria-labelledby="dialog-sprung-titel">
          <h3 id="dialog-sprung-titel">Springen zu</h3>
          <div className="dialog-links">
            {sprung({ r: "katalog", m: "sets", set: set?.id ?? k.set, karte: k.id }, "Im Katalog")}
            {dexe.flatMap(d => [
              sprung({ r: "katalog", m: "pokedex", dex: String(d) }, "Pokédex: " + pokemon(d)),
              sprung({ r: "katalog", m: "pokedex", dex: String(d), reihe: "1", vollbild: "1" }, `✦ Vollbilder: ${pokemon(d)}-Reihe`),
            ])}
          </div>
        </section>

        {s && (
          <section className="dialog-gruppe" aria-labelledby="dialog-sammlung-titel">
            <h3 id="dialog-sammlung-titel">Sammlung</h3>
            {n > 0 ? <>
              <div className="dialog-anzahl">Anzahl:
                <button type="button" aria-label="Anzahl verringern" disabled={n <= 1} onClick={() => s.setzeAnzahl(k.id, n - 1)}>−</button>
                <output aria-live="polite" aria-atomic="true"><strong>{n}</strong></output>
                <button type="button" aria-label="Anzahl erhöhen" disabled={n >= 99} onClick={() => s.setzeAnzahl(k.id, n + 1)}>+</button>
              </div>
              <button type="button" className="dialog-entfernen"
                      onClick={() => { if (entfernenFrage) { s.setzeAnzahl(k.id, 0); setEntfernenFrage(false); } else setEntfernenFrage(true); }}>
                {entfernenFrage ? "Wirklich aus der Sammlung entfernen?" : "🗑 Aus Sammlung entfernen"}</button>
            </> : <button type="button" className="primaer" onClick={() => {
              melde({ id: k.id, name: k.name, art: s.wunsch(k.id) ? "kauf" : "besitz" });
              if (s.wunsch(k.id)) s.umschaltenWunsch(k.id); // gekauft: Wunsch erledigt
              s.setzeAnzahl(k.id, 1);
            }}>+ Habe ich – zur Sammlung</button>}
            {speicher && name && seiten.length > 0 && (
              <div className="dialog-seite">
                <select aria-label="Binderseite" value={seite?.[0]} onChange={e => setSeiteId(e.target.value)}>
                  {seiten.map(([id, x]) => <option key={id} value={id}>{x.name}</option>)}
                </select>
                <button type="button" onClick={aufSeite}>Auf Binderseite legen</button>
              </div>
            )}
            <p role="status" aria-live="polite">{meldung}</p>
          </section>
        )}
        <button type="button" className="dialog-schliessen" onClick={schliessen}>Schließen</button>
      </div>
    </dialog>
  );
}
