import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Pokedex } from "../src/ansichten/Pokedex";
import { leerePuffer } from "../src/daten/laden";
import { speicherImSpeicher, type Speicher } from "../src/sammlung/speicher";
import { useSammlung } from "../src/sammlung/useSammlung";
import { reiheAus } from "../scripts/pokeapi";

const karte = (id: string, name: string, dex: number[], extra = {}) =>
  ({ id, nr: id.split("-")[1], name, bild: `https://assets.tcgdex.net/de/x/${id}`, set: id.split("-")[0], dex, ...extra });
const ALLE = [karte("sv01-001", "Bisasam", [1]), karte("sv01-002", "Bisaknosp", [2]), karte("sv02-003", "Bisaflor", [3], { vollbild: true }),
  karte("sv02-004", "Bisasam", [1]), karte("sv03-025", "Pikachu", [25])];

function Mit({ sp }: { sp: Speicher }) {
  const s = useSammlung(sp, "max");
  return <Pokedex name="max" speicher={sp} s={s} oeffnen={() => {}} />;
}
const zeile = (dex: number) => document.querySelector<HTMLButtonElement>(`[data-pokemon="${dex}"]`);
const liste = () => screen.findByText(/^\d+ Pokémon$/);

beforeEach(() => {
  leerePuffer();
  vi.stubGlobal("fetch", vi.fn(async (url: string) => {
    if (url.endsWith("suche.json")) return new Response(JSON.stringify(ALLE));
    if (url.endsWith("reihen.json")) return new Response(JSON.stringify({ 1: [1, 2, 3], 2: [1, 2, 3], 3: [1, 2, 3] }));
    if (url.endsWith("sets.json")) return new Response("[]");
    return new Response("{}", { status: 404 });
  }));
  history.replaceState(null, "", "/?r=katalog&m=pokedex");
});
afterEach(() => vi.unstubAllGlobals());

test("Liste 1–1025 mit Sprite, Kartenzahl, ✓ und Stand je Gen", async () => {
  const sp = speicherImSpeicher();
  await sp.setzeBesitz("max", "sv01-001", true);
  render(<Mit sp={sp} />);
  expect(await liste()).toHaveTextContent("1025 Pokémon");
  expect(document.querySelectorAll("[data-pokemon]")).toHaveLength(120);
  await userEvent.click(screen.getByText("Mehr zeigen (noch 905)"));
  expect(document.querySelectorAll("[data-pokemon]")).toHaveLength(240);
  await userEvent.click(zeile(200)!);
  await userEvent.click(screen.getByText("← Zurück zum Pokédex"));
  await liste();
  expect(zeile(200)).toBeInTheDocument();
  expect(document.querySelectorAll("[data-pokemon]")).toHaveLength(240);
  expect(zeile(1)).toHaveTextContent("#001 Bisasam2 Karten · 1 ✓");
  expect(zeile(1)!.querySelector("img")).toHaveAttribute("src", "https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/1.png");
  expect(zeile(4)).toHaveClass("pokedex-leer");
  expect(screen.getByText("Gen 1 (1–151) · 1/151")).toBeInTheDocument();
  expect(screen.getByText("1 von 1025 Pokémon mit Karte (0 %)")).toBeInTheDocument();
  await userEvent.selectOptions(screen.getByLabelText("Generation", { selector: "select" }), "1");
  expect(screen.getByText("1 von 151 Pokémon mit Karte (1 %)")).toBeInTheDocument();
  expect(location.search).toContain("gen=1");
}, 30000);

test("Der Wächter lädt beim Einblenden weitere 120 Pokémon", async () => {
  let sichtbar: () => void;
  const observe = vi.fn();
  vi.stubGlobal("IntersectionObserver", class {
    constructor(callback: (entries: { isIntersecting: boolean }[]) => void) {
      sichtbar = () => callback([{ isIntersecting: true }]);
    }
    observe = observe;
    disconnect() {}
  });
  render(<Mit sp={speicherImSpeicher()} />);
  await liste();
  expect(observe).toHaveBeenCalledWith(screen.getByText("Mehr zeigen (noch 905)"));
  act(() => sichtbar());
  expect(document.querySelectorAll("[data-pokemon]")).toHaveLength(240);
});

test("Nur fehlende und Filter nach Name/Nummer; Victini am Ende von Gen 5", async () => {
  const sp = speicherImSpeicher();
  await sp.setzeBesitz("max", "sv01-001", true);
  render(<Mit sp={sp} />);
  await liste();
  const gen = screen.getByLabelText("Generation", { selector: "select" });
  await userEvent.selectOptions(gen, "5");
  await userEvent.click(screen.getByText(/^Mehr zeigen/));
  expect([...document.querySelectorAll("[data-pokemon]")].at(-1)).toHaveTextContent("#494 Victini");
  await userEvent.selectOptions(gen, "1"); // kleinere Liste, damit Tippen in jsdom schnell bleibt
  await userEvent.click(screen.getByLabelText("Nur fehlende"));
  expect(zeile(1)).toBeNull();
  expect(screen.getByText("150 Pokémon")).toBeInTheDocument();
  const feld = screen.getByLabelText("Pokémon filtern");
  await userEvent.type(feld, "pikach");
  expect(screen.getByText("1 Pokémon")).toBeInTheDocument();
  await userEvent.clear(feld);
  await userEvent.type(feld, "#025");
  expect(zeile(25)).not.toBeNull();
  expect(screen.getByText("1 Pokémon")).toBeInTheDocument();
}, 30000);

test("Klick zeigt alle Karten des Pokémon, Zurück zur Liste", async () => {
  render(<Mit sp={speicherImSpeicher()} />);
  await liste();
  await userEvent.click(zeile(1)!);
  expect(screen.getByRole("heading", { name: "Bisasam" })).toBeInTheDocument();
  expect(screen.getByText("2 Karten")).toBeInTheDocument();
  await userEvent.click(screen.getByRole("button", { name: "Bisasam 001 zur Sammlung hinzufügen" }));
  await waitFor(() => expect(screen.getByRole("button", { name: "Bisasam 001, im Besitz" })).toBeInTheDocument());
  await userEvent.click(screen.getByRole("button", { name: "← Zurück zum Pokédex" }));
  await liste();
  expect(zeile(1)).toHaveTextContent("1 ✓");
}, 30000);

test("Entwicklungsreihe per Knopf und per Strg+Klick, Chips mit Mini-Sprites", async () => {
  render(<Mit sp={speicherImSpeicher()} />);
  await liste();
  await userEvent.click(zeile(2)!);
  await userEvent.click(screen.getByRole("button", { name: "Ganze Entwicklungsreihe" }));
  expect(await screen.findByRole("heading", { name: "Bisaknosp · Entwicklungsreihe" })).toBeInTheDocument();
  const chips = screen.getByRole("group", { name: "Pokémon der Entwicklungsreihe filtern" });
  expect(within(chips).getByRole("button", { name: "Alle (4)" })).toBeInTheDocument();
  expect(chips.querySelectorAll("img")).toHaveLength(3);
  await userEvent.click(within(chips).getByRole("button", { name: "Bisaflor (1)" }));
  expect(screen.getByText("1 Karten")).toBeInTheDocument();
  await userEvent.click(screen.getByRole("button", { name: "Nur Bisaknosp" }));
  await userEvent.click(screen.getByRole("button", { name: "← Zurück zum Pokédex" }));
  await liste();
  const user = userEvent.setup();
  await user.keyboard("{Control>}");
  await user.click(zeile(3)!);
  await user.keyboard("{/Control}");
  expect(new URLSearchParams(location.search).get("reihe")).toBe("1");
  expect(await screen.findByRole("heading", { name: "Bisaflor · Entwicklungsreihe" })).toBeInTheDocument();
}, 30000);

test("vollbild=1 (Fullarts der Reihe) zeigt nur Vollbilder", async () => {
  history.replaceState(null, "", "/?r=katalog&m=pokedex&dex=1&reihe=1&vollbild=1");
  render(<Mit sp={speicherImSpeicher()} />);
  expect(await screen.findByRole("button", { name: "Bisaflor 003" })).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Bisasam 001" })).toBeNull();
});

test("PokeAPI-Kette mit Verzweigung, nur 1–1025", () => {
  const k = (n: number, ...kinder: object[]) => ({ species: { url: `https://pokeapi.co/api/v2/pokemon-species/${n}/` }, evolves_to: kinder });
  expect(reiheAus(k(133, k(134), k(135), k(196)) as never).sort((a, b) => a - b)).toEqual([133, 134, 135, 196]);
  expect(reiheAus(k(1, k(2, k(3)), k(2000)) as never)).toEqual([1, 2, 3]);
});
