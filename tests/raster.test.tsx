import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { KartenRaster } from "../src/ansichten/KartenRaster";
import { leerePuffer } from "../src/daten/laden";

const k = (id: string, nr: string, vollbild?: true) => ({ id, nr, name: "Karte", bild: null, set: id.split("-")[0], ...(vollbild && { vollbild }) });
const KARTEN = [k("sv08-010", "010"), k("sv08-2", "2", true), k("sv01-100", "100", true)];
const nummern = () => within(screen.getByRole("list")).getAllByRole("button", { pressed: false }).map(b => b.getAttribute("aria-label")!.split(" ")[1]);

beforeEach(() => {
  leerePuffer(); localStorage.clear();
  vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify([
    { id: "sv08", erschienen: "2024-11-08", teile: ["sv08"] }, { id: "sv01", erschienen: "2023-03-31", teile: ["sv01"] }]))));
});
afterEach(() => vi.unstubAllGlobals());

test("Nummer ↑, nochmal klicken ↓, Datum, Nur Vollbild", async () => {
  render(<KartenRaster karten={KARTEN} besitz={() => false} umschalten={() => {}} />);
  expect(nummern()).toEqual(["2", "010", "100"]); // natürlich, nicht alphabetisch
  await userEvent.click(screen.getByRole("button", { name: "Nummer ↑" }));
  expect(nummern()).toEqual(["100", "010", "2"]);
  await userEvent.click(screen.getByRole("button", { name: "Datum" }));
  await screen.findByRole("button", { name: "Datum ↓" });
  expect(nummern()).toEqual(["2", "010", "100"]); // sv08 (neuer) vor sv01
  await userEvent.click(screen.getByText("Filter & Aktionen"));
  await userEvent.click(screen.getByRole("checkbox", { name: "Nur Vollbild" }));
  expect(nummern()).toEqual(["2", "100"]);
  expect(localStorage.getItem("illudex.nurVollbild")).toBe("1");
});
