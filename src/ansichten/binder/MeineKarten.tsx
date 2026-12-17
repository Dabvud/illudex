import { Skelett } from "../Skelett";
import { useEffect, useMemo, useRef, useState } from "react";
import { bildKlein, ladeAlle, ladeJson } from "../../daten/laden";
import { illudexReihenfolge } from "../../daten/namen";
import { form, formen } from "../../daten/form";
import namen from "../../daten/pokemon_namen.json";
import { euro, preis, usePreisStand } from "../../daten/preise";
import { suchtext } from "../../daten/suche";
import { useOrt } from "../../ort";
import type { Karte, SetInfo } from "../../typen";
import type { AnsichtProps } from "../props";

const arten: [string, RegExp][] = [
  ["Mega-ex", /^(?:Mega|M)[ -].*ex$/], ["ex", /[ -]ex$/], ["VSTAR", /VSTAR$/],
  ["VMAX", /VMAX$/], ["V-UNION", /V-UNION$/], ["V", /[ -]V$/],
  ["TAG TEAM", /&.*GX$/], ["GX", /[ -]GX$/], ["Mega-EX", /^(?:M|Mega)[ -].*EX$/],
  ["EX", /[ -]EX$/], ["BREAK", /BREAK$/], ["◇", /◇|Prism Star/],
  ["LV.X", /(?:LV\.\s?X|LVX)$/i], ["★", /[★☆]| Star$/i], ["Ohne Zusatz", /.*/],
];
const nummer = new Intl.Collator("de", { numeric: true });
const pokemon = namen.map((name, i) => ({ name, dex: i + 1, text: suchtext(name) }));
const rang = (k: Karte) => illudexReihenfolge(k.dex?.[0] ?? Infinity);

function useEinstellung(key: string, standard: string) {
  const pfad = "illudex.binder." + key;
  const [wert, setzen] = useState(() => localStorage.getItem(pfad) ?? standard);
  return [wert, (neu: string) => { setzen(neu); localStorage.setItem(pfad, neu); }] as const;
}

export function MeineKarten({ s, oeffnen }: AnsichtProps) {
  const [ort, setzeOrt] = useOrt();
  const [alle, setAlle] = useState<Karte[]>();
  const [sets, setSets] = useState<SetInfo[]>([]);
  const [fehler, setFehler] = useState(false);
  const [modus, setModus] = useEinstellung("darstellung", "binder");
  const [sort, setSort] = useEinstellung("sortierung", "set");
  const [preise, setPreise] = useEinstellung("preise", "1");
  const [bulk, setBulk] = useEinstellung("bulk", "1");
  const [fehlende, setFehlende] = useEinstellung("fehlende", "0");
  const [frage, setFrage] = useState("");
  const [dex, setDex] = useState<number>();
  const [formFilter, setFormFilter] = useState("Alle");
  const [limit, setLimit] = useState(180);
  const stand = usePreisStand();
  const raster = modus === "raster";
  const media = useMemo(() => window.matchMedia?.("(min-width: 900px)"), []);
  const [doppelt, setDoppelt] = useState(!!media?.matches);
  useEffect(() => {
    ladeAlle().then(setAlle, () => setFehler(true));
    ladeJson<SetInfo[]>("sets.json").then(setSets, () => setSets([]));
    const breite = () => setDoppelt(!!media?.matches);
    media?.addEventListener("change", breite);
    return () => media?.removeEventListener("change", breite);
  }, [media]);

  const q = suchtext(frage.trim()).replace(/^#/, "");
  const vorschlaege = q ? pokemon.filter(p => p.text.includes(q) || p.dex === Number(q)) : [];
  const treffer = vorschlaege.find(p => p.text === q || p.dex === Number(q));
  const { karten, gruppen, seiten, besitz, exemplare, wert, fehlt, versteckt } = useMemo(() => {
    const teile = new Map(sets.flatMap(set => set.teile.map(t => [t, set] as const)));
    let besitz = 0, exemplare = 0, wert = 0, fehlt = 0, versteckt = 0;
    const auswahl = (alle ?? []).filter(k => {
      const n = s.anzahl(k.id);
      if (!n && fehlende !== "1") return false;
      if (dex && (!k.dex?.includes(dex) || formFilter !== "Alle" && form(k.name) !== formFilter.toLowerCase())) return false;
      const cent = preis(k);
      if (!dex && bulk === "0" && !k.vollbild && cent !== undefined && cent < 100) {
        if (n) versteckt++;
        return false;
      }
      if (n) { besitz++; exemplare += n; wert += n * (cent ?? 0); }
      else fehlt += cent ?? 0;
      return true;
    });
    auswahl.sort((a, b) => {
      if (sort === "wert") return (preis(b) ?? -1) - (preis(a) ?? -1);
      if (sort === "dex") return rang(a) - rang(b);
      const x = teile.get(a.set), y = teile.get(b.set);
      return (y?.erschienen ?? "").localeCompare(x?.erschienen ?? "")
        || (x?.id ?? a.set).localeCompare(y?.id ?? b.set, "de")
        || Number(a.set !== x?.id) - Number(b.set !== y?.id)
        || a.set.localeCompare(b.set, "de") || nummer.compare(a.nr, b.nr);
    });
    const fach = arten.map((): Karte[] => []);
    for (const k of auswahl) {
      const index = sort === "art" ? arten.findIndex(([, re]) => re.test(k.name.trim())) : 0;
      fach[index].push(k);
    }
    const seiten: { art: string; karten: Karte[] }[] = [];
    const gruppen = fach.flatMap((gruppe, i) => {
      if (!gruppe.length) return [];
      const start = seiten.length;
      for (let j = 0; j < gruppe.length; j += 9) seiten.push({ art: arten[i][0], karten: gruppe.slice(j, j + 9) });
      return [{ name: arten[i][0], start, gruppe }];
    });
    return { karten: fach.flat(), gruppen, seiten, besitz, exemplare, wert, fehlt, versteckt };
  }, [alle, sets, s.anzahl, sort, dex, formFilter, bulk, fehlende, stand]);

  const schritt = doppelt ? 2 : 1;
  const start = Math.floor(Math.max(0, Math.min(seiten.length - 1, Number(ort.bs) - 1 || 0)) / schritt) * schritt;
  const springen = (i: number) => {
    if (i >= 0 && i < seiten.length) setzeOrt({ bs: String(i + 1) });
  };
  const reset = () => { setLimit(180); if (ort.bs) setzeOrt({ bs: null }, true); };
  function filtern(text: string) {
    setFrage(text);
    const eingabe = suchtext(text.trim());
    const nummer = /^#?\d+$/.test(eingabe) ? Number(eingabe.replace("#", "")) : undefined;
    const neu = nummer ?? pokemon.find(p => p.text === eingabe)?.dex;
    if (eingabe && neu === undefined) return;
    setDex(neu);
    setFormFilter("Alle");
    reset();
  }
  useEffect(() => {
    if (raster) return;
    function taste(e: KeyboardEvent) {
      if (e.altKey || e.ctrlKey || e.metaKey || document.querySelector("dialog[open], [role=dialog]") ||
          (e.target instanceof Element && e.target.closest("input,select,textarea,[contenteditable]"))) return;
      if (e.key === "ArrowRight") springen(start + schritt);
      if (e.key === "ArrowLeft") springen(start - schritt);
    }
    window.addEventListener("keydown", taste);
    return () => window.removeEventListener("keydown", taste);
  });
  const wisch = useRef<React.PointerEvent | null>(null);
  const gewischt = useRef(false);

  function karte(k: Karte) {
    const n = s.anzahl(k.id), bild = bildKlein(k);
    return <li key={k.id}>
      <button className={"binder-fach " + (n ? "binder-eigen" : "binder-fehlt")}
        aria-label={[k.name, k.set, k.nr, n ? n + "×" : "fehlt", preise === "1" ? euro(preis(k)) : ""].join(" ").trim()}
        onClick={() => oeffnen(k, karten)}>
        {bild ? <img src={bild} alt="" draggable={false} loading="lazy" /> : <span className="binder-platzhalter">{k.name} {k.nr}</span>}
        {n !== 1 && <span className="binder-anzahl">{n ? n + "×" : "Fehlt"}</span>}
        {preise === "1" && <span className="binder-preis">{euro(preis(k))}</span>}
      </button>
    </li>;
  }

  if (fehler) return <p role="alert">Kartenliste konnte nicht geladen werden.</p>;
  if (!alle) return <Skelett />;
  return <section className="binder-auto">
    <div className="binder-werkzeug">
      <button aria-pressed={!raster} onClick={() => { setModus("binder"); reset(); }}>Binder</button>
      <button aria-pressed={raster} onClick={() => { setModus("raster"); reset(); }}>Raster</button>
      <label>Sortierung <select value={sort} onChange={e => { setSort(e.target.value); reset(); }}>
        <option value="set">Set</option><option value="art">Kartenart</option>
        <option value="dex">Pokédex-Nr.</option><option value="wert">Wert</option>
      </select></label>
      <label>Pokémon <input type="search" enterKeyHint="search" autoComplete="off" autoCapitalize="none" autoCorrect="off" spellCheck={false}
          value={frage} placeholder="Name oder Nummer"
        onChange={e => filtern(e.target.value)} /></label>
    </div>
    {q && !treffer && <div className="binder-werkzeug">
      {vorschlaege.slice(0, 8).map(p => <button key={p.dex} onClick={() => filtern(p.name)}>#{p.dex} {p.name}</button>)}
      {!vorschlaege.length && "Keine Treffer."}
    </div>}
    {!!dex && <div className="binder-werkzeug" role="group" aria-label="Form">
      <strong>#{String(dex).padStart(3, "0")} {namen[dex - 1]}</strong>
      {formen.map(f => <button key={f} aria-pressed={formFilter === f}
        onClick={() => { setFormFilter(f); reset(); }}>{f}</button>)}
    </div>}
    <div className="binder-schalter" role="group" aria-label="Anzeige">
      <label><input type="checkbox" checked={preise === "1"} onChange={e => setPreise(e.target.checked ? "1" : "0")} /> Preise zeigen</label>
      <label><input type="checkbox" checked={bulk === "1"} disabled={!!dex}
        onChange={e => { setBulk(e.target.checked ? "1" : "0"); reset(); }} /> Bulk zeigen (Grundset unter 1 €)</label>
      <label><input type="checkbox" checked={fehlende === "1"}
        onChange={e => { setFehlende(e.target.checked ? "1" : "0"); reset(); }} /> Fehlende zeigen</label>
    </div>
    <div aria-live="polite">{besitz} {besitz === 1 ? "Karte" : "Karten"}{exemplare !== besitz && " (" + exemplare + " Exemplare)"}
      {" · Wert ~"}{euro(wert)}{fehlt > 0 && " · fehlt noch ~" + euro(fehlt)}
      {versteckt > 0 && " · " + versteckt + " Bulk ausgeblendet"}</div>
    {!karten.length ? <p className="leise">Hier sind noch keine Karten. Wähle eine andere Ansicht oder zeige fehlende Karten.</p>
      : raster ? <>
        {gruppen.map(({ name, gruppe }) => <div key={name}>
          {sort === "art" && <h3>{name}</h3>}
          <ul className="raster">{gruppe.slice(0, limit).map(karte)}</ul>
        </div>)}
        {gruppen.some(g => g.gruppe.length > limit) && <button onClick={() => setLimit(limit + 180)}>Mehr zeigen</button>}
      </> : <>
        {sort === "art" && <nav className="binder-werkzeug" aria-label="Kartenart">
          {gruppen.map(({ name, start: i, gruppe }) => <button key={name} onClick={() => springen(i)}
            aria-pressed={i < start + schritt && i + Math.ceil(gruppe.length / 9) > start}>{name} ({gruppe.length})</button>)}
        </nav>}
        <div className="binder-blatt">
          <button aria-label="Zurück" disabled={!start} onClick={() => springen(start - schritt)}>←</button>
          <span aria-live="polite">Seite {start + 1}/{seiten.length}{doppelt && start + 1 < seiten.length && " · " + (start + 2) + "/" + seiten.length}</span>
          <button aria-label="Weiter" disabled={start + schritt >= seiten.length} onClick={() => springen(start + schritt)}>→</button>
        </div>
        <div className="binder-buch" onPointerDown={e => { gewischt.current = false; wisch.current = e; }}
          onPointerCancel={() => { wisch.current = null; }}
          onPointerUp={e => {
            const von = wisch.current;
            wisch.current = null;
            if (!von || von.pointerId !== e.pointerId) return;
            const dx = e.clientX - von.clientX;
            if (Math.abs(dx) >= 45 && Math.abs(dx) > Math.abs(e.clientY - von.clientY) * 1.5) {
              gewischt.current = true;
              springen(start + (dx < 0 ? schritt : -schritt));
            }
          }} onClickCapture={e => { if (gewischt.current && e.detail) e.stopPropagation(); }}>
          {seiten.slice(start, start + schritt).map((seite, i) =>
            <div key={start + i}>
              {sort === "art" && <h3 className="binder-kopf">{seite.art}</h3>}
              <ol className="binder-raster" aria-label={"Seite " + (start + i + 1)}>
                {seite.karten.map(karte)}
                {Array.from({ length: 9 - seite.karten.length }, (_, j) => <li aria-hidden key={"leer" + j} className="binder-fach binder-leer" />)}
              </ol>
            </div>)}
        </div>
      </>}
  </section>;
}
