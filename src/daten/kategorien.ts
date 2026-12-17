import type { Karte } from "../typen";

export const kategorien: { id: string; name: string; passt: (k: Karte) => boolean }[] = [
  { id: "amazing", name: "Amazing Rares", passt: k => k.selten === "Atemberaubend" },
  { id: "strahlend", name: "Strahlende Pokémon", passt: k => k.selten === "Selten, Strahlend" },
  { id: "shiny", name: "Shiny", passt: k => ["Shiny rare", "Shiny rare V", "Shiny rare VMAX", "ultraselten, Schillernd"].includes(k.selten ?? "") },
  { id: "trainer-galerie", name: "Trainer-Galerie", passt: k => /^swsh(9|10|11|12)tg$/.test(k.set) },
  { id: "trainer-pokemon", name: "Trainer-Pokémon (Ultra Rare)", passt: k =>
    (k.set === "sv09" || k.set === "sv10") && k.selten === "Ultra Selten" && /s .+-ex$/.test(k.name) },
  { id: "legend", name: "LEGEND", passt: k => k.selten === "LEGENDE" },
];
