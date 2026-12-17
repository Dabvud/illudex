# Illudex für den Kollegen – Design (kurz)

**Warum:** Ein Kollege des Nutzers soll den Illudex aus Bisasaldo selbst nutzen und eine kleine eigene Sammlung pflegen,
unabhängig vom Pi und den Daten des Nutzers. Dazu Sets zum Abhaken und ein Binderseiten-Ersteller.

**Vom Nutzer entschieden (17.12.2026):** eigene Web-App auf GitHub wie die anderen Apps; Login nur mit Name, ohne
Passwort; Illudex + Sets + Binderseiten-Ersteller; Logo: Pokédex-artiges Cover mit einer Karte darin; Binder zuerst
**ohne** automatische Vorschläge (Farbe/Panorama brauchen den Bildindex des Pi).

**Ansätze:** A) Daten live im Browser von TCGdex (immer aktuell, aber ~150 Abrufe/4 MB beim ersten Start).
B) Datenpaket aus Bisasaldo exportieren (exakt gleiche Logik, aber Export/Push vom Pi nötig).
C) **Gewählt (Claudes Wahl):** Datenpaket wird beim Bauen auf GitHub aus TCGdex erzeugt, wöchentlich automatisch neu
(Actions-Zeitplan). Schnell im Browser, neue Sets kommen von selbst, kein Pi beteiligt. Vollbild-Regeln aus
`kartenbuch/pokedex.py` werden nach TypeScript übertragen.

**Claudes Entscheidungen (korrigierbar):**
- Stack wie Schnellwort/82-0: Vite + React + TypeScript + Vitest, PWA, GitHub Pages per Actions (Repo `Dabvud/illudex`).
- Daten (Build-Skript `scripts/daten.ts`): deutsche Sets (`/v2/de/sets`, je Set Karten mit Bild), Vollbilder per
  GraphQL wie Bisasaldo (Seltenheiten, Ultra-Rare-Regel vor S&S, Galerie-Sets), nur Karten mit deutscher Fassung;
  Karten ohne dexId über deutsche Pokémon-Namen (`pokemon_namen.json`, Tag Teams über „&“). Victini ans Ende von Gen 5.
- Sammlung je Name in Firebase Realtime DB (Projekt `schnellwort`, Pfad `illudex/sammler/<name>`), anonymer Login;
  Name wird im Browser gemerkt. Wer den Namen kennt, kann die Sammlung ändern (bewusst, kein Passwort).
- Ansichten: **Illudex** (Raster nach Pokédex-Nummer, grün bei Besitz, Klick → Vollbilder abhaken),
  **Sets** (Fortschritt je Set, Karten abhaken), **Binder** (benannte Seiten 3×3, Karte per Namenssuche ins Fach).
- Preise: Cardmarket-Preis im Kartendialog, bei Bedarf von TCGdex geholt.
- Keine Hub-Kachel (App ist für den Kollegen allein); kein Kaufen, keine Wunschliste, keine Vorschläge.

**Nicht-Ziele:** Verbindung zu Bisasaldo/Pi, Passwörter, Bildindex/Vorschläge.
**Anti-Ziel:** Langer erster Start; die App muss auf dem Handy flüssig sein.
**Offen für den Nutzer am Ende:** Datenbankregel für `illudex/` in der Firebase-Konsole eintragen (kein CLI-Zugang).
