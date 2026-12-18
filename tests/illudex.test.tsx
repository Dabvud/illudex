import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { App } from "../src/App";
import { leerePuffer } from "../src/daten/laden";
import { speicherImSpeicher } from "../src/sammlung/speicher";

const karte = (id: string, name: string, cent?: number, extra = {}) =>
  ({ id, nr: id.split("-")[1], name, bild: `https://assets.tcgdex.net/de/x/${id}`, set: id.split("-")[0], cent, ...extra });
const ILLUDEX = [
  { dex: 6, name: "Glurak", karten: [karte("sv03-223", "Glurak-ex", 5000), karte("sv06.5-090", "Glurak", 1200), karte("sv01-200", "Glurak", 800)] },
  { dex: 25, name: "Pikachu", karten: [karte("sv08-238", "Pikachu-ex", 300)] },
];
const ALLE = [...ILLUDEX.flatMap(e => e.karten),
  { id: "base1-58", nr: "58", name: "Pikachu", bild: "https://assets.tcgdex.net/en/base/base1/58", set: "base1", dex: [25] }];
let abrufe: string[];
const euroText = (t: string) => t.replace(/ /g, " ");

beforeEach(() => {
  leerePuffer();
  abrufe = [];
  localStorage.setItem("illudex.name", "max");
  vi.stubGlobal("fetch", vi.fn(async (url: string) => {
    abrufe.push(url);
    if (url.endsWith("illudex.json")) return new Response(JSON.stringify(ILLUDEX));
    if (url.endsWith("suche.json")) return new Response(JSON.stringify(ALLE));
    if (url.endsWith("bulk.json")) return new Response(JSON.stringify(bulkAus(ALLE))); // wie scripts/daten.ts
    return new Response("[]");
  }));
});
const bulkAus = (alle: typeof ALLE) => {
  const da = new Set(ILLUDEX.map(e => e.dex)), m = new Map<number, typeof ALLE>();
  for (const k of alle) for (const d of (k as { dex?: number[] }).dex ?? []) if (!da.has(d)) m.set(d, [...(m.get(d) ?? []), k]);
  return [...m].map(([dex, karten]) => ({ dex, karten }));
};
afterEach(() => { vi.unstubAllGlobals(); localStorage.clear(); });

test("grün nur bei Besitz, Stand mit Karten und Wert, keine Set-Datei beim Start", async () => {
  const sp = speicherImSpeicher();
  await sp.setzeBesitz("max", "sv06.5-090", true);
  render(<App speicherFabrik={async () => sp} />);
  const glurak = await screen.findByRole("button", { name: "#6 Glurak, im Besitz" });
  expect(glurak.closest("li")).toHaveClass("besitz");
  expect(screen.getByRole("button", { name: "#25 Pikachu" }).closest("li")).not.toHaveClass("besitz");
  expect(euroText(screen.getByText(/Pokémon ·/).textContent!)).toBe("1/2 Pokémon · 1 Karte · Wert ~12,00 €");
  expect(abrufe.some(u => u.includes("/set/"))).toBe(false);
});

test("Suche nach Name und Nummer, Akzente egal", async () => {
  render(<App speicherFabrik={async () => speicherImSpeicher()} />);
  const feld = await screen.findByRole("searchbox", { name: "Pokémon suchen" });
  await userEvent.type(feld, "glu");
  expect(screen.getByRole("button", { name: "#6 Glurak" })).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "#25 Pikachu" })).toBeNull();
  await userEvent.clear(feld);
  await userEvent.type(feld, "25");
  expect(screen.getByRole("button", { name: "#25 Pikachu" })).toBeInTheDocument();
});

test("Pokémon öffnen: eigene zuerst, dann fehlende günstigste; Abhaken; Zurück per Browser", async () => {
  const sp = speicherImSpeicher();
  await sp.setzeBesitz("max", "sv01-200", true);
  render(<App speicherFabrik={async () => sp} />);
  await userEvent.click(await screen.findByRole("button", { name: "#6 Glurak, im Besitz" }));
  expect(location.search).toContain("dex=6");
  expect(screen.getByText("1/3 Vollbilder")).toBeInTheDocument();
  const knoepfe = screen.getAllByRole("button", { name: /^Glurak(-ex)? \d+(, im Besitz)? ansehen$/ }).map(b => b.getAttribute("aria-label"));
  expect(knoepfe).toEqual(["Glurak 200, im Besitz ansehen", "Glurak 090 ansehen", "Glurak-ex 223 ansehen"]);
  // Tippen auf die Karte öffnet sie, ＋ fügt hinzu
  await userEvent.click(screen.getByRole("button", { name: "Glurak-ex 223 ansehen" }));
  expect(await screen.findByRole("link", { name: "Auf Cardmarket suchen" })).toBeInTheDocument();
  await userEvent.click(screen.getByRole("button", { name: "Schließen" }));
  await userEvent.click(screen.getByRole("button", { name: "Glurak-ex 223 zur Sammlung hinzufügen" }));
  await waitFor(() => expect(screen.getByText("2/3 Vollbilder")).toBeInTheDocument());
  history.back();
  expect(await screen.findByRole("button", { name: "#6 Glurak, im Besitz" })).toBeInTheDocument();
});

test("Im Katalog zeigen springt in den Pokédex", async () => {
  render(<App speicherFabrik={async () => speicherImSpeicher()} />);
  await userEvent.click(await screen.findByRole("button", { name: "#25 Pikachu" }));
  await userEvent.click(screen.getByRole("button", { name: "Im Katalog zeigen" }));
  const p = new URLSearchParams(location.search);
  expect([p.get("r"), p.get("m"), p.get("dex")]).toEqual(["katalog", "pokedex", "25"]);
});

test("Firebase nicht erreichbar: Meldung, Karten trotzdem da", async () => {
  render(<App speicherFabrik={() => Promise.reject(new Error("offline"))} />);
  expect(await screen.findByRole("button", { name: "#6 Glurak" })).toBeInTheDocument();
  expect(screen.getByRole("alert")).toHaveTextContent("Änderungen gelten nur bis zum Neuladen");
});

test("Generation in der Adresse, Stand je Gen im Auswahlfeld", async () => {
  const sp = speicherImSpeicher();
  await sp.setzeBesitz("max", "sv03-223", true);
  render(<App speicherFabrik={async () => sp} />);
  const auswahl = await screen.findByRole("combobox", { name: "Generation" });
  expect(screen.getByRole("option", { name: "Gen 1 (1–151) · 1/2" })).toBeInTheDocument();
  await userEvent.selectOptions(auswahl, "2");
  expect(location.search).toContain("gen=2");
  expect(screen.getByText(/^0\/0 Pokémon/)).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: /Glurak/ })).toBeNull();
});

test("♡ wünscht die günstigste Karte, „ab ~€“ auf der Kachel", async () => {
  const sp = speicherImSpeicher();
  render(<App speicherFabrik={async () => sp} />);
  const herz = await screen.findByRole("button", { name: /Günstigste Karte \(~8,00.€\)/ });
  expect(euroText(within(screen.getByRole("button", { name: "#6 Glurak" })).getByText(/fehlt/).textContent!)).toBe("fehlt · ab ~8,00 €");
  await userEvent.click(herz);
  await waitFor(() => expect(herz).toHaveAttribute("aria-pressed", "true"));
  let wunsch: Record<string, true> = {};
  sp.beobachte("max", s => { wunsch = s.wunsch; }, () => {});
  expect(Object.keys(wunsch)).toEqual(["sv01-200"]);
});

test("Alle fehlenden wünschen mit Rückfrage", async () => {
  const sp = speicherImSpeicher();
  render(<App speicherFabrik={async () => sp} />);
  await userEvent.click(await screen.findByRole("button", { name: "Alle fehlenden wünschen (2)" }));
  expect(screen.getByText(/2 Karten für fehlende Pokémon aller Generationen/)).toBeInTheDocument();
  await userEvent.click(screen.getByRole("button", { name: "Auf die Wunschliste" }));
  let wunsch: Record<string, true> = {};
  sp.beobachte("max", s => { wunsch = s.wunsch; }, () => {});
  expect(Object.keys(wunsch).sort()).toEqual(["sv01-200", "sv08-238"]);
});

test("Mit Budget vervollständigen: günstigste zuerst bis zum Budget", async () => {
  const sp = speicherImSpeicher();
  render(<App speicherFabrik={async () => sp} />);
  await userEvent.click(await screen.findByRole("button", { name: "Mit Budget vervollständigen" }));
  const feld = screen.getByRole("textbox", { name: "Budget in €" });
  await userEvent.type(feld, "5");
  expect(euroText(screen.getByText(/Pokémon für/).textContent!)).toBe("1 Pokémon für 3,00 € (Budget 5,00 €)");
  await userEvent.clear(feld);
  await userEvent.type(feld, "abc");
  expect(screen.getByText("Bitte ein gültiges Budget ab 0 € eingeben.")).toBeInTheDocument();
  await userEvent.clear(feld);
  await userEvent.type(feld, "11,5");
  await userEvent.click(screen.getByRole("button", { name: "Auf die Wunschliste (2)" }));
  let wunsch: Record<string, true> = {};
  sp.beobachte("max", s => { wunsch = s.wunsch; }, () => {});
  expect(Object.keys(wunsch).sort()).toEqual(["sv01-200", "sv08-238"]);
});

test("Schalter: normale Karte bzw. nur auf Englisch, wenn kein Vollbild", async () => {
  const sp = speicherImSpeicher();
  await sp.setzeBesitz("max", "base1-58", true);
  render(<App speicherFabrik={async () => sp} />);
  expect(await screen.findByRole("checkbox", { name: /^Bulk zeigen/ })).toBeChecked();
  const pikachu = await screen.findByRole("button", { name: "#25 Pikachu, normale Karte vorhanden" });
  expect(within(pikachu).getByText("nur auf Englisch")).toBeInTheDocument();
  expect(euroText(within(pikachu).getByText(/Vollbild ab/).textContent!)).toBe("Vollbild ab ~3,00 €");
});

test("Bulk: Pokémon ohne Vollbild bekommt ein Feld mit normaler Karte, Schalter blendet es aus", async () => {
  ALLE.push({ id: "base1-44", nr: "44", name: "Bisasam", bild: "https://assets.tcgdex.net/en/base/base1/44", set: "base1", dex: [1], cent: 50 } as never);
  render(<App speicherFabrik={async () => speicherImSpeicher()} />);
  const bisasam = await screen.findByRole("button", { name: "#1 Bisasam" });
  expect(within(bisasam).getByText("nur Bulk")).toBeInTheDocument();
  expect(abrufe.some(u => u.endsWith("suche.json"))).toBe(false); // Start braucht die große Suche nicht
  await userEvent.click(bisasam);
  await userEvent.click(await screen.findByRole("button", { name: "Bisasam 44 zur Sammlung hinzufügen" }));
  await userEvent.click(screen.getByRole("button", { name: "← Zurück zum Illudex" }));
  await userEvent.click(screen.getByRole("checkbox", { name: /^Bulk zeigen/ }));
  await waitFor(() => expect(screen.queryByRole("button", { name: /#1 Bisasam/ })).toBeNull());
  expect(localStorage.getItem("illudex.basis")).toBe("0");
  ALLE.pop();
});

test("Gen-Grenzen", async () => {
  const { gen } = await import("../src/ansichten/Illudex");
  expect([gen(151), gen(152), gen(494), gen(649), gen(650), gen(1025)]).toEqual([1, 2, 5, 5, 6, 9]);
});

test("Fenster: Hintergrund bleibt beim Ändern ruhig, Zurück schließt erst das Fenster", async () => {
  render(<App speicherFabrik={async () => speicherImSpeicher()} />);
  await userEvent.click(await screen.findByRole("button", { name: "#6 Glurak" }));
  await userEvent.click(await screen.findByRole("button", { name: "Glurak-ex 223 ansehen" }));
  const vorher = location.search;
  await userEvent.click(await screen.findByRole("button", { name: /Habe ich/ }));
  // dahinter noch unverändert
  expect(screen.getByRole("button", { name: "Glurak-ex 223 zur Sammlung hinzufügen", hidden: true })).toBeInTheDocument();
  history.back();
  await waitFor(() => expect(screen.queryByRole("button", { name: "Schließen" })).toBeNull());
  expect(location.search).toBe(vorher);
  expect(await screen.findByRole("button", { name: "Glurak-ex 223 aus der Sammlung nehmen" })).toBeInTheDocument();
});

test("＋ zeigt Rückmeldung mit Rückgängig, das den alten Stand wiederherstellt", async () => {
  const sp = speicherImSpeicher();
  await sp.setze("max", ["besitz", "sv01-200"], 3);
  render(<App speicherFabrik={async () => sp} />);
  await userEvent.click(await screen.findByRole("button", { name: "#6 Glurak, im Besitz" }));
  await userEvent.click(await screen.findByRole("button", { name: "Glurak 200 aus der Sammlung nehmen" }));
  expect(await screen.findByRole("status")).toHaveTextContent("Glurak aus der Sammlung genommen (3 Exemplare)");
  await userEvent.click(screen.getByRole("button", { name: "Rückgängig" }));
  expect(await screen.findByRole("button", { name: "Glurak 200 aus der Sammlung nehmen" })).toBeInTheDocument();
  let stand: unknown; sp.beobachte("max", s => { stand = s.besitz["sv01-200"]; }, () => {});
  await waitFor(() => expect(stand).toBe(3));
});

test("Pokémon-Detail: Nur fehlende; gewünschte Karte mit ＋ gilt als gekauft", async () => {
  const sp = speicherImSpeicher();
  await sp.setzeBesitz("max", "sv01-200", true);
  await sp.setze("max", ["wunsch", "sv03-223"], true);
  render(<App speicherFabrik={async () => sp} />);
  await userEvent.click(await screen.findByRole("button", { name: "#6 Glurak, im Besitz" }));
  await userEvent.click(await screen.findByRole("button", { name: /^Nur fehlende/ }));
  expect(screen.queryByRole("button", { name: "Glurak 200, im Besitz ansehen" })).toBeNull();
  await userEvent.click(screen.getByRole("button", { name: "Glurak-ex 223 zur Sammlung hinzufügen" }));
  expect(await screen.findByRole("status")).toHaveTextContent("Glurak-ex gekauft – von der Wunschliste genommen");
  let wunsch: unknown = true; sp.beobachte("max", s => { wunsch = s.wunsch["sv03-223"]; }, () => {});
  await waitFor(() => expect(wunsch).toBeUndefined());
});

test("Sammlung lädt nicht: klare Meldung statt leerer Sammlung, Erneut versuchen", async () => {
  const echt = speicherImSpeicher();
  let scheitern = true;
  const sp = { ...echt, beobachte: (n: string, ok: Parameters<typeof echt.beobachte>[1], fehler: Parameters<typeof echt.beobachte>[2]) => {
    if (scheitern) { fehler(new Error("weg")); return () => {}; }
    return echt.beobachte(n, ok, fehler);
  } };
  render(<App speicherFabrik={async () => sp} />);
  expect(await screen.findByText(/Sammlung konnte nicht geladen werden/)).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "#6 Glurak" })).toBeNull();
  scheitern = false;
  await userEvent.click(screen.getByRole("button", { name: "Erneut versuchen" }));
  expect(await screen.findByRole("button", { name: "#6 Glurak" })).toBeInTheDocument();
});
