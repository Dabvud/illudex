import { render, screen, fireEvent } from "@testing-library/react";
import { useState } from "react";
import { beforeEach, expect, test, vi } from "vitest";
import { KartenSuche } from "../src/ansichten/KartenSuche";
import { leerePuffer } from "../src/daten/laden";
import { sucheKarten, vorschlaege } from "../src/daten/suche";
import { speicherImSpeicher } from "../src/sammlung/speicher";
import { useSammlung } from "../src/sammlung/useSammlung";
import type { Karte, SetInfo } from "../src/typen";

const sets: SetInfo[] = [
  { id: "swsh12.5", name: "Zenit der Könige", serie: "Schwert & Schild", erschienen: "2023-01-20", logo: null, anzahl: 230, kuerzel: "CRZ", teile: ["swsh12.5", "swsh12.5gg"] },
  { id: "sv03.5", name: "151", serie: "Karmesin & Purpur", erschienen: "2023-09-22", logo: null, anzahl: 207, kuerzel: "MEW", teile: ["sv03.5"] },
];
const karte = (set: string, nr: string, name: string): Karte => ({ id: `${set}-${nr}`, nr, name, bild: null, set });
const alle = [
  { ...karte("sv03.5", "200", "Mega-Charizard"), dex: [6] },
  { ...karte("sv03.5", "201", "Charizard"), dex: [6] },
  karte("swsh12.5", "070", "Glurak"), karte("swsh12.5gg", "GG70", "Mewtu V"),
  karte("sv03.5", "006", "Glurak-ex"), karte("sv03.5", "199", "Glurak-ex"), karte("sv03.5", "070", "Pokémon-Fänger"),
];
const ids = (frage: string) => sucheKarten(alle, sets, frage).treffer.map(k => k.id);

test("Akzente und Groß/Klein egal", () => {
  expect(ids("POKEMON")).toEqual(["sv03.5-070"]);
  expect(ids("fänger")).toEqual(ids("fanger"));
});

test("Name + Nummer, neueste Sets zuerst", () => {
  expect(ids("glurak 199")).toEqual(["sv03.5-199"]);
  expect(ids("glurak")).toEqual(["sv03.5-006", "sv03.5-199", "swsh12.5-070"]);
});

test("Kürzel + Nummer, auch für Galerie-Teile", () => {
  expect(ids("CRZ 70")).toEqual(["swsh12.5-070"]);
  expect(ids("crz gg70")).toEqual(["swsh12.5gg-GG70"]);
});

test("Set vor Kartenname, auch mit Nenner, Setname oder ID", () => {
  for (const q of ["MEW 199/165", "151 199", "sv03.5 199"])
    expect(ids(q)).toEqual(["sv03.5-199"]);
  const karten = [karte("sv03.5", "25", "Pikachu"), karte("swsh12.5", "025", "Mew")];
  expect(sucheKarten(karten, sets, "MEW 025").treffer).toEqual([karten[0]]);
});

test("1 Zeichen findet nichts", () => {
  expect(sucheKarten(alle, sets, " g ")).toEqual({ treffer: [], mehr: false });
});

test("mehr als 200 Treffer → mehr", () => {
  const viele = Array.from({ length: 201 }, (_, i) => karte("sv03.5", String(i + 1), "Pikachu"));
  const r = sucheKarten(viele, sets, "pika");
  expect(r.treffer).toHaveLength(200);
  expect(r.mehr).toBe(true);
  expect(r.treffer[0].nr).toBe("1");
});

test("Vorschläge: Sets mit Kürzel und Kartennamen", () => {
  expect(vorschlaege(alle, sets, "zen")).toEqual([{ wert: "CRZ", text: "CRZ – Zenit der Könige" }]);
  expect(vorschlaege(alle, sets, "glu").map(v => v.wert)).toEqual(["Glurak", "Glurak-ex"]);
});

beforeEach(() => {
  leerePuffer();
  const dateien: Record<string, unknown> = { "sets.json": sets, "suche.json": alle, "trainer.json": [], "themen.json": [] };
  vi.stubGlobal("fetch", vi.fn(async (url: string) => {
    const pfad = url.replace(/^.*daten\//, "");
    return pfad in dateien ? new Response(JSON.stringify(dateien[pfad])) : new Response("", { status: 404 });
  }));
});

function Huelle() {
  const [sp] = useState(speicherImSpeicher);
  const s = useSammlung(sp, "max");
  return <KartenSuche name="max" speicher={sp} s={s} oeffnen={() => {}} />;
}

test("Pokémon-Suche nutzt den Dex und stellt den Formfilter aus der Adresse wieder her", async () => {
  history.replaceState(null, "", "/?r=katalog&q=Glurak&form=mega");
  render(<Huelle />);
  expect(await screen.findByRole("button", { name: "Mega-Charizard 200" })).toBeVisible();
  expect(screen.queryByRole("button", { name: "Charizard 201" })).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Alle" }));
  expect(await screen.findByText(/MEW 201/)).toBeVisible();
  expect(screen.getByRole("button", { name: "Charizard 201" })).toBeVisible();
  expect(location.search).not.toContain("form=");
});

test("Block: leeres Feld zeigt nur das Feld, Tippen zeigt Raster", async () => {
  render(<Huelle />);
  const feld = screen.getByRole("combobox", { name: "Karten suchen" });
  expect(feld).toHaveAttribute("placeholder", "Name oder Set + Nummer, z. B. MEW 199");
  expect(screen.queryByRole("list")).toBeNull();
  expect(fetch).not.toHaveBeenCalled();
  fireEvent.change(feld, { target: { value: "glurak 199" } });
  expect(await screen.findByRole("button", { name: "Glurak-ex 199" })).toBeInTheDocument();
  expect(screen.getByText("1 Karte")).toBeVisible();
  expect(screen.queryByText(/Mehr als 200/)).toBeNull();
});
