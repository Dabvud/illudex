import type { AnsichtProps } from "./props";
import { Katalog } from "./Trainer";

export function Themen(props: AnsichtProps) {
  return <Katalog {...props} datei="themen.json" />;
}
