import { useCallback, useEffect, useState } from "react";
import type { Sammlung } from "../typen";
import { kartenSchluessel } from "./schluessel";
import { leer, type Speicher } from "./speicher";

export const FEHLER_SPEICHERN = "Speichern gerade nicht möglich";

export function useSammlung(speicher: Speicher | null, name: string) {
  const [sammlung, setSammlung] = useState<Sammlung>(leer);
  const [fehler, setFehler] = useState<string | null>(null);
  const [geladen, setGeladen] = useState(false); // erster Stand da – vorher nicht „leere Sammlung“ zeigen
  const [ladeFehler, setLadeFehler] = useState(false); // erster Abruf gescheitert: nicht als leere Sammlung zeigen
  const [versuch, setVersuch] = useState(0);
  useEffect(() => {
    setSammlung(leer()); setGeladen(false); setLadeFehler(false);
    if (!speicher || !name) return;
    let da = false;
    return speicher.beobachte(name, s => { da = true; setSammlung(s); setFehler(null); setGeladen(true); setLadeFehler(false); },
      () => { if (da) setFehler(FEHLER_SPEICHERN); else setLadeFehler(true); });
  }, [speicher, name, versuch]);
  const neuLaden = useCallback(() => setVersuch(v => v + 1), []);
  const hat = useCallback((id: string) => Boolean(sammlung.besitz[kartenSchluessel(id)]), [sammlung]);
  const umschalten = useCallback((id: string) => {
    speicher?.setzeBesitz(name, id, !sammlung.besitz[kartenSchluessel(id)]).catch(() => setFehler(FEHLER_SPEICHERN));
  }, [speicher, name, sammlung]);
  const melden = useCallback((p: Promise<void> | undefined) => { p?.catch(() => setFehler(FEHLER_SPEICHERN)); }, []);
  /** Anzahl Exemplare (0 = nicht im Besitz). */
  const anzahl = useCallback((id: string) => {
    const w = sammlung.besitz[kartenSchluessel(id)];
    return w === true ? 1 : typeof w === "number" ? w : 0;
  }, [sammlung]);
  const setzeAnzahl = useCallback((id: string, n: number) => {
    const k = Math.max(0, Math.min(99, Math.round(n)));
    melden(speicher?.setze(name, ["besitz", kartenSchluessel(id)], k === 0 ? null : k === 1 ? true : k));
  }, [speicher, name, melden]);
  const wunsch = useCallback((id: string) => Boolean(sammlung.wunsch[kartenSchluessel(id)]), [sammlung]);
  const umschaltenWunsch = useCallback((id: string) => {
    melden(speicher?.setze(name, ["wunsch", kartenSchluessel(id)], sammlung.wunsch[kartenSchluessel(id)] ? null : true));
  }, [speicher, name, sammlung, melden]);
  /** Rohes Schreiben (Listen usw.), Fehler landen in der Meldung. */
  const setze = useCallback((teile: string[], wert: unknown) => melden(speicher?.setze(name, teile, wert)), [speicher, name, melden]);
  return { sammlung, fehler, geladen, ladeFehler, neuLaden, hat, umschalten, setFehler, anzahl, setzeAnzahl, wunsch, umschaltenWunsch, setze };
}
