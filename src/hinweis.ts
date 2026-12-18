/** Kurze Rückmeldung nach ＋/♡ mit „Rückgängig“; App zeigt sie, liest den alten Stand selbst (vor dem Umschalten gesendet). */
export type Aenderung = { id: string; name: string; art: "besitz" | "wunsch" | "kauf" };
export const melde = (a: Aenderung) => dispatchEvent(new CustomEvent<Aenderung>("illudex-aenderung", { detail: a }));
