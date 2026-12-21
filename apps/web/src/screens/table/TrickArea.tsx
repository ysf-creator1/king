import type { Seat, TrickPlay } from "@king/engine";
import type { CSSProperties, ReactNode } from "react";
import { PlayingCard } from "../../components/PlayingCard";
import { cardName, format, strings } from "../../i18n";
import s from "./Table.module.css";

/** Kartın yerdeki konumu: atan oyuncuya doğru kaymış ve döndürülmüş (TASARIM §3). */
const PLACE: Record<Seat, { x: number; y: number; r: number }> = {
  0: { x: -6, y: 48, r: -4 },
  1: { x: 54, y: -4, r: 8 },
  2: { x: 8, y: -50, r: 3 },
  3: { x: -54, y: 4, r: -9 },
};

/** Kartın geldiği / gittiği yön (ekran koltukları: 0 alt, 1 sağ, 2 üst, 3 sol). */
export const SEAT_VECTOR: Record<Seat, { x: number; y: number }> = {
  0: { x: 0, y: 260 },
  1: { x: 220, y: 0 },
  2: { x: 0, y: -220 },
  3: { x: -220, y: 0 },
};

/** El toplanma hareketinin temel süresi (ms; CSS'te `collect`, hız katıyla çarpılır). */
export const COLLECT = 300;

export interface TrickAreaProps {
  readonly plays: readonly TrickPlay[];
  readonly names: readonly string[];
  /** Tamamlanmış el toplanıyorsa kazanan; kartlar ona doğru gider. */
  readonly collectTo: Seat | null;
  readonly collectDelay: number;
  readonly children?: ReactNode;
  /**
   * Kartlar uçuş katmanıyla gelip gider (components/flight): kendi giriş ve toplanma hareketi
   * çalışmaz, toplanınca kazananın kutusuna uçar.
   */
  readonly flying?: boolean;
}

export function TrickArea({ plays, names, collectTo, collectDelay, children, flying = false }: TrickAreaProps) {
  return (
    <div
      className={s.trick}
      // Boş liste erişilebilirlik kuralına aykırı (kontrat duyurusu sırasında yerde kart yok): rol yalnız kart varken.
      {...(plays.length > 0 ? { role: "list", "aria-label": strings.table.tableCards } : {})}
      aria-live="polite"
      data-zone="trick"
    >
      {children}
      {plays.map((p) => {
        const place = PLACE[p.seat];
        const from = SEAT_VECTOR[p.seat];
        const to = collectTo === null || flying ? null : SEAT_VECTOR[collectTo];
        const style = {
          "--x": `${place.x}px`,
          "--y": `${place.y}px`,
          "--r": `${place.r}deg`,
          "--from-x": `${from.x}px`,
          "--from-y": `${from.y}px`,
          "--to-x": `${to?.x ?? 0}px`,
          "--to-y": `${to?.y ?? 0}px`,
          animationDelay: to ? `0ms, ${collectDelay}ms` : undefined,
        } as CSSProperties;
        return (
          <span key={p.card} role="listitem" className={[s.played, to ? s.collect : "", flying ? s.flown : ""].join(" ")} style={style}>
            <PlayingCard card={p.card} {...(flying ? { fly: `c:${p.card}` } : {})} />
            {/* Kimin attığı yalnız ekran okuyucuya: kart, atanın tarafında durur. */}
            <span className={s.srOnly}>{format(strings.table.playedBy, { name: names[p.seat]!, card: cardName(p.card) })}</span>
          </span>
        );
      })}
    </div>
  );
}
