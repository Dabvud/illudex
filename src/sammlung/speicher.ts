import type { BinderSeite, Sammlung } from "../typen";
import { kartenSchluessel } from "./schluessel";

export type Speicher = {
  beobachte(name: string, cb: (s: Sammlung) => void, fehler: (e: Error) => void): () => void;
  setzeBesitz(name: string, kartenId: string, ja: boolean): Promise<void>;
  speichereSeite(name: string, id: string, seite: BinderSeite): Promise<void>;
  loescheSeite(name: string, id: string): Promise<void>;
};

export const leer = (): Sammlung => ({ besitz: {}, seiten: {} });

function normalisiere(wert: unknown): Sammlung {
  const w = (wert ?? {}) as Partial<Sammlung>;
  const seiten: Record<string, BinderSeite> = {};
  for (const [id, s] of Object.entries(w.seiten ?? {})) {
    // RTDB speichert leere Fächer nicht: immer auf 9 auffüllen
    const faecher = Array.from({ length: 9 }, (_, i) => (s?.faecher as (string | null)[] | undefined)?.[i] ?? null);
    seiten[id] = { name: s?.name ?? "Seite", faecher };
  }
  return { besitz: { ...(w.besitz ?? {}) }, seiten };
}

/** Für Tests und als Notbehelf: alles nur im Arbeitsspeicher. */
export function speicherImSpeicher(): Speicher {
  const daten = new Map<string, Sammlung>();
  const hoerer = new Map<string, Set<(s: Sammlung) => void>>();
  const melde = (name: string) => hoerer.get(name)?.forEach(cb => cb(normalisiere(structuredClone(daten.get(name)))));
  const mit = (name: string) => daten.get(name) ?? (daten.set(name, leer()), daten.get(name)!);
  return {
    beobachte(name, cb) {
      if (!hoerer.has(name)) hoerer.set(name, new Set());
      hoerer.get(name)!.add(cb);
      cb(normalisiere(structuredClone(daten.get(name))));
      return () => hoerer.get(name)?.delete(cb);
    },
    async setzeBesitz(name, id, ja) {
      const s = mit(name);
      if (ja) s.besitz[kartenSchluessel(id)] = true; else delete s.besitz[kartenSchluessel(id)];
      melde(name);
    },
    async speichereSeite(name, id, seite) { mit(name).seiten[id] = structuredClone(seite); melde(name); },
    async loescheSeite(name, id) { delete mit(name).seiten[id]; melde(name); },
  };
}

export async function firebaseSpeicher(): Promise<Speicher> {
  const [{ getApp, getApps, initializeApp }, { getAuth, signInAnonymously }, db, { FIREBASE_CONFIG }] = await Promise.all([
    import("firebase/app"), import("firebase/auth"), import("firebase/database"), import("./firebase-config"),
  ]);
  const app = getApps().length ? getApp() : initializeApp(FIREBASE_CONFIG!);
  const auth = getAuth(app);
  let anmeldung: Promise<void> | null = null;
  const anmelden = () => {
    if (auth.currentUser) return Promise.resolve();
    anmeldung ??= signInAnonymously(auth).then(() => undefined, e => { anmeldung = null; throw e; });
    return anmeldung;
  };
  const datenbank = db.getDatabase(app);
  const pfad = (name: string, ...teile: string[]) => db.ref(datenbank, ["illudex/sammler", name, ...teile].join("/"));
  return {
    beobachte(name, cb, fehler) {
      let aus = () => {};
      let beendet = false;
      anmelden().then(() => {
        if (!beendet) aus = db.onValue(pfad(name), snap => cb(normalisiere(snap.val())), fehler);
      }, fehler);
      return () => { beendet = true; aus(); };
    },
    async setzeBesitz(name, id, ja) { await anmelden(); await db.set(pfad(name, "besitz", kartenSchluessel(id)), ja ? true : null); },
    async speichereSeite(name, id, seite) { await anmelden(); await db.set(pfad(name, "seiten", id), seite); },
    async loescheSeite(name, id) { await anmelden(); await db.set(pfad(name, "seiten", id), null); },
  };
}
