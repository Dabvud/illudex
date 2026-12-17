import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { App } from "../src/App";
import { leerePuffer } from "../src/daten/laden";
import { speicherImSpeicher, type Speicher } from "../src/sammlung/speicher";
import type { Karte } from "../src/typen";

const KARTEN: Karte[] = [
  { id: "sv03.5-006", nr: "006", name: "Glurak-ex", bild: "https://assets.tcgdex.net/de/sv/sv03.5/006", set: "sv03.5" },
  { id: "base1-4", nr: "4", name: "Glurak", bild: null, set: "base1" },
  { id: "sv01-001", nr: "001", name: "Bisasam", bild: null, set: "sv01" },
  { id: "sv01-002", nr: "002", name: "Pokémon-Fänger", bild: null, set: "sv01" },
];

async function starte(sp: Speicher) {
  render(<App speicherFabrik={async () => sp} />);
  await userEvent.click(await screen.findByRole("button", { name: "Binder" }));
}

beforeEach(() => {
  leerePuffer();
  localStorage.clear();
  localStorage.setItem("illudex.name", "max");
  vi.stubGlobal("fetch", vi.fn(async (url: string) =>
    String(url).endsWith("suche.json") ? new Response(JSON.stringify(KARTEN)) : new Response("", { status: 404 })));
});

describe("Binder", () => {
  it("legt eine Karte ins Fach und speichert eine Seite mit genau 9 Fächern", async () => {
    const sp = speicherImSpeicher();
    const speichere = vi.spyOn(sp, "speichereSeite");
    await starte(sp);
    await userEvent.click(await screen.findByRole("button", { name: "Erste Seite anlegen" }));
    await userEvent.click(screen.getByRole("button", { name: "Anlegen" }));
    await userEvent.click(await screen.findByRole("button", { name: "Fach 5: leer" }));
    await userEvent.type(screen.getByRole("searchbox"), "GLURAK");
    const liste = await screen.findByRole("list", { name: "Treffer" });
    await userEvent.click(within(liste).getByRole("button", { name: /^Glurak base1/ }));

    const [name, , seite] = speichere.mock.calls.at(-1)!;
    expect(name).toBe("max");
    expect(seite.name).toBe("Seite 1");
    expect(seite.faecher).toHaveLength(9);
    expect(seite.faecher[4]).toBe("base1-4");
    expect(seite.faecher.filter(Boolean)).toHaveLength(1);
    expect(await screen.findByText("1/9 belegt · 0 eigene")).toBeInTheDocument();
  });

  it("zählt belegte und eigene Fächer in der Kopfzeile, eigene Treffer zuerst", async () => {
    const sp = speicherImSpeicher();
    await sp.speichereSeite("max", "a1", { name: "Feuer", faecher: ["base1-4", "sv01-001", "gibts-nicht", null, null, null, null, null, null] });
    await sp.setzeBesitz("max", "base1-4", true);
    await sp.setzeBesitz("max", "gibts-nicht", true);
    await starte(sp);
    expect(await screen.findByText("3/9 belegt · 2 eigene")).toBeInTheDocument();
    expect(await screen.findByText("gibts-nicht")).toBeInTheDocument(); // unbekannte ID als Platzhalter

    await userEvent.click(screen.getByRole("button", { name: "Fach 4: leer" }));
    await userEvent.type(screen.getByRole("searchbox"), "glu");
    const treffer = within(await screen.findByRole("list", { name: "Treffer" })).getAllByRole("button");
    expect(treffer[0]).toHaveTextContent("Glurak base1");
    expect(treffer[0]).toHaveTextContent("✓");
  });

  it("sucht erst ab 2 Zeichen und ignoriert Akzente", async () => {
    await starte(speicherImSpeicher());
    await userEvent.click(await screen.findByRole("button", { name: "Erste Seite anlegen" }));
    await userEvent.click(screen.getByRole("button", { name: "Anlegen" }));
    await userEvent.click(await screen.findByRole("button", { name: "Fach 1: leer" }));
    await userEvent.type(screen.getByRole("searchbox"), "g");
    await new Promise(r => setTimeout(r, 0));
    expect(within(screen.getByRole("list", { name: "Treffer" })).queryAllByRole("button")).toHaveLength(0);
    await userEvent.clear(screen.getByRole("searchbox"));
    await userEvent.type(screen.getByRole("searchbox"), "pokemon-fang");
    expect(await screen.findByText(/Pokémon-Fänger/)).toBeInTheDocument();
  });

  it("„Fach leeren“ setzt das Fach auf null", async () => {
    const sp = speicherImSpeicher();
    await sp.speichereSeite("max", "a1", { name: "Feuer", faecher: ["base1-4", ...Array(8).fill(null)] });
    const speichere = vi.spyOn(sp, "speichereSeite");
    await starte(sp);
    await userEvent.click(await screen.findByRole("button", { name: "Fach 1: Glurak" }));
    await userEvent.click(screen.getByRole("button", { name: "Fach leeren" }));
    const seite = speichere.mock.calls.at(-1)![2];
    expect(seite.faecher).toEqual(Array(9).fill(null));
    expect(await screen.findByText("0/9 belegt · 0 eigene")).toBeInTheDocument();
  });

  it("zeigt einen Fehler, wenn Speichern scheitert", async () => {
    const sp = speicherImSpeicher();
    vi.spyOn(sp, "speichereSeite").mockRejectedValue(new Error("weg"));
    await starte(sp);
    await userEvent.click(await screen.findByRole("button", { name: "Erste Seite anlegen" }));
    await userEvent.click(screen.getByRole("button", { name: "Anlegen" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Speichern gerade nicht möglich");
  });

  it("löscht eine Seite erst nach Rückfrage im UI", async () => {
    const sp = speicherImSpeicher();
    await sp.speichereSeite("max", "a1", { name: "Feuer", faecher: Array(9).fill(null) });
    const loesche = vi.spyOn(sp, "loescheSeite");
    await starte(sp);
    await userEvent.click(await screen.findByRole("button", { name: "Löschen" }));
    expect(loesche).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole("button", { name: "Ja, löschen" }));
    expect(loesche).toHaveBeenCalledWith("max", "a1");
    expect(await screen.findByRole("button", { name: "Erste Seite anlegen" })).toBeInTheDocument();
  });
});
