import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it, vi } from "vitest";
import { App } from "../src/App";
import { speicherImSpeicher } from "../src/sammlung/speicher";

vi.mock("../src/ansichten/Illudex", () => ({ Illudex: () => null }));

it("speichert den Namen, zeigt alle Reiter und meldet wieder ab", async () => {
  localStorage.removeItem("illudex.name");
  const user = userEvent.setup();
  render(<App speicherFabrik={async () => speicherImSpeicher()} />);
  await user.type(screen.getByRole("textbox", { name: "Dein Name" }), "Mia");
  await user.click(screen.getByRole("button", { name: "Los geht's" }));
  expect(localStorage.getItem("illudex.name")).toBe("mia");
  for (const name of ["Illudex", "Katalog", "Sammlung", "Binder"]) {
    expect(screen.getByRole("button", { name })).toBeVisible();
  }
  await user.click(screen.getByRole("button", { name: /^Abmelden/ }));
  expect(screen.getByRole("textbox", { name: "Dein Name" })).toBeVisible();
  expect(localStorage.getItem("illudex.name")).toBeNull();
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
