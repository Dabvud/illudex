import { act, renderHook, waitFor } from "@testing-library/react";
import { leer as leerSammlung, spaeterSpeicher, speicherImSpeicher, type Speicher } from "../src/sammlung/speicher";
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

test("Schnellstart: gemerkter Stand ist sofort da, Firebase-Stand ersetzt ihn", async () => {
  localStorage.setItem("illudex.stand.max", JSON.stringify({ besitz: { "sv08-001": true } }));
  const sp = speicherImSpeicher();
  let melde: ((s: ReturnType<typeof leerSammlung>) => void) | null = null;
  const langsam: Speicher = { ...sp, beobachte: (_n, cb) => { melde = cb; return () => {}; } };
  const { result } = renderHook(() => useSammlung(langsam, "max"));
  expect(result.current.geladen).toBe(true);
  expect(result.current.hat("sv08-001")).toBe(true);
  await act(async () => melde!({ ...leerSammlung(), besitz: { "sv08-002": true } }));
  expect(result.current.hat("sv08-001")).toBe(false);
  expect(JSON.parse(localStorage.getItem("illudex.stand.max")!).besitz).toEqual({ "sv08-002": true });
});

test("spaeterSpeicher: Häkchen vor dem Firebase-Start gehen nicht verloren", async () => {
  const echt = speicherImSpeicher();
  let fertig!: (sp: Speicher) => void;
  const sp = spaeterSpeicher(new Promise(r => { fertig = r; }));
  const { result } = renderHook(() => useSammlung(sp, "max"));
  act(() => result.current.umschalten("sv08-001"));
  await act(async () => fertig(echt));
  await waitFor(() => expect(result.current.hat("sv08-001")).toBe(true));
});

test("Offline: Ersatzspeicher startet mit dem gemerkten Stand und überschreibt ihn nicht", async () => {
  localStorage.setItem("illudex.stand.max", JSON.stringify({ besitz: { "sv08-001": true } }));
  const sp = speicherImSpeicher({ max: { ...leerSammlung(), besitz: { "sv08-001": true } } });
  const { result } = renderHook(() => useSammlung(sp, "max", false));
  act(() => result.current.umschalten("sv08-002"));
  await waitFor(() => expect(result.current.hat("sv08-002")).toBe(true));
  expect(result.current.hat("sv08-001")).toBe(true);
  expect(JSON.parse(localStorage.getItem("illudex.stand.max")!).besitz).toEqual({ "sv08-001": true });
});
