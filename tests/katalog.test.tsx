import { Katalog } from "../src/ansichten/Katalog";
import { form } from "../src/daten/form";
import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import { baueThemen, baueTrainer } from "../scripts/katalog";
import { Themen } from "../src/ansichten/Themen";
import { Trainer } from "../src/ansichten/Trainer";
import { leerePuffer } from "../src/daten/laden";
import { speicherImSpeicher } from "../src/sammlung/speicher";
import { useSammlung } from "../src/sammlung/useSammlung";
import type { Karte } from "../src/typen";

const karte = (name: string, nr = "1"): Karte => ({ id: name + nr, nr, name, bild: name, set: "test" });
const karten: Karte[] = [karte("Ns Zorua"), karte("Ns Plan"), karte("Eevee"), { ...karte("Aquana"), vollbild: true }];

test("Themen erkennen englische Namen und zählen Partnerkarten nur einmal", () => {
  const [evoli, regis] = baueThemen([...karten, karte("Psiana & Nachtara"), karte("Regice")]);
  expect(evoli.karten).toEqual(["Eevee1", "Aquana1", "Psiana & Nachtara1"]);
  expect(evoli.bild).toBe("Aquana");
  expect(evoli.pokemon.filter(p => p.karten.includes("Psiana & Nachtara1")).map(p => p.dex)).toEqual([196, 197]);
  expect(regis.karten).toEqual(["Regice1"]);
});

test("Trainer bündeln Besitzer, Aliasse und Namenskarten, keine Mechaniken oder bloßen Reprints", () => {
  const liste = baueTrainer([...karten, karte("N"), karte("Schloss von N"), karte("Lillys Entschlossenheit"),
    karte("Lillys Piepi-ex"), karte("Team Rockets Mauzi"), karte("Rocket’s Trap"), karte("Dunkles Glurak"),
    karte("Bills Transfer"), karte("Bills Transfer", "2"), karte("Professor's Research"), karte("Professor’s Brief"),
    karte("Achromas' Experiment"), karte("Achromas’ Beharrlichkeit"), karte("Forschung (Achromas)")]);
  expect(liste.map(t => [t.name, t.karten.length])).toEqual([["N", 4], ["Achromas", 3], ["Lilly", 2], ["Team Rocket", 2]]);
});

afterEach(() => { vi.unstubAllGlobals(); leerePuffer(); });

function zeige(Ansicht: typeof Trainer) {
  const dateien: Record<string, unknown> = {
    "trainer.json": baueTrainer(karten), "themen.json": baueThemen(karten), "suche.json": karten, "sets.json": [],
  };
  vi.stubGlobal("fetch", async (url: string) => Response.json(dateien[url.split("/").pop()!]));
  const speicher = speicherImSpeicher();
  function Huelle() {
    const s = useSammlung(speicher, "max");
    return <Ansicht name="max" speicher={speicher} s={s} oeffnen={() => {}} />;
  }
  render(<Huelle />);
}

test("Trainer öffnet das Kartenraster und kehrt zur Liste zurück", async () => {
  zeige(Trainer);
  fireEvent.click(await screen.findByText("N"));
  expect(screen.getByRole("button", { name: "Ns Plan 1" })).toBeVisible();
  fireEvent.click(screen.getByText("← Zurück zu allen Trainern"));
  expect(screen.getByText("N")).toBeVisible();
});

test("Themen filtern nach Pokémon und zeigen den Typ", async () => {
  zeige(Themen);
  fireEvent.click(await screen.findByText("Evoli & Entwicklungen"));
  fireEvent.click(screen.getByRole("img", { name: "Wasser" }));
  expect(screen.getByText("💧")).toBeVisible();
  expect(screen.queryByText("Eevee")).toBeNull();
  expect(screen.getByRole("button", { name: "Aquana 1" })).toBeVisible();
  fireEvent.click(screen.getByText("Alle (2)"));
  expect(await screen.findByRole("button", { name: "Eevee 1" })).toBeVisible();
});

test("N öffnet per Tastatur den Trainer und Zurück fokussiert ihn", async () => {
  zeige(Katalog);
  const feld = screen.getByRole("combobox", { name: "Karten suchen" });
  fireEvent.change(feld, { target: { value: "N" } });
  await screen.findByRole("option", { name: "Trainer N" });
  fireEvent.keyDown(feld, { key: "Escape" });
  expect(screen.queryByRole("listbox")).toBeNull();
  fireEvent.keyDown(feld, { key: "ArrowDown" });
  fireEvent.keyDown(feld, { key: "Enter" });
  fireEvent.click(await screen.findByText("← Zurück zu allen Trainern"));
  expect(screen.getByText("N").closest("button")).toHaveFocus();
});

test("Formen priorisieren Proto, Mega und Regional vor dem Besitzer", () => {
  expect(["Dunkles Glurak", "Proto-Groudon-EX", "Ns Mega-Glurak", "Rockos Alola-Kleinstein", "Ns Zorua"]
    .map(form)).toEqual(["normal", "proto", "mega", "regional", "trainer"]);
});
