import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { cardmarketLink, KartenDialog, limitlessLink } from "../src/ansichten/KartenDialog";
import { leerePuffer } from "../src/daten/laden";
import { speicherImSpeicher } from "../src/sammlung/speicher";
import type { useSammlung } from "../src/sammlung/useSammlung";
import type { Karte, Sammlung } from "../src/typen";

const karte: Karte = { id: "sv06.5-001", set: "sv06.5", nr: "001", name: "Wattzapf", bild: "/bild", selten: "Häufig", cent: 1234, cent30: 1000, dex: [6] };
const SETS = [{ id: "sv06.5", name: "Nebel der Sagen", kuerzel: "SFA", erschienen: "2024-08-02", teile: ["sv06.5"] },
  { id: "swsh12.5", name: "Zenit der Könige", kuerzel: "CRZ", erschienen: "2023-01-20", teile: ["swsh12.5", "swsh12.5gg"] }];

beforeEach(() => vi.stubGlobal("fetch", vi.fn(async () => Response.json(SETS))));
afterEach(() => { vi.unstubAllGlobals(); leerePuffer(); });

function sammlung(anzahl = 0, sammlungTeil: Partial<Sammlung> = {}) {
  return { sammlung: { besitz: {}, seiten: {}, wunsch: {}, listen: {}, ...sammlungTeil }, anzahl: () => anzahl, setzeAnzahl: vi.fn(),
    wunsch: () => false, umschaltenWunsch: vi.fn() } as unknown as ReturnType<typeof useSammlung>;
}

it("zeigt Set als Link mit Jahr, Seltenheit, Preis mit 30-Tage-Schnitt und Sprünge", async () => {
  render(<KartenDialog karte={karte} schliessen={vi.fn()} />);
  const set = await screen.findByRole("link", { name: /Nebel der Sagen/ });
  expect(set).toHaveTextContent("Nebel der Sagen 2024SFA · 001");
  expect(screen.getByText("Häufig")).toBeInTheDocument();
  expect(screen.getByText("Cardmarket: ~12,34 €")).toBeInTheDocument();
  expect(screen.getByText(/30-Tage-Schnitt ~10,00 €/)).toHaveTextContent("+2,34 €");
  expect(screen.getByRole("link", { name: "Auf Limitless ansehen" })).toHaveAttribute("href", "https://limitlesstcg.com/cards/SFA/1");
  expect(screen.getByRole("link", { name: "Pokédex: Glurak" })).toBeInTheDocument();
  fireEvent.click(screen.getByRole("link", { name: "✦ Vollbilder: Glurak-Reihe" }));
  expect(location.search).toBe("?r=katalog&m=pokedex&dex=6&reihe=1&vollbild=1");
});

it("Set-Link springt in den Katalog und schließt", async () => {
  history.replaceState(null, "", "/?r=binder&seite=x");
  const schliessen = vi.fn();
  render(<KartenDialog karte={karte} schliessen={schliessen} />);
  fireEvent.click(await screen.findByRole("link", { name: /Nebel der Sagen/ }));
  expect(location.search).toBe("?r=katalog&m=sets&set=sv06.5");
  expect(schliessen).toHaveBeenCalled();
});

it("fehlende Karte: Wunschliste und Habe ich; eigene: Anzahl −/+ statt Wunschliste", () => {
  const s = sammlung();
  const { unmount } = render(<KartenDialog karte={karte} schliessen={vi.fn()} s={s} />);
  fireEvent.click(screen.getByRole("button", { name: "♡ Auf Wunschliste" }));
  expect(s.umschaltenWunsch).toHaveBeenCalledWith(karte.id);
  fireEvent.click(screen.getByRole("button", { name: "+ Habe ich – zur Sammlung" }));
  expect(s.setzeAnzahl).toHaveBeenCalledWith(karte.id, 1);
  unmount();
  const eigen = sammlung(2);
  render(<KartenDialog karte={karte} schliessen={vi.fn()} s={eigen} />);
  expect(screen.queryByRole("button", { name: "♡ Auf Wunschliste" })).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Anzahl erhöhen" }));
  expect(eigen.setzeAnzahl).toHaveBeenCalledWith(karte.id, 3);
  fireEvent.click(screen.getByRole("button", { name: "🗑 Aus Sammlung entfernen" }));
  expect(eigen.setzeAnzahl).toHaveBeenCalledTimes(1);
  fireEvent.click(screen.getByRole("button", { name: "Wirklich aus der Sammlung entfernen?" }));
  expect(eigen.setzeAnzahl).toHaveBeenLastCalledWith(karte.id, 0);
});

it("legt die Karte ins erste freie Fach der gewählten Binderseite", async () => {
  const speicher = speicherImSpeicher();
  const speichern = vi.spyOn(speicher, "speichereSeite");
  const seiten = { a: { name: "Glurak", faecher: ["x", null, null, null, null, null, null, null, null] },
    b: { name: "Voll", faecher: Array(9).fill("y") } };
  render(<KartenDialog karte={karte} schliessen={vi.fn()} s={sammlung(1, { seiten })} speicher={speicher} name="tim" />);
  fireEvent.click(screen.getByRole("button", { name: "Auf Binderseite legen" }));
  expect(await screen.findByText("Auf „Glurak“ gelegt (Fach 2).")).toBeInTheDocument();
  expect(speichern.mock.calls[0][2].faecher.slice(0, 2)).toEqual(["x", karte.id]);
  fireEvent.change(screen.getByRole("combobox", { name: "Binderseite" }), { target: { value: "b" } });
  fireEvent.click(screen.getByRole("button", { name: "Auf Binderseite legen" }));
  expect(screen.getByText("„Voll“ ist voll.")).toBeInTheDocument();
});

it("kaputtes Bild zeigt „Kein Bild“; schließt per Escape, Hintergrund oder Knopf", () => {
  const schliessen = vi.fn();
  render(<KartenDialog karte={karte} schliessen={schliessen} />);
  fireEvent.error(screen.getByRole("img"));
  expect(screen.getByText("Kein Bild")).toBeInTheDocument();
  fireEvent.keyDown(document, { key: "Escape" });
  fireEvent.click(screen.getByRole("dialog"));
  fireEvent.click(screen.getByRole("button", { name: "Schließen" }));
  expect(schliessen).toHaveBeenCalledTimes(3);
});

it("blättert per Knopf und Pfeiltaste; Galerie-Karte bekommt Kürzel des Hauptsets", async () => {
  const liste: Karte[] = [
    { id: "swsh12.5-001", set: "swsh12.5", nr: "001", name: "Bisasam", bild: null },
    { id: "swsh12.5gg-GG01", set: "swsh12.5gg", nr: "GG01", name: "Glurak", bild: null },
  ];
  render(<KartenDialog karte={liste[0]} liste={liste} schliessen={vi.fn()} />);
  expect(screen.getByText("1 / 2")).toBeInTheDocument();
  expect(screen.getByText("Cardmarket: Kein Preis verfügbar")).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Nächste Karte" }));
  expect(screen.getByRole("heading", { name: "Glurak" })).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Nächste Karte" })).toBeDisabled();
  expect(await screen.findByText("CRZ · GG01")).toBeInTheDocument();
  expect(screen.getByRole("link", { name: "Auf Cardmarket suchen" })).toHaveAttribute("href",
    "https://www.cardmarket.com/de/Pokemon/Products/Search?sellerCountry=7&searchString=Glurak%20CRZ%20GG01");
  expect(screen.getByRole("link", { name: "Auf Limitless ansehen" })).toHaveAttribute("href", "https://limitlesstcg.com/cards/CRZ/GG1");
  expect(screen.getByRole("link", { name: "eBay: Verkauft" }).getAttribute("href")).toContain("_nkw=Glurak%20GG01");
  fireEvent.keyDown(document, { key: "ArrowLeft" });
  expect(screen.getByRole("heading", { name: "Bisasam" })).toBeInTheDocument();
});

it("Cardmarket und Limitless für Promos wie Bisasaldo", () => {
  const promo: Karte = { id: "swshp-SWSH050", set: "swshp", nr: "SWSH050", name: "Gengar", bild: null };
  expect(cardmarketLink(promo, "SWSHP")).toMatch(/searchString=Gengar%20050$/);
  expect(limitlessLink(promo, "SWSHP")).toBe("https://limitlesstcg.com/cards/SP/50");
  expect(limitlessLink({ ...promo, nr: "SM137" }, "SMP")).toBe("https://limitlesstcg.com/cards/SMP/137");
  expect(limitlessLink(promo, null)).toBe("https://limitlesstcg.com/cards/SP/50");
});
