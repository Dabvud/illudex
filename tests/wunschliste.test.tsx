import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Wunschliste } from "../src/ansichten/Wunschliste";
import { leerePuffer } from "../src/daten/laden";
import { speicherImSpeicher, type Speicher } from "../src/sammlung/speicher";
import { useSammlung } from "../src/sammlung/useSammlung";

const karte = (id: string, name: string, cent: number) =>
  ({ id, nr: id.split("-")[1], name, bild: `https://assets.tcgdex.net/de/x/${id}`, set: id.split("-")[0], cent });
const ALLE = [karte("sv06.5-090", "Glurak", 1200), karte("sv08-238", "Pikachu-ex", 300), karte("sv01-001", "Bisasam", 5)];

function Mit({ sp }: { sp: Speicher }) {
  const s = useSammlung(sp, "max");
  return <Wunschliste name="max" speicher={sp} s={s} oeffnen={() => {}} />;
}

beforeEach(() => {
  leerePuffer();
  vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify(ALLE))));
});
afterEach(() => vi.unstubAllGlobals());

test("leer: Hinweis", async () => {
  render(<Mit sp={speicherImSpeicher()} />);
  expect(await screen.findByText("Noch keine Wünsche – tippe ♡ unter einer Karte.")).toBeVisible();
  const ort = vi.fn();
  addEventListener("illudex-ort", ort, { once: true });
  await userEvent.click(screen.getByText("Zum Illudex"));
  expect(location.search).toBe("?r=illudex");
  expect(history.state.tiefe).toBe(1);
  expect(ort).toHaveBeenCalledOnce();
});

test("fehlende Preise bleiben nach Entfernen des letzten bekannten Preises sichtbar", async () => {
  vi.stubGlobal("fetch", async () => Response.json([ALLE[0], { ...ALLE[1], cent: undefined }]));
  const sp = speicherImSpeicher();
  await sp.setze("max", ["wunsch", "sv06,5-090"], true);
  await sp.setze("max", ["wunsch", "sv08-238"], true);
  render(<Mit sp={sp} />);
  expect(await screen.findByText(/~12,00 € · 1 ohne Preis/)).toBeVisible();
  await userEvent.click(screen.getByLabelText("Glurak 090 von der Wunschliste nehmen"));
  expect(await screen.findByText("1 Karte · Restkosten unbekannt")).toBeVisible();
});

test("gewünschte Karten, Summe der fehlenden, Besitz markiert, ♥ entfernt", async () => {
  const sp = speicherImSpeicher();
  await sp.setze("max", ["wunsch", "sv06,5-090"], true);
  await sp.setze("max", ["wunsch", "sv08-238"], true);
  await sp.setzeBesitz("max", "sv08-238", true);
  render(<Mit sp={sp} />);
  const zeile = await screen.findByText(/fehlt noch/);
  expect(zeile.textContent!.replace(/ /g, " ")).toBe("2 Karten · fehlt noch ~12,00 € · 1 schon im Besitz (✓)");
  expect(screen.getByRole("button", { name: "Pikachu-ex 238, im Besitz ansehen" })).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: /Bisasam/ })).toBeNull();
  await userEvent.click(screen.getByRole("button", { name: "Glurak 090 von der Wunschliste nehmen" }));
  await waitFor(() => expect(screen.queryByRole("button", { name: "Glurak 090 ansehen" })).toBeNull());
  expect(screen.getByText(/^1 Karte ·/)).toBeInTheDocument();
});
