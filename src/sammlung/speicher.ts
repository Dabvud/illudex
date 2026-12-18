import type { BinderSeite, Sammlung } from "../typen";
import { kartenSchluessel } from "./schluessel";

export type Speicher = {
  beobachte(name: string, cb: (s: Sammlung) => void, fehler: (e: Error) => void): () => void;
  setzeBesitz(name: string, kartenId: string, ja: boolean): Promise<void>;
  speichereSeite(name: string, id: string, seite: BinderSeite): Promise<void>;
  loescheSeite(name: string, id: string): Promise<void>;
  /** Allgemeines Schreiben unter illudex/sammler/<name>/<teile…>; null löscht. Für Anzahl, Wunsch, Listen. */
  setze(name: string, teile: string[], wert: unknown): Promise<void>;
  /** Anzahl Karten unter diesem Namen; null, wenn es den Namen noch nicht gibt. Für die Anmeldung (Tippfehler erkennen). */
  zaehle(name: string): Promise<number | null>;
};

export const leer = (): Sammlung => ({ besitz: {}, seiten: {}, wunsch: {}, listen: {} });

function normalisiere(wert: unknown): Sammlung {
  const w = (wert ?? {}) as Partial<Sammlung>;
  const seiten: Record<string, BinderSeite> = {};
  for (const [id, s] of Object.entries(w.seiten ?? {})) {
    // RTDB speichert leere Fächer nicht: immer auf 9 auffüllen
    const faecher = Array.from({ length: 9 }, (_, i) => (s?.faecher as (string | null)[] | undefined)?.[i] ?? null);
    seiten[id] = { name: s?.name ?? "Seite", faecher };
  }
  const listen: Sammlung["listen"] = {};
  for (const [id, l] of Object.entries(w.listen ?? {})) listen[id] = { name: l?.name ?? "Liste", karten: { ...(l?.karten ?? {}) } };
  return { besitz: { ...(w.besitz ?? {}) }, seiten, wunsch: { ...(w.wunsch ?? {}) }, listen };
}

/** Speicher, der sofort benutzbar ist, während der echte (Firebase) noch lädt: alles wartet auf ihn, nichts geht verloren. */
export function spaeterSpeicher(echt: Promise<Speicher>): Speicher {
  return {
    beobachte(name, cb, fehler) {
      let aus = () => {}, beendet = false;
      echt.then(sp => { if (!beendet) aus = sp.beobachte(name, cb, fehler); });
      return () => { beendet = true; aus(); };
    },
    setzeBesitz: (...a) => echt.then(sp => sp.setzeBesitz(...a)),
    speichereSeite: (...a) => echt.then(sp => sp.speichereSeite(...a)),
    loescheSeite: (...a) => echt.then(sp => sp.loescheSeite(...a)),
    setze: (...a) => echt.then(sp => sp.setze(...a)),
    zaehle: name => echt.then(sp => sp.zaehle(name)),
  };
}

/** Für Tests und als Notbehelf: alles nur im Arbeitsspeicher (optional mit Startstand je Name). */
export function speicherImSpeicher(start: Record<string, Sammlung> = {}): Speicher {
  const daten = new Map<string, Sammlung>(Object.entries(structuredClone(start)));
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
    async setze(name, teile, wert) {
      let ziel = mit(name) as unknown as Record<string, unknown>;
      for (const t of teile.slice(0, -1)) ziel = (ziel[t] ??= {}) as Record<string, unknown>;
      if (wert === null) delete ziel[teile.at(-1)!]; else ziel[teile.at(-1)!] = structuredClone(wert);
      melde(name);
    },
    async zaehle(name) { return daten.has(name) ? Object.keys(daten.get(name)!.besitz ?? {}).length : null; },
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
    async setze(name, teile, wert) { await anmelden(); await db.set(pfad(name, ...teile), wert); },
    async zaehle(name) {
      await anmelden();
      const snap = await db.get(pfad(name));
      return snap.exists() ? Object.keys((snap.val() as { besitz?: object }).besitz ?? {}).length : null;
    },
  };
}
