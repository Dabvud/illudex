import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it, vi } from "vitest";
import { App } from "../src/App";
import { speicherImSpeicher } from "../src/sammlung/speicher";

vi.mock("../src/ansichten/Illudex", () => ({ Illudex: () => null }));

const sauber = () => Object.keys(localStorage).filter(k => k.startsWith("illudex.")).forEach(k => localStorage.removeItem(k));

it("neuer Name: warnt vor Tippfehlern, legt erst auf ausdrücklichen Knopf an und bietet ihn nach dem Abmelden an", async () => {
  sauber();
  const user = userEvent.setup();
  render(<App speicherFabrik={async () => speicherImSpeicher()} />);
  await user.type(screen.getByRole("textbox", { name: "Dein Name" }), "Mia");
  expect(await screen.findByText(/Unter „mia“ gibt es noch keine Sammlung/)).toBeVisible();
  await user.click(screen.getByRole("button", { name: "Neue Sammlung „mia“ anlegen" }));
  expect(localStorage.getItem("illudex.name")).toBe("mia");
  for (const name of ["Illudex", "Katalog", "Sammlung", "Binder"]) {
    expect(screen.getByRole("button", { name })).toBeVisible();
  }
  await user.click(screen.getByRole("button", { name: /^Abmelden/ }));
  expect(screen.getByRole("textbox", { name: "Dein Name" })).toBeVisible();
  expect(localStorage.getItem("illudex.name")).toBeNull();
  await user.click(screen.getByRole("button", { name: "mia" }));  // zuletzt auf diesem Gerät
  expect(localStorage.getItem("illudex.name")).toBe("mia");
});

it("bekannter Name: zeigt die gefundene Sammlung und meldet direkt an", async () => {
  sauber();
  const user = userEvent.setup();
  const sp = speicherImSpeicher({ max: { besitz: { a: true, b: true }, seiten: {}, wunsch: {}, listen: {} } });
  render(<App speicherFabrik={async () => sp} />);
  await user.type(screen.getByRole("textbox", { name: "Dein Name" }), "Max");
  expect(await screen.findByText("Sammlung gefunden: 2 Karten")).toBeVisible();
  await user.click(screen.getByRole("button", { name: "Weiter als „max“" }));
  expect(localStorage.getItem("illudex.name")).toBe("max");
});

it("ohne Verbindung lässt sich trotzdem weitermachen", async () => {
  sauber();
  const user = userEvent.setup();
  render(<App speicherFabrik={() => Promise.reject(new Error("offline"))} />);
  await user.type(screen.getByRole("textbox", { name: "Dein Name" }), "Mia");
  expect(await screen.findByText(/Konnte gerade nicht nachsehen/)).toBeVisible();
  await user.click(screen.getByRole("button", { name: "Weiter als „mia“" }));
  expect(localStorage.getItem("illudex.name")).toBe("mia");
});

it("Zurück ist immer da: am Start aus, nach einem Wechsel geht es einen Schritt zurück", async () => {
  localStorage.setItem("illudex.name", "mia");
  const user = userEvent.setup();
  render(<App speicherFabrik={async () => speicherImSpeicher()} />);
  const zurueck = await screen.findByRole("button", { name: "Zurück" });
  expect(zurueck).toBeDisabled();
  await user.click(screen.getByRole("button", { name: "Sammlung" }));
  expect(location.search).toBe("?r=sammlung");
  await user.click(screen.getByRole("button", { name: "Zurück" }));
  await waitFor(() => expect(location.search).toBe(""));
  expect(screen.getByRole("button", { name: "Illudex" })).toHaveAttribute("aria-current", "page");
});
