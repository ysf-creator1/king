import type { PerSeat, PlayerView } from "@king/engine";
import { useMemo } from "react";
import { HUMAN_SEAT } from "../../game/session";
import { strings } from "../../i18n";
import type { ShareCardInput } from "../../scorekeeper/shareCard";
import { ShareSheet } from "../calc/ShareSheet";

/** Bilgisayara karşı oyunun sonucu için paylaşım görseli (SPEC §4: Hesaplayıcı ile aynı bileşen). */
export function GameShare({
  view,
  names,
  date,
  onClose,
}: {
  view: PlayerView;
  names: readonly string[];
  date: number;
  onClose: () => void;
}) {
  const input = useMemo<ShareCardInput>(() => {
    const c = strings.calc.card;
    const players = names.map((n, seat) => (seat === HUMAN_SEAT ? c.me : n)) as unknown as PerSeat<string>;
    const best = Math.max(...view.totals);
    const soleWinner = view.kingBy === null && view.totals.filter((v) => v === best).length === 1;
    const iWon = soleWinner && view.totals[HUMAN_SEAT] === best;
    return {
      sessionName: c.gameSessionName,
      players,
      lines: view.history.map((h) => ({ contract: h.contract, trump: h.trump, scores: h.scores })),
      rules: view.rules,
      handLimit: view.totalHands,
      finished: view.phase === "gameOver",
      kingSeat: view.kingBy,
      date,
      source: c.sourceGame,
      title: iWon ? c.iWon : undefined,
    };
  }, [view, names, date]);
  return <ShareSheet input={input} onClose={onClose} />;
}
