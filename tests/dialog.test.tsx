import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { cardmarketLink, KartenDialog } from "../src/ansichten/KartenDialog";
import { leerePuffer } from "../src/daten/laden";

const karte = { id: "sv06.5-001", set: "sv06.5", nr: "001", name: "Wattzapf", bild: "/bild" };

afterEach(() => {
  vi.unstubAllGlobals();
  leerePuffer();
});

it("zeigt Set, Bild und deutsche Cardmarket-Preise und puffert den Abruf", async () => {
  const abruf = vi.fn(async (url: string) => Response.json(url.endsWith("sets.json")
    ? [{ id: karte.set, name: "Nebel der Sagen", teile: [karte.set] }]
    : { pricing: { cardmarket: { avg: 12.34, trend: 11 } } }));
  vi.stubGlobal("fetch", abruf);
  const dialog = <KartenDialog karte={karte} schliessen={vi.fn()} />;
  const ansicht = render(dialog);
  expect(screen.getByRole("status")).toHaveTextContent("Preis lädt …");
  expect(await screen.findByText(/Cardmarket Ø/)).toHaveTextContent("Cardmarket Ø 12,34 € · Trend 11,00 €");
  expect(screen.getByText(/Nebel der Sagen/)).toHaveTextContent("001");
  expect(screen.getByRole("img")).toHaveAttribute("src", "/bild/high.webp");
  expect(abruf).toHaveBeenCalledWith("https://api.tcgdex.net/v2/de/cards/sv06.5-001");
  ansicht.unmount();
  render(dialog);
  await screen.findByText(/Cardmarket Ø/);
  expect(abruf).toHaveBeenCalledTimes(2);
});

it("zeigt bei Fehlern den Ersatztext und schließt per Escape, Hintergrund oder Knopf", async () => {
  vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("offline")));
  const schliessen = vi.fn();
  render(<KartenDialog karte={{ ...karte, id: "sv08-001" }} schliessen={schliessen} />);
  await screen.findByText("Kein Preis bekannt");
  fireEvent.keyDown(document, { key: "Escape" });
  expect(schliessen).toHaveBeenCalledTimes(1);
  fireEvent.click(screen.getByRole("dialog"));
  fireEvent.click(screen.getByRole("button", { name: "Schließen" }));
  expect(schliessen).toHaveBeenCalledTimes(3);
});

it("blättert per Knopf und Pfeiltaste, sperrt am Rand und lädt den Preis je Karte", async () => {
  const abruf = vi.fn(async (url: string) => Response.json(url.endsWith("sets.json")
    ? [{ id: "swsh12.5", name: "Zenit der Könige", kuerzel: "CRZ", teile: ["swsh12.5", "swsh12.5gg"] }]
    : { pricing: { cardmarket: { avg: url.endsWith("GG01") ? 5 : 7 } } }));
  vi.stubGlobal("fetch", abruf);
  const liste = [
    { id: "swsh12.5-001", set: "swsh12.5", nr: "001", name: "Bisasam", bild: null },
    { id: "swsh12.5gg-GG01", set: "swsh12.5gg", nr: "GG01", name: "Glurak", bild: null },
  ];
  render(<KartenDialog karte={liste[0]} liste={liste} schliessen={vi.fn()} />);
  const zurueck = screen.getByRole("button", { name: "Vorherige Karte" });
  const weiter = screen.getByRole("button", { name: "Nächste Karte" });
  expect(screen.getByText("1 / 2")).toBeInTheDocument();
  expect(zurueck).toBeDisabled();
  await screen.findByText("Cardmarket Ø 7,00 €");
  fireEvent.click(weiter);
  expect(screen.getByRole("heading", { name: "Glurak" })).toBeInTheDocument();
  expect(screen.getByText("2 / 2")).toBeInTheDocument();
  expect(weiter).toBeDisabled();
  await screen.findByText("Cardmarket Ø 5,00 €");
  // Galerie-Karte bekommt Kürzel des Hauptsets über teile
  expect(await screen.findByText(/Zenit der Könige \(CRZ\)/)).toBeInTheDocument();
  expect(screen.getByRole("link", { name: "Auf Cardmarket suchen" })).toHaveAttribute("href",
    "https://www.cardmarket.com/de/Pokemon/Products/Search?sellerCountry=7&searchString=Glurak%20CRZ%20GG01");
  for (const name of ["eBay: Verkauft", "eBay: Angebote"]) {
    const link = screen.getByRole("link", { name });
    expect(link.getAttribute("href")).toContain("https://www.ebay.de/sch/i.html?_nkw=Glurak%20GG01");
    expect(link).toHaveAttribute("target", "_blank");
    expect(link).toHaveAttribute("rel", "noopener");
  }
  fireEvent.keyDown(document, { key: "ArrowLeft" });
  expect(screen.getByRole("heading", { name: "Bisasam" })).toBeInTheDocument();
  fireEvent.keyDown(document, { key: "ArrowLeft" });
  expect(screen.getByText("1 / 2")).toBeInTheDocument();
  await screen.findByText("Cardmarket Ø 7,00 €");
});

it("Cardmarket sucht Promos nur mit Name und Nummer, ohne Liste kein Blättern", async () => {
  vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("offline")));
  const promo = { id: "swshp-SWSH050", set: "swshp", nr: "SWSH050", name: "Gengar", bild: null };
  expect(cardmarketLink(promo, "SWSHP")).toMatch(/searchString=Gengar%20050$/);
  render(<KartenDialog karte={promo} schliessen={vi.fn()} />);
  expect(screen.queryByRole("button", { name: "Nächste Karte" })).toBeNull();
  await screen.findByText("Kein Preis bekannt");
});
