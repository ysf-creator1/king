import { COLORS, FAKE, colorOfKind, kindOf, numberOfKind } from "@king/games";
import s from "./Tiles.module.css";
import { tileName } from "./tiles";

/** Her rengin ayrı şekli var: renk seçemeyen de ayırt eder. */
const PIPS = [
  <circle key="y" cx="8" cy="8" r="6" />,
  <path key="b" d="M8 1 15 8 8 15 1 8Z" />,
  <path key="k" d="M8 1.5 15 14H1Z" />,
  <path key="r" d="M8 14.5C2 9.5 1 7.4 1 5.2A3.7 3.7 0 0 1 8 3.6a3.7 3.7 0 0 1 7 1.6c0 2.2-1 4.3-7 9.3Z" />,
] as const;

function Pip({ color }: { color: number }) {
  return (
    <svg className={s.pip} viewBox="0 0 16 16" aria-hidden="true" focusable="false">
      {PIPS[color]}
    </svg>
  );
}

/** Çizim olarak: yazı olsaydı düğmenin görünen adıyla etiketi tutmazdı. */
function Star({ className }: { className: string | undefined }) {
  return (
    <svg className={className} viewBox="0 0 16 16" aria-hidden="true" focusable="false">
      <path d="m8 1 2.1 4.6 5 .5-3.8 3.3 1.1 4.9L8 11.8l-4.4 2.5 1.1-4.9L.9 6.1l5-.5Z" />
    </svg>
  );
}

/** Okey taşının yüzü. `okey`: elin okeyi (işaretlemek ve sahte okeyin değerini yazmak için). */
export function TileFace({ tile, okey, label = true, as }: { tile: number; okey: number; label?: boolean; /** Yerdeki perde okeyin tuttuğu taş: sayısı okeyin üstüne yazılır. */ as?: number }) {
  const kind = kindOf(tile);
  const fake = kind === FAKE;
  const shown = fake ? okey : kind === okey && as !== undefined ? as : kind;
  const color = colorOfKind(shown);
  return (
    <span
      className={[s.tile, kind === okey ? s.isOkey : "", fake ? s.isFake : ""].join(" ")}
      data-color={COLORS[color]}
      {...(label ? { role: "img", "aria-label": tileName(tile, okey) } : { "aria-hidden": true })}
    >
      {fake && <Star className={s.star} />}
      <span className={s.number}>{numberOfKind(shown)}</span>
      <Pip color={color} />
      {kind === okey && <Star className={s.okeyMark} />}
    </span>
  );
}

export function TileBack() {
  return <span className={[s.tile, s.back].join(" ")} aria-hidden="true" />;
}
