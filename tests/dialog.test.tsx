import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { KartenDialog } from "../src/ansichten/KartenDialog";
import { leerePuffer } from "../src/daten/laden";

const karte = { id: "sv06.5-001", set: "sv06.5", nr: "001", name: "Wattzapf", bild: "/bild" };

afterEach(() => {
  vi.unstubAllGlobals();
  leerePuffer();
});

it("zeigt Set, Bild und deutsche Cardmarket-Preise und puffert den Abruf", async () => {
  const abruf = vi.fn(async (url: string) => Response.json(url.endsWith("sets.json")
    ? [{ id: karte.set, name: "Nebel der Sagen" }]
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
