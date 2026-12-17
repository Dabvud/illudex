import { act, fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { KartenRaster } from "../src/ansichten/KartenRaster";
import { leerePuffer } from "../src/daten/laden";
import type { Karte } from "../src/typen";

const k = (id: string, nr: string, selten: string, cent?: number): Karte => ({ id, nr, name: "Karte", bild: null, set: "sv08", selten, cent });
const KARTEN = [k("sv08-001", "001", "Häufig", 10), k("sv08-002", "002", "Selten, besondere Illustration", 5000), k("sv08-003", "003", "Doppelselten")];
const reihe = () => within(screen.getByRole("list")).getAllByRole("listitem").map(li => li.querySelector(".raster-info")!.textContent);

beforeEach(() => {
  leerePuffer(); localStorage.clear();
  vi.stubGlobal("fetch", vi.fn(async (url: string) => Response.json(url.includes("tcgdex")
    ? { pricing: { cardmarket: { avg7: 1.5, avg30: 1 } } }
    : [{ id: "sv08", name: "Stürmische Funken", kuerzel: "SSP", erschienen: "2024-11-08", teile: ["sv08"] }])));
});
afterEach(() => vi.unstubAllGlobals());

test("Preis und Kürzel unter jeder Karte, Preis-Sortierung ↓ zuerst, ohne Preis ans Ende, gespeichert", async () => {
  render(<KartenRaster karten={KARTEN} besitz={() => false} umschalten={() => {}} anzahl={id => (id === "sv08-001" ? 2 : 0)} />);
  expect(await screen.findByText("SSP 001 · 2024")).toBeInTheDocument();
  expect(screen.getByText("~50,00 €")).toBeInTheDocument();
  expect(screen.getByText("Preis unbekannt")).toBeInTheDocument();
  expect(screen.getByText("2×")).toBeInTheDocument();
  expect(within(screen.getByRole("list")).getByText("SIR")).toHaveAttribute("title", "Selten, besondere Illustration");
  await userEvent.click(screen.getByRole("button", { name: "Preis" }));
  expect(reihe()).toEqual(["SSP 002 · 2024", "SSP 001 · 2024", "SSP 003 · 2024"]);
  await userEvent.click(screen.getByRole("button", { name: "Preis ↓" }));
  expect(reihe()).toEqual(["SSP 001 · 2024", "SSP 002 · 2024", "SSP 003 · 2024"]);
  expect(JSON.parse(localStorage.getItem("illudex.sortierung")!)).toEqual({ art: "preis", auf: true });
});

test("Seltenheits-Chips und nur fehlende filtern", async () => {
  render(<KartenRaster karten={KARTEN} besitz={id => id === "sv08-001"} umschalten={() => {}} />);
  await userEvent.click(screen.getByText("Filter & Aktionen"));
  const chips = within(screen.getByRole("group", { name: /Seltenheiten/ })).getAllByRole("button").map(b => b.textContent);
  expect(chips).toEqual(["C", "RR", "SIR"]);
  await userEvent.click(screen.getByRole("button", { name: "RR" }));
  expect(screen.getAllByRole("listitem")).toHaveLength(1);
  await userEvent.click(screen.getByRole("button", { name: "RR" }));
  await userEvent.click(screen.getByRole("button", { name: "Nur fehlende" }));
  expect(screen.getAllByRole("listitem")).toHaveLength(2);
});

test("Auswählen: alle fehlenden wählen und als vorhanden markieren", async () => {
  const umschalten = vi.fn();
  render(<KartenRaster karten={KARTEN} besitz={id => id === "sv08-001"} umschalten={umschalten} />);
  await userEvent.click(screen.getByText("Filter & Aktionen"));
  await userEvent.click(screen.getByRole("button", { name: "Auswählen" }));
  await userEvent.click(screen.getByRole("button", { name: "Karte 002, auswählen oder abwählen" }));
  expect(screen.getByRole("button", { name: "Als vorhanden markieren (1)" })).toBeEnabled();
  await userEvent.click(screen.getByRole("button", { name: "Alle fehlenden auswählen (2)" }));
  await userEvent.click(screen.getByRole("button", { name: "Als vorhanden markieren (2)" }));
  expect(umschalten.mock.calls.map(c => c[0])).toEqual(["sv08-002", "sv08-003"]);
  expect(screen.getByRole("button", { name: "Als vorhanden markieren (0)" })).toBeDisabled();
});

test("Preise aktualisieren holt Live-Preise für die sichtbaren Karten", async () => {
  render(<KartenRaster karten={[k("sv08-099", "099", "Häufig")]} besitz={() => false} umschalten={() => {}} />);
  await userEvent.click(screen.getByText("Filter & Aktionen"));
  await userEvent.click(screen.getByRole("button", { name: "Preise aktualisieren" }));
  expect(await screen.findByText("~1,50 €")).toBeInTheDocument();
  expect(screen.getByRole("status")).toHaveTextContent("1 von 1 Preisen aktualisiert");
  expect(fetch).toHaveBeenCalledWith("https://api.tcgdex.net/v2/de/cards/sv08-099");
  expect(screen.getByRole("button", { name: "Preise aktualisieren" })).toBeEnabled();
});

test("Aktive Filter öffnen die Werkzeuge und lassen sich bei leerem Raster zurücksetzen", async () => {
  localStorage.setItem("illudex.nurVollbild", "1");
  render(<KartenRaster karten={KARTEN} besitz={() => true} umschalten={() => {}} />);
  expect(screen.getByText("Filter & Aktionen (1)").parentElement).toHaveAttribute("open");
  await userEvent.click(screen.getByText("Nur fehlende"));
  await userEvent.click(screen.getByText("RR"));
  expect(screen.getByText("Filter & Aktionen (3)")).toBeVisible();
  expect(screen.getByText("Keine Karten für diese Filter.")).toBeVisible();
  await userEvent.click(screen.getByText("Filter zurücksetzen"));
  expect(reihe()).toHaveLength(3);
  expect(localStorage.getItem("illudex.nurVollbild")).toBeNull();
});

test("Fehlende Preisdaten behalten den Wochenpreis und melden den Fehler vier Sekunden", async () => {
  render(<KartenRaster karten={KARTEN.slice(0, 1)} besitz={() => false} umschalten={() => {}} />);
  await screen.findByText("SSP 001 · 2024");
  vi.stubGlobal("fetch", async () => Response.json({ pricing: { cardmarket: {} } }));
  vi.useFakeTimers();
  try {
    fireEvent.click(screen.getByText("Filter & Aktionen"));
    await act(async () => { fireEvent.click(screen.getByText("Preise aktualisieren")); });
    expect(screen.getByText("~0,10 €")).toBeVisible();
    expect(screen.getByRole("status")).toHaveTextContent("Preise konnten nicht geladen werden – später erneut versuchen");
    act(() => vi.advanceTimersByTime(4000));
    expect(screen.queryByRole("status")).toBeNull();
  } finally { vi.useRealTimers(); }
});
