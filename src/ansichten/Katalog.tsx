import { Sets } from "./Sets";
import type { AnsichtProps } from "./props";

/** Katalog wie in Bisasaldo: Modi Sets | Trainer | Themen | Pokédex | Wunschliste, Kartensuche oben. (Gerüst) */
export function Katalog(props: AnsichtProps) {
  return <Sets {...props} />;
}
