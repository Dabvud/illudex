import type { Karte } from "../typen";
import { melde } from "../hinweis";
import { pop } from "../zeiger";
import "../stil/pokedex.css";

/** Unter jeder Karte: Karten-Symbol mit ＋ (habe ich) und ♡ (Wunschliste), überall gleich. */
export function KartenAktionen({ k, meins, umschalten, gewuenscht, umschaltenWunsch }: {
  k: Karte; meins: boolean; umschalten: (id: string) => void;
  gewuenscht?: boolean; umschaltenWunsch?: (id: string) => void;
}) {
  return (
    <div className="kachel-aktionen">
      <button type="button" className={"kachel-plus" + (meins ? " an" : "")} aria-pressed={meins}
        aria-label={`${k.name} ${k.nr} ${meins ? "aus der Sammlung nehmen" : "zur Sammlung hinzufügen"}`}
        title={meins ? "In der Sammlung – tippen zum Entfernen" : "Zur Sammlung hinzufügen"}
        onClick={e => {
          if (!meins) pop(e.currentTarget);
          // Gewünschte Karte gekauft: gleich von der Wunschliste nehmen (Rückgängig stellt beides her)
          const kauf = !meins && gewuenscht && umschaltenWunsch;
          melde({ id: k.id, name: k.name, art: kauf ? "kauf" : "besitz" });
          umschalten(k.id); if (kauf) umschaltenWunsch(k.id);
        }}>
        <svg viewBox="0 0 20 24" width="20" height="24" aria-hidden="true">
          <rect x="1.5" y="1.5" width="17" height="21" rx="2.5" fill={meins ? "currentColor" : "none"} stroke="currentColor" strokeWidth="2" />
          <path d={meins ? "M5.5 12.5l3 3 6-6.5" : "M10 7v10M5 12h10"} fill="none" stroke={meins ? "var(--flaeche)" : "currentColor"} strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>
      {umschaltenWunsch && <button type="button" className={"herz" + (gewuenscht ? " an" : "")} aria-pressed={!!gewuenscht}
        aria-label={`${k.name} ${k.nr} ${gewuenscht ? "von der Wunschliste nehmen" : "auf die Wunschliste"}`}
        title={gewuenscht ? "Auf der Wunschliste" : "Auf die Wunschliste"}
        onClick={e => { if (!gewuenscht) pop(e.currentTarget); melde({ id: k.id, name: k.name, art: "wunsch" }); umschaltenWunsch(k.id); }}>{gewuenscht ? "♥" : "♡"}</button>}
    </div>
  );
}
