import type { CardId } from "@king/engine";
import { useEffect, useLayoutEffect, useRef, useState, type PointerEvent } from "react";
import { cardName, strings } from "../i18n";
import { useCardBoost, useCardScale } from "../game/cardScale";
import { FAN_REF_WIDTH, RAISE, fanLayout, fanRowLayout } from "../game/fan";
import { useLandscape } from "../game/useLandscape";
import type { PlayStyle } from "../game/settings";
import { PlayingCard } from "./PlayingCard";
import s from "./FanHand.module.css";

export interface FanHandProps {
  /** Gösterim sırasıyla kartlar. */
  readonly cards: readonly CardId[];
  /** Şu an oynanabilen kartlar; sıra sende değilse boş. */
  readonly legal: readonly CardId[];
  /** Sıra sende mi (oynanamaz kartlar yalnız o zaman soluklaşır). */
  readonly active: boolean;
  /** Oynama biçimi (Ayarlar): dokun-seç, tek dokunuş ya da yalnız sürükle. */
  readonly playStyle: PlayStyle;
  /** Oynanamaz kartlar soluklaşsın mı (eğitici destek 2). Kapalıyken yine oynanamaz, yalnız görünüm değişir. */
  readonly dimIllegal?: boolean;
  /** Koçun önerdiği kart: yükselir ve altın parlar (tasarım 04). */
  readonly suggested?: CardId | null;
  /** Çoklu seçim (3-5-8'de gömülecek kartlar): verilince her dokunuş `onPlay` çağırır, bunlar kalkık durur. */
  readonly marked?: readonly CardId[];
  onPlay(card: CardId): void;
  onIllegal(card: CardId): void;
  /** Seçili kart değişince (oynanabilir seçili kart ya da null). Durum yazısı ipucu göstersin diye. */
  onChoose?(card: CardId | null): void;
}

/** Yukarı sürükleme bu kadar pikseli geçerse kart oynanır. */
const DRAG_PLAY = 60;
/** Bu kadar hareket dokunuş değil sürükleme sayılır. */
const DRAG_START = 8;

interface Drag {
  readonly card: CardId;
  readonly pointer: number;
  readonly x0: number;
  readonly y0: number;
  readonly dx: number;
  readonly dy: number;
  readonly moved: boolean;
}

function useWidth() {
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(FAN_REF_WIDTH);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(([entry]) => {
      if (entry) setWidth(entry.contentRect.width);
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, width] as const;
}

/**
 * İki sıralı yelpaze el (TASARIM §3): dokun-seç ve tekrar dokun, ya da yukarı sürükle.
 * "Yalnız sürükle" biçiminde dokunuş kartı yalnız seçer; klavye ve ekran okuyucu yine dokun-seç ile oynar.
 */
export function FanHand({ cards, legal, active, playStyle, dimIllegal = true, suggested = null, marked, onPlay, onIllegal, onChoose }: FanHandProps) {
  const [ref, width] = useWidth();
  const [selected, setSelected] = useState<CardId | null>(null);
  const [drag, setDrag] = useState<Drag | null>(null);
  const suppressClick = useRef(false);

  // Yatayda el tek sıra, ölçeklenmeden bütün genişliğe yayılır; dikeyde 390 px'lik yerleşim ölçeklenir.
  // Büyük ekranda (k > 1) yerleşim telefon ölçüsünde kurulur ve bütünüyle büyütülür.
  const landscape = useLandscape();
  // Büyük kart ayarında (b > 1) kartlar büyür, yerleşim aynı genişliğe sığsın diye daha çok üst üste biner.
  const k = useCardScale();
  const b = useCardBoost();
  const scale = (landscape ? k : Math.min(k, width / FAN_REF_WIDTH)) * b;
  const refWidth = landscape ? width / (k * b) : FAN_REF_WIDTH / b;
  const layout = landscape ? fanRowLayout(cards.length, refWidth) : fanLayout(cards.length, refWidth);
  const legalSet = new Set(legal);
  const chosen = selected !== null && legalSet.has(selected) ? selected : null;
  useEffect(() => onChoose?.(chosen), [chosen, onChoose]);

  const tap = (card: CardId, keyboard: boolean) => {
    if (!active || !legalSet.has(card)) {
      setSelected(null);
      onIllegal(card);
      return;
    }
    const playsOnTap = marked !== undefined || playStyle === "oneTap" || (chosen === card && (playStyle === "tap" || keyboard));
    if (playsOnTap) {
      setSelected(null);
      onPlay(card);
    } else {
      setSelected(card);
    }
  };

  const down = (card: CardId) => (e: PointerEvent<HTMLButtonElement>) => {
    if (e.button !== 0) return;
    setDrag({ card, pointer: e.pointerId, x0: e.clientX, y0: e.clientY, dx: 0, dy: 0, moved: false });
  };

  const move = (e: PointerEvent<HTMLButtonElement>) => {
    if (drag === null || drag.pointer !== e.pointerId) return;
    const dx = e.clientX - drag.x0;
    const dy = e.clientY - drag.y0;
    const moved = drag.moved || Math.hypot(dx, dy) > DRAG_START;
    if (moved && !drag.moved) e.currentTarget.setPointerCapture?.(e.pointerId);
    setDrag({ ...drag, dx, dy, moved });
  };

  const up = (e: PointerEvent<HTMLButtonElement>) => {
    if (drag === null || drag.pointer !== e.pointerId) return;
    if (drag.moved) {
      suppressClick.current = true;
      if (drag.dy / scale < -DRAG_PLAY) {
        if (active && legalSet.has(drag.card)) {
          setSelected(null);
          onPlay(drag.card);
        } else {
          onIllegal(drag.card);
        }
      }
    }
    setDrag(null);
  };

  return (
    <div ref={ref} className={s.wrap} style={{ height: layout.height * scale }} role="group" aria-label={strings.table.yourHand} data-fan data-zone="hand" data-anchor="hand">
      <div className={s.inner} style={{ width: refWidth, height: layout.height, transform: `translateX(-50%) scale(${scale})` }}>
        {cards.map((card, i) => {
          const slot = layout.slots[i]!;
          const playable = active && legalSet.has(card);
          const dim = active && !playable && dimIllegal;
          const isDragged = drag?.card === card && drag.moved;
          const isMarked = marked?.includes(card) ?? false;
          const raised = isMarked || chosen === card || (chosen === null && active && suggested === card);
          const dx = isDragged ? drag.dx / scale : 0;
          const dy = isDragged ? drag.dy / scale : raised ? -RAISE : 0;
          const label = [
            cardName(card),
            active && !playable ? strings.table.unplayable : null,
            isMarked ? strings.table.markedCard : chosen === card ? strings.table.selectedCard : null,
            suggested === card && active ? strings.table.suggestedCard : null,
          ]
            .filter(Boolean)
            .join(", ");
          return (
            <button
              key={card}
              type="button"
              className={[s.slot, dim ? s.dim : "", raised ? s.raised : "", isDragged ? s.dragging : ""].join(" ")}
              style={{
                left: slot.x,
                top: slot.y,
                transform: `translate(${dx}px, ${dy}px) rotate(${isDragged ? 0 : slot.rotate}deg)`,
              }}
              aria-label={label}
              aria-disabled={!playable || undefined}
              data-card={card}
              data-playable={playable ? "true" : "false"}
              data-suggested={suggested === card && active ? "true" : undefined}
              data-dim={dim ? "true" : undefined}
              onPointerDown={down(card)}
              onPointerMove={move}
              onPointerUp={up}
              onPointerCancel={() => setDrag(null)}
              onClick={(e) => {
                if (suppressClick.current) {
                  suppressClick.current = false;
                  return;
                }
                // detail 0: klavye ya da yardımcı teknoloji ile "tıklama".
                tap(card, e.detail === 0);
              }}
            >
              <PlayingCard card={card} fly={`c:${card}`} />
            </button>
          );
        })}
      </div>
    </div>
  );
}
