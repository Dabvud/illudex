export type GqlKarte = {
  id: string;
  localId: string;
  dexId: number[] | null;
  set: { id: string; cardCount: { official: number } };
};

export function ultraVollbild(karten: GqlKarte[]): GqlKarte[] {
  const nummern = new Map<string, Set<number>>();
  for (const { set, localId } of karten) {
    if (!nummern.has(set.id)) nummern.set(set.id, new Set());
    if (/^\d+$/.test(localId)) nummern.get(set.id)!.add(Number(localId));
  }
  return karten.filter(({ set, localId }) => {
    if (/^(swsh|sv|me)/.test(set.id) || !/^\d+$/.test(localId)) return true;
    const block = nummern.get(set.id)!;
    for (let n = set.cardCount.official; n > Number(localId); n--) {
      if (!block.has(n)) return false;
    }
    return true;
  });
}
