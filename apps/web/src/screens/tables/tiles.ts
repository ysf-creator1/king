import { FAKE, WILD, colorOfKind, faceOf, kindOf, numberOfKind } from "@king/games";
import { format, strings } from "../../i18n";

const t = strings.tiles;

export function kindName(kind: number): string {
  return `${t.colors[colorOfKind(kind)]} ${numberOfKind(kind)}`;
}

/** Ekran okuyucu adı: "Mavi 5", "Okey (Mavi 5)", "Sahte okey (Mavi 5 yerine)". */
export function tileName(tile: number, okey: number): string {
  const kind = kindOf(tile);
  if (kind === FAKE) return format(t.fake, { tile: kindName(okey) });
  return faceOf(tile, okey) === WILD ? format(t.okey, { tile: kindName(kind) }) : kindName(kind);
}
