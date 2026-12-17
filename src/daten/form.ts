import { suchtext } from "./suche";

export const formen = ["Alle", "Normal", "Proto", "Mega", "Regional", "Trainer"] as const;

export function form(name: string) {
  const basis = name.trim().replace(/(?:[\s-]+(?:ex|gx|v|vmax|vstar|v-union|break|lv\.?\s*x|prism(?:\s*star)?|prisma|δ|◇|☆|\(delta species\)))+$/i, "");
  const t = suchtext(basis).replaceAll("’", "'");
  if (/(?:^|\s)(?:proto|primal)[\s-]+/.test(t)) return "proto";
  if (/(?:^|\s)(?:mega|m)[\s-]+/.test(t)) return "mega";
  if (/(?:^|\s)(?:alolan?|galar(?:ian)?|hisui(?:an)?|paldean?)[\s-]+/.test(t)) return "regional";
  if (/^(?:dark|light|shining|dunkle[rs]?|helle[rs]?|schimmernde[rs]?)[\s-]/.test(t)) return "normal";
  return /^.+?(?:'s|s')\s+|^(?:[\p{L}\w.-]+\s+)*[\p{L}\w.-]+s\s+/u.test(t) ? "trainer" : "normal";
}
