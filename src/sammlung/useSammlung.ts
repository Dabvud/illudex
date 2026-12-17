import { useCallback, useEffect, useState } from "react";
import type { Sammlung } from "../typen";
import { kartenSchluessel } from "./schluessel";
import { leer, type Speicher } from "./speicher";

export const FEHLER_SPEICHERN = "Speichern gerade nicht möglich";

export function useSammlung(speicher: Speicher | null, name: string) {
  const [sammlung, setSammlung] = useState<Sammlung>(leer);
  const [fehler, setFehler] = useState<string | null>(null);
  useEffect(() => {
    setSammlung(leer());
    if (!speicher || !name) return;
    return speicher.beobachte(name, s => { setSammlung(s); setFehler(null); }, () => setFehler(FEHLER_SPEICHERN));
  }, [speicher, name]);
  const hat = useCallback((id: string) => Boolean(sammlung.besitz[kartenSchluessel(id)]), [sammlung]);
  const umschalten = useCallback((id: string) => {
    speicher?.setzeBesitz(name, id, !sammlung.besitz[kartenSchluessel(id)]).catch(() => setFehler(FEHLER_SPEICHERN));
  }, [speicher, name, sammlung]);
  return { sammlung, fehler, hat, umschalten, setFehler };
}
