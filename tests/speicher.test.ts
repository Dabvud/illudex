import { act, renderHook, waitFor } from "@testing-library/react";
import { speicherImSpeicher, type Speicher } from "../src/sammlung/speicher";
import { useSammlung } from "../src/sammlung/useSammlung";

test("umschalten setzt und entfernt Besitz, auch bei IDs mit Punkt", async () => {
  const sp = speicherImSpeicher(); // stabil halten, sonst beobachtet der Hook bei jedem Rendern neu
  const { result } = renderHook(() => useSammlung(sp, "max"));
  act(() => result.current.umschalten("sv06.5-090"));
  await waitFor(() => expect(result.current.hat("sv06.5-090")).toBe(true));
  act(() => result.current.umschalten("sv06.5-090"));
  await waitFor(() => expect(result.current.hat("sv06.5-090")).toBe(false));
});

test("Fehler beim Beobachten zeigt Meldung statt Absturz", async () => {
  const kaputt: Speicher = { ...speicherImSpeicher(), beobachte: (_n, _cb, fehler) => { fehler(new Error("permission_denied")); return () => {}; } };
  const { result } = renderHook(() => useSammlung(kaputt, "max"));
  await waitFor(() => expect(result.current.ladeFehler).toBe(true)); // erster Abruf gescheitert ≠ Schreibfehler
  expect(result.current.sammlung.besitz).toEqual({});
});

test("Sammlungen getrennt je Name", async () => {
  const sp = speicherImSpeicher();
  await sp.setzeBesitz("anna", "sv08-001", true);
  const { result } = renderHook(() => useSammlung(sp, "max"));
  expect(result.current.hat("sv08-001")).toBe(false);
});
