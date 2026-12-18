import { render, screen, fireEvent, within } from "@testing-library/react";
import { beforeEach, expect, test, vi } from "vitest";
import { Sets, zaehleJeSet } from "../src/ansichten/Sets";
import { leerePuffer } from "../src/daten/laden";
import { speicherImSpeicher, type Speicher } from "../src/sammlung/speicher";
import { useSammlung } from "../src/sammlung/useSammlung";
import type { Karte, SetInfo } from "../src/typen";

const sets: SetInfo[] = [
  { id: "sv06.5", name: "Nebel der Sagen", serie: "Karmesin & Purpur", erschienen: "2024-08-02", logo: null, anzahl: 2, kuerzel: "SFA", teile: ["sv06.5"] },
  { id: "sv06", name: "Maskerade im Zwielicht", serie: "Karmesin & Purpur", erschienen: "2024-05-24", logo: null, anzahl: 3, kuerzel: "TWM", teile: ["sv06"] },
];
const karte = (set: string, nr: string, name: string): Karte => ({ id: `${set}-${nr}`, nr, name, bild: null, set });
const sv06 = [karte("sv06", "001", "Tangela"), karte("sv06", "002", "Tangoloss"), karte("sv06", "003", "Pinsir")];

let dateien: Record<string, unknown>;
beforeEach(() => {
  leerePuffer();
  dateien = { "sets.json": sets, "set/sv06.json": sv06 };
  vi.stubGlobal("fetch", vi.fn(async (url: string) => {
    const pfad = url.replace(/^.*daten\//, "");
    return pfad in dateien ? new Response(JSON.stringify(dateien[pfad])) : new Response("", { status: 404 });
  }));
});

const dialog = vi.fn();
test("Fehlender Wert zählt alle Karten inklusive Galerie", async () => {
  dateien["sets.json"] = [sets[0], { ...sets[1], teile: ["sv06", "galerie"] }];
  dateien["suche.json"] = [
    { ...karte("galerie", "GG01", "Mew"), cent: 50 },
    { ...sv06[0], cent: 600 }, { ...sv06[1], vollbild: true, cent: 200 },
    { ...karte("sv06.5", "001", "Mew"), cent: 300 },
  ];
  await mitBesitz();
  fireEvent.change(await screen.findByLabelText("Sets sortieren"), { target: { value: "wert" } });
  const liste = await screen.findAllByRole("listitem");
  expect(liste[1]).toHaveTextContent("Maskerade");
  expect(liste[1]).toHaveTextContent("Fehlender Wert 8,50 €");
  expect(liste[0]).toHaveTextContent("Fehlender Wert 3,00 €");
});
function Huelle({ sp }: { sp: Speicher }) {
  const s = useSammlung(sp, "max");
  return <Sets name="max" speicher={sp} s={s} oeffnen={dialog} />;
}

async function mitBesitz(...ids: string[]) {
  const sp = speicherImSpeicher();
  for (const id of ids) await sp.setzeBesitz("max", id, true);
  render(<Huelle sp={sp} />);
  return sp;
}

test("Fortschritt zählt nur Karten des eigenen Sets (sv06 und sv06.5 getrennt)", async () => {
  await mitBesitz("sv06-001", "sv06.5-001", "sv06.5-002");
  const nebel = await screen.findByRole("button", { name: /Nebel der Sagen/ });
  expect(nebel).toHaveTextContent("2 / 2");
  expect(screen.getByRole("button", { name: /Maskerade im Zwielicht/ })).toHaveTextContent("1 / 3");
  expect(screen.getByText("SFA · 2024")).toBeInTheDocument(); // Kürzel · Jahr wie im Katalog von Bisasaldo
});

test("Suche filtert Sets nach Name", async () => {
  await mitBesitz();
  fireEvent.change(await screen.findByRole("searchbox", { name: "Set suchen" }), { target: { value: "nebel" } });
  expect(screen.getByRole("button", { name: /Nebel der Sagen/ })).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: /Maskerade/ })).toBeNull();
  fireEvent.change(screen.getByRole("searchbox"), { target: { value: "xyz" } });
  expect(screen.getByText("Kein passendes Set")).toBeVisible();
  fireEvent.click(screen.getByText("Suche löschen"));
  expect(screen.getByRole("searchbox")).toHaveValue("");
  expect(screen.getByText("Maskerade im Zwielicht")).toBeVisible();
});

test("Filter „Fehlende“ blendet eigene Karten aus", async () => {
  await mitBesitz("sv06-002");
  fireEvent.click(await screen.findByRole("button", { name: /Maskerade im Zwielicht/ }));
  await screen.findByRole("button", { name: /Tangoloss 002, im Besitz/ });
  expect(screen.getByText("1 / 3")).toBeInTheDocument();

  fireEvent.click(screen.getByRole("button", { name: "Fehlende" }));
  expect(screen.getByRole("button", { name: "Fehlende" })).toHaveAttribute("aria-pressed", "true");
  expect(screen.queryByText("Nur fehlende")).toBeNull();
  const raster = screen.getByRole("list");
  expect(within(raster).queryByText(/Tangoloss/)).toBeNull();
  expect(within(raster).getAllByRole("listitem")).toHaveLength(2);

  fireEvent.click(screen.getByRole("button", { name: "Eigene" }));
  expect(within(screen.getByRole("list")).getAllByRole("listitem")).toHaveLength(1);

  fireEvent.click(screen.getByRole("button", { name: "← Alle Sets" }));
  expect(await screen.findByRole("button", { name: /Nebel der Sagen/ })).toBeInTheDocument();
});

test("Karte antippen schaltet Besitz und aktualisiert den Fortschritt", async () => {
  await mitBesitz();
  fireEvent.click(await screen.findByRole("button", { name: /Maskerade im Zwielicht/ }));
  fireEvent.click(await screen.findByRole("button", { name: "Pinsir 003 zur Sammlung hinzufügen" }));
  expect(await screen.findByRole("button", { name: /Pinsir 003, im Besitz/ })).toBeInTheDocument();
  expect(screen.getByText("1 / 3")).toBeInTheDocument();
});

test("Ladefehler beim Set zeigt „Nochmal“ und lädt erneut", async () => {
  await mitBesitz();
  fireEvent.click(await screen.findByRole("button", { name: /Nebel der Sagen/ }));
  expect(await screen.findByText(/Set konnte nicht geladen werden/)).toBeInTheDocument();
  dateien["set/sv06.5.json"] = [karte("sv06.5", "001", "Mew")];
  fireEvent.click(screen.getByRole("button", { name: "Nochmal" }));
  expect(await screen.findByRole("button", { name: "Mew 001" })).toBeInTheDocument();
});

test("überlappende Set-IDs: längster Präfix gewinnt („30th“ vs. „30th-c“)", () => {
  const info = (id: string, teile = [id]): SetInfo => ({ id, name: id, serie: "x", erschienen: "2026", logo: null, anzahl: 1, kuerzel: null, teile });
  const zahl = zaehleJeSet([info("30th"), info("30th-c")], { "30th-001": true, "30th-c-001": true, "30th-c-002": true, "fremd-1": true });
  expect(zahl.get("30th")).toBe(1);
  expect(zahl.get("30th-c")).toBe(2);
});

test("Galerie zählt beim Hauptset (wie Bisasaldo)", () => {
  const info = (id: string, teile: string[]): SetInfo => ({ id, name: id, serie: "x", erschienen: "2022", logo: null, anzahl: 1, kuerzel: null, teile });
  const zahl = zaehleJeSet([info("swsh12", ["swsh12", "swsh12tg"])], { "swsh12-001": true, "swsh12tg-TG01": true });
  expect(zahl.get("swsh12")).toBe(2);
});

test("Direktlink öffnet das Set und den Dialog, Wert zählt auch günstige Grundkarten", async () => {
  history.replaceState(null, "", "/?r=katalog&karte=sv06-003");
  dateien["sets.json"] = [{ ...sets[1], offiziell: 2 }];
  const karten = sv06.map((k,i) => ({ ...k, cent: [500, 499, 100][i] }));
  dateien["suche.json"] = dateien["set/sv06.json"] = karten;
  await mitBesitz("sv06-001");
  expect(await screen.findByText(/Set-Wert ~10,99 € · noch 2 Karten · Restkosten ~5,99 €/)).toBeVisible();
  expect(dialog).toHaveBeenCalledWith(karten[2], karten);
  expect(location.search).toContain("set=sv06");
});

test("Meine Sets und Sortierung bleiben beim Rücksprung erhalten", async () => {
  await mitBesitz("sv06-001");
  fireEvent.change(await screen.findByLabelText("Sets sortieren"), { target: { value: "fortschritt" } });
  expect(screen.getAllByRole("listitem")[0]).toHaveTextContent("Maskerade");
  fireEvent.click(screen.getByLabelText("Nur meine Sets"));
  fireEvent.click(screen.getByText("Maskerade im Zwielicht"));
  fireEvent.click(screen.getByText("← Alle Sets"));
  expect(await screen.findByRole("button", { name: /Maskerade im Zwielicht/ })).toHaveFocus();
  expect(screen.queryByText("Nebel der Sagen")).toBeNull();
});

test("Karte antippen öffnet sie, ♡ setzt sie auf die Wunschliste", async () => {
  await mitBesitz();
  fireEvent.click(await screen.findByRole("button", { name: /Maskerade im Zwielicht/ }));
  fireEvent.click(await screen.findByRole("button", { name: "Pinsir 003" }));
  expect(dialog).toHaveBeenCalledWith(expect.objectContaining({ nr: "003" }), expect.any(Array));
  fireEvent.click(screen.getByRole("button", { name: "Pinsir 003 auf die Wunschliste" }));
  expect(await screen.findByRole("button", { name: "Pinsir 003 von der Wunschliste nehmen" })).toBeInTheDocument();
});
