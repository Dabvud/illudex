import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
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

async function starte(sp: Speicher, bereich = "Meine Seiten") {
  render(<App speicherFabrik={async () => sp} />);
  await userEvent.click(await screen.findByRole("button", { name: "Binder" }));
  await userEvent.click(await screen.findByRole("button", { name: bereich }));
}

beforeEach(() => {
  leerePuffer();
  localStorage.clear();
  localStorage.setItem("illudex.name", "max");
  vi.stubGlobal("fetch", vi.fn(async (url: string) =>
    String(url).endsWith("suche.json") ? new Response(JSON.stringify(KARTEN)) : new Response("", { status: 404 })));
});

describe("Binder", () => {
  it("zeigt beim Laden einer Liste Platzhalter statt leerer Summen", async () => {
    const sp = speicherImSpeicher();
    await sp.setze("max", ["listen", "test", "name"], "Tausch");
    vi.stubGlobal("fetch", () => new Promise<Response>(() => {}));
    await starte(sp, "Listen");
    expect(await screen.findByText("Tausch (0)")).toBeInTheDocument();
    const laden = screen.getByRole("group", { name: "Karten laden" });
    expect(laden).toHaveAttribute("aria-busy", "true");
    expect(laden.children).toHaveLength(6);
    expect(screen.queryByText(/0\/0|Keine Treffer/)).toBeNull();
  });

  it("blättert ab 900 px zwei Seiten per Wisch und behält die Darstellung", async () => {
    const sp = speicherImSpeicher();
    const karten = Array.from({ length: 19 }, (_, i) => ({ ...KARTEN[1], nr: String(i + 1), id: "base1-" + (i + 1) }));
    for (const k of karten) await sp.setzeBesitz("max", k.id, true);
    vi.stubGlobal("matchMedia", (query: string) => ({ matches: query === "(min-width: 900px)", addEventListener() {}, removeEventListener() {} }));
    vi.stubGlobal("PointerEvent", MouseEvent);
    vi.stubGlobal("fetch", async (url: string) => new Response(JSON.stringify(url.endsWith("suche.json") ? karten : [])));
    try {
      await starte(sp, "Meine Karten");
      expect(await screen.findByText("Seite 1/3 · 2/3")).toBeInTheDocument();
      const seite = screen.getByRole("list", { name: "Seite 2" });
      expect(within(seite).getAllByRole("button")).toHaveLength(9);
      fireEvent.pointerDown(seite, { clientX: 120 });
      fireEvent.pointerUp(seite, { clientX: 20 });
      expect(screen.getByText("Seite 3/3")).toBeInTheDocument();
      expect(location.search).toContain("bs=3");
      await userEvent.click(screen.getByText("Raster"));
      await userEvent.click(screen.getByLabelText("Preise zeigen"));
      await userEvent.click(screen.getByText("Meine Seiten"));
      await userEvent.click(screen.getByText("Meine Karten"));
      expect(await screen.findByText("Raster")).toHaveAttribute("aria-pressed", "true");
      expect(screen.getByLabelText("Preise zeigen")).not.toBeChecked();
    } finally { vi.unstubAllGlobals(); }
  });

  it("trennt Kartenarten, blättert und zeigt beim Pokémon auch ausgeblendeten Bulk", async () => {
    const sp = speicherImSpeicher();
    const karten = [
      { ...KARTEN[0], cent: 150, dex: [6] }, { ...KARTEN[1], cent: 50, dex: [6] },
      { ...KARTEN[2], cent: 10, vollbild: true, dex: [1] }, { ...KARTEN[3], cent: 200 },
    ];
    vi.stubGlobal("fetch", async (url: string) => new Response(JSON.stringify(url.endsWith("suche.json") ? karten : [])));
    await sp.setze("max", ["besitz", "sv03,5-006"], 2);
    for (const k of karten.slice(1, 3)) await sp.setzeBesitz("max", k.id, true);
    await starte(sp, "Meine Karten");
    expect(await screen.findByText("2×")).toBeInTheDocument();
    expect(screen.getByText(/3 Karten .*4 Exemplare/)).toHaveTextContent("3,60");
    await userEvent.selectOptions(screen.getByLabelText("Sortierung"), "Kartenart");
    expect(screen.getByText("Seite 1/2")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Weiter" }));
    expect(screen.getByText("Seite 2/2")).toBeInTheDocument();
    await userEvent.keyboard("{ArrowLeft}");
    expect(screen.getByText("Seite 1/2")).toBeInTheDocument();
    await userEvent.click(screen.getByLabelText(/Bulk zeigen/));
    expect(screen.getByText(/1 Bulk ausgeblendet/)).toHaveTextContent("3,10");
    await userEvent.click(screen.getByLabelText("Fehlende zeigen"));
    expect(screen.getByText(/fehlt noch/)).toHaveTextContent("2,00");
    await userEvent.type(screen.getByLabelText("Pokémon"), "glur");
    await userEvent.click(screen.getByText("#6 Glurak"));
    expect(screen.getByText(/2 Karten .*3 Exemplare/)).toHaveTextContent("3,50");
    await userEvent.click(screen.getByText("Mega"));
    expect(screen.getByText(/Hier sind noch keine Karten/)).toBeInTheDocument();
    await userEvent.click(screen.getByText("Alle"));
    await userEvent.click(screen.getByText("Raster"));
    expect(screen.getByText("Glurak 4")).toBeInTheDocument();
  });

  it("verwaltet Listen unabhängig vom Besitz und löscht erst nach dem zweiten Tipp", async () => {
    const sp = speicherImSpeicher();
    const schreiben = vi.spyOn(sp, "setze");
    await starte(sp, "Listen");
    await userEvent.type(screen.getByLabelText("Name"), "Tausch");
    await userEvent.click(screen.getByText("Anlegen"));
    const id = new URLSearchParams(location.search).get("liste");
    await userEvent.type(await screen.findByLabelText("Karte hinzufügen"), "glur");
    await userEvent.click(within(screen.getByRole("list", { name: "Treffer" })).getByText(/sv03.5/));
    expect(schreiben).toHaveBeenLastCalledWith("max", ["listen", id, "karten", "sv03,5-006"], true);
    expect(await screen.findByText(/Restkosten unbekannt/)).toBeVisible();
    await userEvent.click(screen.getByText("Entfernen"));
    expect(schreiben).toHaveBeenLastCalledWith("max", ["listen", id, "karten", "sv03,5-006"], null);
    await userEvent.click(screen.getByText("Umbenennen"));
    await userEvent.type(screen.getByLabelText("Name"), "ordner");
    await userEvent.click(screen.getByText("Speichern"));
    await userEvent.click(screen.getByText("Löschen"));
    expect(screen.getByText("Tauschordner (0)")).toBeInTheDocument();
    await userEvent.click(screen.getByText(/Nochmal tippen/));
    expect(schreiben).toHaveBeenLastCalledWith("max", ["listen", id], null);
  });

  it("leeres Fach → eigene Karten → Einsetzen springt ins nächste Fach", async () => {
    const sp = speicherImSpeicher();
    await sp.speichereSeite("max", "a", { name: "Team", faecher: Array(9).fill(null) });
    const karten = Array.from({ length: 9 }, (_, i) => ({ ...KARTEN[1], nr: String(i + 1), id: "base1-" + (i + 1), cent: i }));
    for (const k of karten) await sp.setzeBesitz("max", k.id, true);
    vi.stubGlobal("fetch", async (url: string) => new Response(JSON.stringify(url.endsWith("suche.json") ? [...karten, KARTEN[2]] : [])));
    await starte(sp);
    await userEvent.click(await screen.findByLabelText("Fach 9: leer"));
    const blatt = within(screen.getByRole("dialog", { name: "Karte für Fach 9 wählen" }));
    expect(blatt.getByRole("searchbox")).toHaveFocus();
    expect(blatt.queryByText(/Bisasam/)).toBeNull();
    const auswahl = within(blatt.getByRole("list"));
    expect(auswahl.getAllByRole("button")[0]).toHaveTextContent("base1 9");
    await userEvent.click(auswahl.getAllByRole("button")[0]);
    expect(await screen.findByRole("dialog", { name: "Karte für Fach 1 wählen" })).toBeVisible();
    expect(screen.getByLabelText("Fach 1: leer")).toHaveClass("binder-aktiv");
    expect(auswahl.getByText("liegt schon hier").closest("button")).toBeDisabled();
    for (const knopf of auswahl.getAllByRole("button").slice(1)) await userEvent.click(knopf);
    expect(await screen.findByText("9/9 belegt · 9 eigene")).toBeVisible();
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  });

  it("ersetzt per Set-Kürzel und Nummer und schließt mit Escape", async () => {
    const sp = speicherImSpeicher();
    await sp.speichereSeite("max", "a", { name: "Team", faecher: [KARTEN[1].id, ...Array(8).fill(null)] });
    const sets = [{ id: "sv03.5", kuerzel: "MEW", teile: ["sv03.5"] }];
    vi.stubGlobal("fetch", async (url: string) => new Response(JSON.stringify(url.endsWith("sets.json") ? sets : url.endsWith("suche.json") ? KARTEN : [])));
    await starte(sp);
    await userEvent.click(await screen.findByLabelText("Fach 1: Glurak"));
    await userEvent.click(screen.getByText("Ersetzen"));
    await userEvent.click(screen.getByText("Alle Karten"));
    await userEvent.type(screen.getByRole("searchbox"), "MEW 6");
    await userEvent.click(screen.getByText("MEW 006"));
    expect(await screen.findByLabelText("Fach 1: Glurak-ex")).toBeVisible();
    await userEvent.keyboard("{Escape}");
    await screen.findByLabelText("Fach 2: leer");
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  });

  it("legt eine Karte ins Fach und speichert eine Seite mit genau 9 Fächern", async () => {
    const sp = speicherImSpeicher();
    const speichere = vi.spyOn(sp, "speichereSeite");
    await starte(sp);
    await userEvent.click(await screen.findByRole("button", { name: "Erste Seite anlegen" }));
    await userEvent.click(screen.getByRole("button", { name: "Anlegen" }));
    await userEvent.click(await screen.findByRole("button", { name: "Fach 5: leer" }));
    const seiten = screen.getByRole("group", { name: "Binderseiten" });
    expect(within(seiten).getByRole("button", { pressed: true })).toHaveTextContent("Seite 1");
    await userEvent.click(screen.getByText("Alle Karten"));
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
    await userEvent.click(screen.getByText("Alle Karten"));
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
    await userEvent.click(screen.getByText("Alle Karten"));
    await userEvent.type(screen.getByRole("searchbox"), "g");
    await new Promise(r => setTimeout(r, 0));
    expect(within(screen.getByRole("list", { name: "Treffer" })).queryAllByRole("button")).toHaveLength(0);
    await userEvent.clear(screen.getByRole("searchbox"));
    await userEvent.type(screen.getByRole("searchbox"), "pokemon-fang");
    expect(await screen.findByText(/Pokémon-Fänger/)).toBeInTheDocument();
  });

  it("„Leeren“ setzt das Fach auf null", async () => {
    const sp = speicherImSpeicher();
    await sp.speichereSeite("max", "a1", { name: "Feuer", faecher: ["base1-4", ...Array(8).fill(null)] });
    const speichere = vi.spyOn(sp, "speichereSeite");
    await starte(sp);
    await userEvent.click(await screen.findByRole("button", { name: "Fach 1: Glurak" }));
    await userEvent.click(screen.getByRole("button", { name: "Leeren" }));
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
