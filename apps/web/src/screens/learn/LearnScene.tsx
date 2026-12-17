import type { CardId, Seat } from "@king/engine";
import { useMemo, useState } from "react";
import { ContractIcon } from "../../components/ContractIcon";
import { FanHand } from "../../components/FanHand";
import { PlayingCard } from "../../components/PlayingCard";
import { vibrate } from "../../game/feedback";
import { sortForHand } from "../../game/fan";
import { illegalReason } from "../../game/illegal";
import { suitOrderOf } from "../../game/settings";
import { useGame } from "../../game/useGame";
import { contractName, format, strings } from "../../i18n";
import { HUMAN, sceneIllegalContext, sceneLegal, scenePlays, type Scene } from "../../learn/model";
import { TrickArea } from "../table/TrickArea";
import s from "./Learn.module.css";

const t = strings.learn;
/** Kartın nasıl oynandığı oynama ayarına bağlı. */
const TURN_HINT = { tap: t.yourTurn, oneTap: t.yourTurnOneTap, drag: t.yourTurnDrag } as const;
const OTHERS: readonly Seat[] = [1, 2, 3];

/**
 * Ders ve bulmaca sahnesi: küçük bir masa (yerdeki kartlar, rakip koltukları, kontrat) ve senin elin.
 * Yasal kartları motor belirler; oynanamaz karta dokununca masadaki gibi nedeni yazılır.
 */
export function LearnScene({ scene, played, onPlay }: { scene: Scene; played: CardId | null; onPlay(card: CardId): void }) {
  const settings = useGame((st) => st.settings);
  const [hint, setHint] = useState<string | null>(null);
  const legal = useMemo(() => sceneLegal(scene), [scene]);
  const hand = useMemo(
    () => sortForHand(scene.hand.filter((c) => c !== played), suitOrderOf(settings.suitOrder), settings.rankOrder),
    [scene.hand, played, settings.suitOrder, settings.rankOrder],
  );
  const plays = [...scenePlays(scene), ...(played ? [{ seat: HUMAN, card: played }] : [])];
  const trump = scene.contract === "koz" ? (scene.trump ?? null) : null;

  return (
    <div className={s.scene}>
      <div className={s.felt}>
        <span className={s.contract}>
          <ContractIcon contract={scene.contract} trump={trump} size={26} />
          <span>{contractName(scene.contract, trump)}</span>
          {scene.trickNumber !== undefined && <span className={s.trickNo}>{format(t.trickOf, { n: scene.trickNumber })}</span>}
        </span>
        {OTHERS.map((seat) => (
          <span key={seat} className={[s.seat, s[`seat${seat}`]].join(" ")} aria-hidden="true">
            {t.seats[seat]}
          </span>
        ))}
        <TrickArea plays={plays} names={t.seats} collectTo={null} collectDelay={0} />
      </div>

      {scene.played && scene.played.length > 0 && (
        <div className={s.playedRow}>
          <span className={s.playedLabel}>{t.playedThisHand}</span>
          <span className={s.playedCards}>
            {scene.played.map((c) => (
              <PlayingCard key={c} card={c} small />
            ))}
          </span>
        </div>
      )}

      <p className={s.hint} aria-live="polite">
        {hint ?? (played === null ? TURN_HINT[settings.playStyle] : " ")}
      </p>

      <FanHand
        cards={hand}
        legal={played === null ? legal : []}
        active={played === null}
        playStyle={settings.playStyle}
        onPlay={(card) => {
          setHint(null);
          onPlay(card);
        }}
        onIllegal={(card) => {
          if (played !== null) return;
          if (settings.vibration) vibrate(30);
          setHint(strings.illegal[illegalReason(sceneIllegalContext(scene), card, legal)]);
        }}
      />
    </div>
  );
}
