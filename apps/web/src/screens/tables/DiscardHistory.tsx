import type { ReactNode } from "react";
import { Sheet } from "../../components/Sheet";
import { format, strings } from "../../i18n";
import { TileFace } from "./Tile";
import ti from "./Tiles.module.css";
import { tileName } from "./tiles";

const t = strings.tiles;

/**
 * Atılan taşların hepsi (gerçek masada köşedeki yığına bakılır): köşeye dokununca açılır.
 * Istakanın üstünde açılır (el görünür kalsın).
 * Herkesin köşesi, benden başlayarak oyun sırasıyla; her sırada ilk atılan solda, son atılan sağda.
 */
export function DiscardHistory({ discards, okey, names, me, onClose }: { discards: readonly (readonly number[])[]; okey: number; names: readonly string[]; me: number; onClose(): void }) {
  const order = discards.map((_, i) => (me + i) % discards.length);
  return (
    <Sheet fixed above="[data-zone=rack]" title={t.historyTitle} subtitle={t.historyHint} onClose={onClose}>
      <div className={ti.history}>
        {order.map((seat) => (
          <section key={seat} className={ti.historyRow} aria-label={format(t.historyOf, { name: names[seat]!, n: discards[seat]!.length })}>
            <h3 className={ti.historyName}>{format(t.historyOf, { name: names[seat]!, n: discards[seat]!.length })}</h3>
            {discards[seat]!.length === 0 ? (
              <p className={ti.historyEmpty}>{t.historyNone}</p>
            ) : (
              <div className={ti.historyTiles}>
                {discards[seat]!.map((tile, i) => (
                  <TileFace key={`${tile}-${i}`} tile={tile} okey={okey} />
                ))}
              </div>
            )}
          </section>
        ))}
      </div>
    </Sheet>
  );
}

/**
 * Köşedeki yığına dokunma alanı: taşların üstüne biner, yazısı yoktur (görünen taş adı ile çakışmasın),
 * en az 44 piksel. Dokununca atılan taşların hepsi açılır.
 */
export function PeekButton({ tiles, okey, name, onPeek, children }: { tiles: readonly number[]; okey: number; name: string; onPeek(): void; children: ReactNode }) {
  const top = tiles.at(-1);
  const label = format(t.discardPeek, { name, n: tiles.length });
  return (
    <span className={ti.peek}>
      {children}
      <button type="button" className={ti.peekButton} aria-label={top === undefined ? label : `${tileName(top, okey)}. ${label}`} onClick={onPeek} />
    </span>
  );
}
