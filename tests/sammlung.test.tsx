import { fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MeineSammlung } from "../src/ansichten/MeineSammlung";
import { kategorien } from "../src/daten/kategorien";
import { leerePuffer } from "../src/daten/laden";
import { speicherImSpeicher } from "../src/sammlung/speicher";
import { useSammlung } from "../src/sammlung/useSammlung";
import { kartenSchluessel } from "../src/sammlung/schluessel";

const a = { id: "sv09-1", set: "sv09", name: "Ns Zoroark-ex", nr: "1", selten: "Ultra Selten", bild: null, cent: 250, cent30: 200 };
const b = { ...a, id: "sv09-2", nr: "2", name: "Mew", dex: [2, 1026], selten: "LEGENDE", cent: 125 };
const c = { ...b, id: "swsh9tg-3", set: "swsh9tg", name: "Bisasam", nr: "3", dex: [1], cent: 75 };
const oeffnen = vi.fn();

async function start(sa: string, basis = "1", anzahl = 2, mitPreis = true) {
  history.replaceState(null, "", "/?r=sammlung&sa=" + sa);
  localStorage.clear();
  localStorage.setItem("illudex.basis", basis);
  leerePuffer();
  vi.stubGlobal("fetch", vi.fn(async (url: string) => Response.json(url.endsWith("sets.json")
    ? [{ id: "sv09", name: "Testset", erschienen: "2025-03-28", teile: ["sv09", "swsh9tg"] }]
    : url.endsWith("illudex.json") ? [{ dex: 1, karten: [a] }] : [a, b, mitPreis ? c : { ...c, cent: undefined }])));
  const speicher = speicherImSpeicher();
  await speicher.setze("Sam", ["besitz", kartenSchluessel(a.id)], anzahl);
  await speicher.setzeBesitz("Sam", b.id, true);
  function Ansicht() {
    return <MeineSammlung name="Sam" speicher={speicher} s={useSammlung(speicher, "Sam")} oeffnen={oeffnen} />;
  }
  render(<Ansicht />);
  expect(screen.getByText("Illudex").parentElement).toHaveTextContent("…");
  await screen.findByText("2 begonnen");
}
afterEach(() => vi.unstubAllGlobals());

test("Trainer-Pokémon nur mit Trainer, Ultra Selten und passendem Set", () => {
  const passt = kategorien.find(k => k.id === "trainer-pokemon")!.passt;
  expect([a, { ...a, name: "Mamutel-ex" }, { ...a, set: "sv11" }, { ...a, selten: "Promo" }].map(passt))
    .toEqual([true, false, false, false]);
});

test("Fast komplett zählt Untersets, öffnet das Raster und reagiert auf Besitz", async () => {
  await start("fast");
  expect(screen.getByText("Komplett ✓")).toBeVisible();
  expect(screen.getByText(/2\/3 · noch 1 Karte · fehlt noch ~0,75/)).toBeVisible();
  expect(screen.getByText(/zusammen noch ~0,75 €/)).toBeVisible();
  await userEvent.click(screen.getAllByText("Ansehen")[0]);
  expect(location.search).toContain("kat=sv09");
  fireEvent.click(await screen.findByLabelText("Bisasam 3 zur Sammlung hinzufügen"));
  await screen.findByText(/3\/3 · komplett/);
  fireEvent.click(screen.getByText("Fast komplett"));
  expect(await screen.findByText("0 offen")).toBeVisible();
});

test("Unbekannte Restkosten für Set, Kategorie und gemeinsame Summe", async () => {
  await start("fast", "1", 2, false);
  expect(screen.getAllByText(/Restkosten unbekannt/)).toHaveLength(3);
  expect(screen.queryByText(/~0,00/)).toBeNull();
});

test("Wert mit Exemplaren, Trends und Blättern nur in der gewählten Liste", async () => {
  await start("auswertung");
  expect(screen.getByText("Sammlungswert").parentElement).toHaveTextContent("Sammlungswert~6,25 €");
  expect(screen.getByText(/2 Karten · 3 Exemplare/)).toBeVisible();
  expect(screen.queryByText(/0 ohne Preis/)).toBeNull();
  expect(screen.getByText(/Summe der Extras: 2,50/)).toBeVisible();
  const steigt = within(screen.getByText("Steigt gerade").parentElement!);
  fireEvent.click(steigt.getByText(a.name));
  expect(oeffnen).toHaveBeenCalledWith(a, [a]);
  expect(screen.getByText(/-37,5 %/)).toBeVisible();
});

test.each([["1", "2/2"], ["0", "1/1"]])("Illudex mit Basis %s und einfache Exemplare", async (basis, stand) => {
  await start("auswertung", basis, 1);
  expect(screen.getByText("Illudex").parentElement).toHaveTextContent(stand);
  expect(screen.getByText("Anzahl Karten").parentElement).toHaveTextContent(/^Anzahl Karten2 Karten$/);
});

test("Meine Pokémon merkt und entfernt Einträge", async () => {
  await start("");
  fireEvent.change(screen.getByLabelText("Pokémon auswählen"), { target: { value: "1" } });
  fireEvent.click(screen.getByText("← Zurück zur Pokémon-Auswahl"));
  fireEvent.click(screen.getByLabelText("Bisasam entfernen"));
  expect(screen.queryByLabelText("Bisasam entfernen")).toBeNull();
  expect(localStorage.getItem("illudex.sammlung.pokemon.Sam")).toBe("[]");
});

test("Kategorie öffnet genau ein Raster mit Exemplaren und Preisabruf", async () => {
  await start("kategorien");
  const zeile = screen.getByText("Trainer-Pokémon (Ultra Rare)").closest("article")!;
  fireEvent.click(within(zeile).getByText("Ansehen"));
  expect(screen.getByText("2×")).toBeVisible();
  expect(screen.getByText("Preise aktualisieren")).toBeEnabled();
  expect(screen.queryByLabelText("Bisasam 3")).toBeNull();
});

test("Preisabruf der Auswertung berücksichtigt nur eigene Karten und zeigt Fortschritt", async () => {
  await start("auswertung");
  const abruf = vi.fn(async () => Response.json({}));
  vi.stubGlobal("fetch", abruf);
  fireEvent.click(screen.getByText("Preise aktualisieren"));
  expect(screen.getByText("Preise aktualisieren 0/2")).toBeDisabled();
  expect(await screen.findByText("Preise aktualisieren")).toBeEnabled();
  expect(abruf).toHaveBeenCalledTimes(2);
});
