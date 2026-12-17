import { useOrt } from "../ort";
import { KartenSuche } from "./KartenSuche";
import { Sets } from "./Sets";
import { Trainer } from "./Trainer";
import { Themen } from "./Themen";
import { Pokedex } from "./Pokedex";
import { Wunschliste } from "./Wunschliste";
import type { AnsichtProps } from "./props";
import "../stil/katalog.css";

const modi = [
  ["sets", "Sets", Sets], ["trainer", "Trainer", Trainer], ["themen", "Themen", Themen],
  ["pokedex", "Pokédex", Pokedex], ["wunsch", "Wunschliste", Wunschliste],
] as const;

export function Katalog(props: AnsichtProps) {
  const [ort, gehe] = useOrt();
  const modus = ort.karte || ort.set ? "sets" : ort.trainer ? "trainer" : ort.thema ? "themen" : ort.m;
  const [aktiv, , Ansicht] = modi.find(([id]) => id === modus) ?? modi[0];
  return <>
    <KartenSuche {...props}>
      <div className="katalog-filter" role="group" aria-label="Katalog">
        {modi.map(([id, name]) => <button key={id} aria-pressed={aktiv === id && !ort.q?.trim()}
          onClick={() => gehe({ ...Object.fromEntries(Object.keys(ort).filter(k => k !== "r").map(k => [k, null])), m: id })}>
          {name}
        </button>)}
      </div>
    </KartenSuche>
    {(!ort.q?.trim() || ort.karte) && <Ansicht {...props} />}
  </>;
}
