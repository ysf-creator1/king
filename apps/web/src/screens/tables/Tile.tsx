import { COLORS, FAKE, colorOfKind, kindOf, numberOfKind } from "@king/games";
import { format, strings } from "../../i18n";
import s from "./Tiles.module.css";
import { kindName, tileName } from "./tiles";

/** Her rengin ayrı şekli var: renk seçemeyen de ayırt eder (Ayarlar → "Taşlarda şekil göster"). */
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

/** Sahte okeyin kendine özgü işareti: rakamsız yeşil halka (gerçek taştaki gibi ayrı bir desen). */
function FakeMark() {
  return (
    <svg className={s.fakeMark} viewBox="0 0 40 40" aria-hidden="true" focusable="false">
      <circle cx="20" cy="20" r="15" fill="none" stroke="currentColor" strokeWidth="4" />
      <circle cx="20" cy="20" r="7" fill="currentColor" />
    </svg>
  );
}

/**
 * Okey taşının yüzü (gerçek taş gibi): renkli kalın rakam, altında aynı renkte nokta. Okey altın çerçeveli,
 * köşesinde yıldız; sahte okey rakamsız kendi işaretiyle, tuttuğu değer köşede küçük.
 * `okey`: elin okeyi (işaretlemek ve sahte okeyin değerini yazmak için).
 */
export function TileFace({
  tile,
  okey,
  label = true,
  as,
  fly = false,
  flip = false,
}: {
  tile: number;
  okey: number;
  label?: boolean;
  /** Yerdeki perde okeyin tuttuğu taş: sayısı okeyin üstüne yazılır. */
  as?: number;
  /** Masadaki gerçek taş: yer değiştirince uçar (components/flight). Gösterge kopyaları uçmaz. */
  fly?: boolean;
  /** Yerdeki perde okey: gerçek masadaki gibi ters konur, kendi yüzüyle görünür. */
  flip?: boolean;
}) {
  const kind = kindOf(tile);
  const fake = kind === FAKE;
  const shown = fake ? okey : kind === okey && as !== undefined ? as : kind;
  const color = colorOfKind(shown);
  return (
    <span
      className={[s.tile, kind === okey ? s.isOkey : "", fake ? s.isFake : "", flip ? s.flipped : ""].join(" ")}
      data-color={COLORS[color]}
      data-fly={fly ? `t:${tile}` : undefined}
      {...(label ? { role: "img", "aria-label": tileName(tile, okey) } : { "aria-hidden": true })}
    >
      {fake ? (
        <>
          <FakeMark />
          <span className={s.fakeValue} data-color={COLORS[color]}>
            {numberOfKind(shown)}
          </span>
        </>
      ) : (
        <>
          <span className={s.number}>{numberOfKind(shown)}</span>
          <span className={s.dot} aria-hidden="true" />
          <Pip color={color} />
        </>
      )}
      {kind === okey && <Star className={s.okeyMark} />}
    </span>
  );
}

/** Taşın arkası. `fly`: ıstakada ters duran gerçek taş (okey) uçabilsin diye kimliği. */
export function TileBack({ fly, className }: { fly?: number; className?: string } = {}) {
  return <span className={[s.tile, s.back, className ?? ""].join(" ")} data-fly={fly === undefined ? undefined : `t:${fly}`} aria-hidden="true" />;
}

/**
 * Atılan taşlar: üstteki görünür, bir önceki altında durur (yeni taş onun üstüne iner).
 * `zone`: uçuş bölgesi; her köşe ayrı (components/flight).
 */
export function DiscardStack({ tiles, okey, label = true, zone, depth = true }: { tiles: readonly number[]; okey: number; label?: boolean; zone: string; depth?: boolean }) {
  const top = tiles.at(-1);
  // Düğme içinde (soldan al) alttaki taş gösterilmez: düğmenin görünen yazısı adıyla uyuşsun.
  const under = depth ? tiles.at(-2) : undefined;
  if (top === undefined) return <span className={s.emptyTile} data-zone={zone} />;
  return (
    <span className={s.stack} data-zone={zone}>
      {under !== undefined && <TileFace key={under} tile={under} okey={okey} label={false} fly />}
      <TileFace key={top} tile={top} okey={okey} label={label} fly />
    </span>
  );
}

/**
 * Ortadaki gösterge (Okey, 101, Perişan): gerçek masadaki gibi yalnız gösterge taşı, altında küçük "Gösterge".
 * Okeyin ne olduğu ayrıca gösterilmez; ekran okuyucu için etikette söylenir.
 */
export function Indicator({ view }: { view: { readonly indicator: number; readonly okey: number } }) {
  return (
    <div
      className={s.indicator}
      role="img"
      aria-label={format(strings.tiles.indicatorIs, { tile: kindName(kindOf(view.indicator)), okey: kindName(view.okey) })}
    >
      <TileFace tile={view.indicator} okey={view.okey} label={false} />
      <span className={[s.caption, s.indicatorCaption].join(" ")}>{strings.tiles.indicator}</span>
    </div>
  );
}
