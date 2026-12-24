import type { ReactNode } from "react";
import { SEATS, expectedTotal, type PlayerView, type Seat } from "@king/engine";
import { PlayingCard } from "../../components/PlayingCard";
import { Sheet } from "../../components/Sheet";
import { contractName, format, formatScore, strings } from "../../i18n";
import { HUMAN_SEAT } from "../../game/session";
import s from "./Table.module.css";

export interface HandSummaryProps {
  readonly view: PlayerView;
  readonly names: readonly string[];
  /** Eğitici mod açıksa "El analizi" düğmesi. */
  readonly onAnalysis?: () => void;
  onNext(): void;
  /** Oyun sonunda "Yeni oyun" (bilgisayara karşı). */
  readonly onNewGame?: () => void;
  onMenu(): void;
  /** Çevrimiçi: "hazır" denildi, diğer oyuncular bekleniyor (düğme yerine bu metin). */
  readonly waiting?: string | null;
  /** Oyun sonunda "Görsel olarak paylaş". */
  readonly onShare?: () => void;
  /** Çevrimiçi oyun sonu: "bir maç daha" paneli; en üstte durur, düğmelerin yerini alır. */
  readonly rematch?: ReactNode;
}

/** El sonu özeti; son elden sonra oyun sonu sıralaması (SPEC §4). */
export function HandSummary({ view, names, onAnalysis, onNext, onNewGame, onMenu, onShare, waiting, rematch }: HandSummaryProps) {
  const last = view.history[view.history.length - 1];
  if (!last) return null;
  const over = view.phase === "gameOver";
  const early = last.tricksPlayed < 13;
  const order: Seat[] = over ? [...SEATS].sort((a, b) => view.totals[b] - view.totals[a]) : [...SEATS];
  const best = Math.max(...view.totals);
  const winners = view.kingBy !== null ? [view.kingBy] : SEATS.filter((seat) => view.totals[seat] === best);
  const sum = view.totals.reduce((a, b) => a + b, 0);

  let headline: string | undefined;
  if (over) {
    if (view.kingBy !== null) headline = format(strings.gameOver.kingBy, { name: names[view.kingBy]! });
    else if (winners.length === 1 && winners[0] === HUMAN_SEAT) headline = strings.gameOver.youWon;
    else if (winners.length === 1) headline = format(strings.gameOver.winner, { name: names[winners[0]!]! });
    else headline = format(strings.gameOver.winners, { names: winners.map((w) => names[w]).join(", ") });
  }

  return (
    <Sheet
      title={over ? strings.gameOver.title : format(strings.summary.title, { hand: last.handIndex + 1 })}
      subtitle={contractName(last.contract, last.trump)}
    >
      {over && <p className={s.headline}>{headline}</p>}
      {over && rematch}
      {early && <p className={s.note}>{strings.summary.early}</p>}
      <table className={s.scoreTable}>
        <thead>
          <tr>
            <th scope="col">
              <span className={s.srOnly}>{strings.summary.player}</span>
            </th>
            <th scope="col">{strings.summary.hand}</th>
            <th scope="col">{strings.summary.total}</th>
          </tr>
        </thead>
        <tbody>
          {order.map((seat, rank) => (
            <tr key={seat} className={over && winners.includes(seat) ? s.winnerRow : undefined}>
              <th scope="row">
                <span className={s.rowName}>
                  {over && <span className={s.rank}>{rank + 1}.</span>}
                  {names[seat]}
                </span>
                {view.penaltyCardsTaken[seat].length > 0 && (
                  <span className={s.penaltyCards} aria-label={strings.summary.penaltyCards}>
                    {view.penaltyCardsTaken[seat].map((c) => (
                      <PlayingCard key={c} card={c} small />
                    ))}
                  </span>
                )}
              </th>
              <td className={last.scores[seat] < 0 ? s.neg : last.scores[seat] > 0 ? s.pos : undefined}>{formatScore(last.scores[seat])}</td>
              <td className={s.totalCell}>{formatScore(view.totals[seat])}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {over && sum === expectedTotal(view.rules, view.history) && (
        <p className={s.note}>{format(strings.gameOver.zeroCheck, { sum: formatScore(sum) })} ✓</p>
      )}
      {onAnalysis && (
        <button type="button" className={s.secondary} onClick={onAnalysis}>
          {strings.analysis.open}
        </button>
      )}
      {over && onShare && (
        <button type="button" className={s.secondary} onClick={onShare}>
          {strings.calc.shareImage}
        </button>
      )}
      {over && rematch ? null : over ? (
        <div className={s.buttonRow}>
          <button type="button" className={s.secondary} onClick={onMenu}>
            {strings.gameOver.mainMenu}
          </button>
          {onNewGame && (
            <button type="button" className={s.primary} onClick={onNewGame}>
              {strings.gameOver.newGame}
            </button>
          )}
        </div>
      ) : waiting ? (
        <p className={s.note} role="status">
          {waiting}
        </p>
      ) : (
        <button type="button" className={s.primary} onClick={onNext} autoFocus>
          {strings.summary.nextHand}
        </button>
      )}
    </Sheet>
  );
}
