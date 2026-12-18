import { useCallback, useEffect, useState } from "react";
import type { Sammlung } from "../typen";
import { kartenSchluessel } from "./schluessel";
import { leer, type Speicher } from "./speicher";

export const FEHLER_SPEICHERN = "Speichern gerade nicht möglich";

const CACHE = (name: string) => "illudex.stand." + name;
/** Namen, die auf diesem Gerät schon eine Sammlung geöffnet haben (aus dem gemerkten Stand). */
export const gemerkteNamen = () => Object.keys(localStorage).filter(k => k.startsWith(CACHE(""))).map(k => k.slice(CACHE("").length)).sort();
export function gemerkterStand(name: string): Sammlung | null {
  try { const roh = name ? localStorage.getItem(CACHE(name)) : null; return roh ? { ...leer(), ...JSON.parse(roh) } : null; } catch { return null; }
}

/** merken=false (offline, nur Arbeitsspeicher): Stand nicht auf dem Gerät ablegen, er ginge beim Neuladen verloren. */
export function useSammlung(speicher: Speicher | null, name: string, merken = true) {
  const [sammlung, setSammlung] = useState<Sammlung>(leer);
  const [fehler, setFehler] = useState<string | null>(null);
  const [geladen, setGeladen] = useState(false); // erster Stand da – vorher nicht „leere Sammlung“ zeigen
  const [ladeFehler, setLadeFehler] = useState(false); // erster Abruf gescheitert: nicht als leere Sammlung zeigen
  const [versuch, setVersuch] = useState(0);
  useEffect(() => {
    // Letzter Stand auf dem Gerät: sofort zeigen (spart am Handy ~1 s Firebase-Anmeldung), Firebase gleicht danach ab
    const gemerkt = gemerkterStand(name);
    setSammlung(gemerkt ?? leer()); setGeladen(!!gemerkt); setLadeFehler(false);
    if (!speicher || !name) return;
    let da = !!gemerkt; // mit gemerktem Stand ist ein Verbindungsfehler kein „nicht geladen“
    return speicher.beobachte(name, s => {
      da = true; setSammlung(s); setFehler(null); setGeladen(true); setLadeFehler(false);
      if (merken) try { localStorage.setItem(CACHE(name), JSON.stringify(s)); } catch { /* Speicher voll: dann ohne Schnellstart */ }
    }, () => { if (da) setFehler(FEHLER_SPEICHERN); else setLadeFehler(true); });
  }, [speicher, name, versuch, merken]);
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
