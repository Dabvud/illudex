# Bauliste: Bisasaldo-Funktionen für Illudex (Inventur 17.12.2026)

Quelle: Inventur von katalog.html, sammlung.html, binder.html (+ api.js, katalog.py, sammlung.py, pokedex.py, kategorien.py)
in Kartenbuch. A = statisch machbar, B = braucht zusätzliche öffentliche Daten (PokeAPI), C = braucht Server/eBay/Einkauf → nicht übernehmen.

## Schon da
Set-Kacheln (Logo, Kürzel · Jahr), Untersets beim Hauptset, Nur Vollbild, Sortierung Nummer/Datum ↑↓, Illudex mit Gen-Filter,
Victini am Ende Gen 5, Dialog mit Blättern + Cardmarket/eBay-Links + Preis, Trainer, Themen, Kartensuche (in Arbeit).

## Noch bauen (A/B), nach Nutzen
1. Datenfelder: Seltenheit, Pokédex-Nummern, Form, Cardmarket-Preis (avg/trend/avg30), offizielle Setgröße
2. URL-Zustand, Browser-Zurück, Rücksprung zum zuletzt geöffneten Eintrag, Direktlink ?karte=
3. Set-Wert + fehlender Wert je Set, Set-Sortierung (Datum/Fehlwert/Fortschritt/Name), Preis im Raster + Preissortierung
4. Seltenheits-Chips mit Kürzel-Abzeichen, Mehrfachauswahl „als vorhanden markieren“
5. Übersichtskacheln mit Zahlen, „Fast komplett“
6. Kategorien: Amazing Rares, Strahlende, Shiny, Trainer-Galerie, Trainer-Pokémon, LEGEND
7. Pokédex mit allen Karten je Pokémon, Sprites, Stand je Gen
8. Entwicklungsreihe + „✦ Fullarts der Reihe“
9. Wunschliste ohne eBay: ♡, Wunsch-Reiter, „günstigste wünschen“, „Mit Budget vervollständigen“
10. Automatischer Binder aller eigenen Karten: Binder/Raster, ← → + Wischen, Doppelseite, Sortierung, Kartenart-Register, Schalter Preise/Bulk/Fehlende, Wertzeile
11. Anzahl Exemplare + Doppelte
12. Auswertung light: Wert, Top 10, Wert je Set, Steigt/Fällt
13. Form-Chips, Vorschläge unter dem Suchfeld, Schnellsuche, Pokémon-Filter im Binder
14. Themen-Typ-Emojis
15. Dialog: Limitless, „Springen zu“, Set-Link, „auf Binderseite legen“
16. Eigene Listen
17. Illudex-Ersatz „normale Karte“ / „nur auf Englisch“
18. Kleinkram: kaputtes Bild → „Kein Bild“, Ersatzbildpfade Galerien/Classic, sma → HIF

## Nicht übertragbar (C)
eBay-Preisabruf, Auktionssuche/Glocke/ntfy, Höchstpreis-Suche, Kaufpreise/Gewinn/Verläufe, Versand aus Einstellungen.
