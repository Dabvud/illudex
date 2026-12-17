import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { App } from "../src/App";
import { leerePuffer } from "../src/daten/laden";
import { speicherImSpeicher } from "../src/sammlung/speicher";

const karte = (id: string, name: string) => ({ id, nr: id.split("-")[1], name, bild: `https://assets.tcgdex.net/de/x/${id}`, set: id.split("-")[0] });
const ILLUDEX = [
  { dex: 6, name: "Glurak", karten: [karte("sv03-223", "Glurak-ex"), karte("sv06.5-090", "Glurak")] },
  { dex: 25, name: "Pikachu", karten: [karte("sv08-238", "Pikachu-ex")] },
];
let abrufe: string[];

beforeEach(() => {
  leerePuffer();
  abrufe = [];
  localStorage.setItem("illudex.name", "max");
  vi.stubGlobal("fetch", vi.fn(async (url: string) => {
    abrufe.push(url);
    if (url.endsWith("illudex.json")) return new Response(JSON.stringify(ILLUDEX));
    return new Response("[]");
  }));
});
afterEach(() => { vi.unstubAllGlobals(); localStorage.clear(); });

test("grün nur bei Besitz, Zähler, keine Set-Datei beim Start", async () => {
  const sp = speicherImSpeicher();
  await sp.setzeBesitz("max", "sv06.5-090", true);
  render(<App speicherFabrik={async () => sp} />);
  const glurak = await screen.findByRole("button", { name: "#6 Glurak, im Besitz" });
  expect(glurak.closest("li")).toHaveClass("besitz");
  expect(screen.getByRole("button", { name: "#25 Pikachu" }).closest("li")).not.toHaveClass("besitz");
  expect(screen.getByText("1 / 2 Pokémon")).toBeInTheDocument();
  expect(abrufe.some(u => u.includes("/set/") || u.includes("suche.json"))).toBe(false);
});

test("Suche nach Name und Nummer, Akzente egal", async () => {
  render(<App speicherFabrik={async () => speicherImSpeicher()} />);
  const feld = await screen.findByRole("searchbox", { name: "Pokémon suchen" });
  await userEvent.type(feld, "glu");
  expect(screen.getByRole("button", { name: "#6 Glurak" })).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "#25 Pikachu" })).toBeNull();
  await userEvent.clear(feld);
  await userEvent.type(feld, "25");
  expect(screen.getByRole("button", { name: "#25 Pikachu" })).toBeInTheDocument();
});

test("Pokémon öffnen und Karte abhaken macht es grün", async () => {
  render(<App speicherFabrik={async () => speicherImSpeicher()} />);
  await userEvent.click(await screen.findByRole("button", { name: "#25 Pikachu" }));
  expect(screen.getByText("0/1 Vollbilder")).toBeInTheDocument();
  await userEvent.click(screen.getByRole("button", { name: "Pikachu-ex 238" }));
  await waitFor(() => expect(screen.getByText("1/1 Vollbilder")).toBeInTheDocument());
  await userEvent.click(screen.getByRole("button", { name: "← Illudex" }));
  expect(within(screen.getByRole("button", { name: "#25 Pikachu, im Besitz" })).getByText("Pikachu")).toBeInTheDocument();
});

test("Firebase nicht erreichbar: Meldung, Karten trotzdem da", async () => {
  render(<App speicherFabrik={() => Promise.reject(new Error("offline"))} />);
  expect(await screen.findByRole("button", { name: "#6 Glurak" })).toBeInTheDocument();
  expect(screen.getByRole("alert")).toHaveTextContent("Speichern gerade nicht möglich");
});
