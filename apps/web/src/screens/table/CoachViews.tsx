/**
 * Eğitici mod masa parçaları (tasarım 04–06): öneri balonu, Neden? paneli, kart takibi, el analizi,
 * hamle değerlendirmesi ve plakadaki renk bitti göstergesi. Metinler `coach/reasonText.ts` ile.
 */
import type { CardAdvice, ContractAdvice, Rating, Reason } from "@king/ai";
import type { ReactNode } from "react";
import { ALL_CARD_IDS, SEATS, SUITS, rankOf, suitOf, type CardId, type PlayerView, type Seat, type Suit } from "@king/engine";
import { Sheet } from "../../components/Sheet";
import { InlineCard, RichText } from "../../components/RichText";
import { RED_SUITS, SuitIcon } from "../../components/SuitIcon";
import { accusativeSuffix, longReason, longReasons, shortSummary } from "../../coach/reasonText";
import type { CoachMove } from "../../game/coach";
import { playedCards } from "../../game/tracking";
import type { TrackerMode } from "../../game/training";
import { contractName, format, rankLabel, strings } from "../../i18n";
import s from "./Coach.module.css";

const c = strings.coach;
const RATING_CLASS: Record<Rating, string> = { best: s.best!, good: s.good!, weak: s.weak!, risky: s.risky! };

export function RatingChip({ rating }: { rating: Rating }) {
  return <span className={[s.chip, RATING_CLASS[rating]].join(" ")}>{strings.ratings[rating]}</span>;
}

/** Öneri balonu: "Öneri: ♠10 · Bu eli almaz" + Neden? (tasarım 04). Öneri hazır değilse "düşünüyor". */
export function CoachBalloon({ advice, names, onWhy }: { advice: CardAdvice | null; names: readonly string[]; onWhy(): void }) {
  if (advice === null) {
    return (
      <div className={s.balloon} role="status">
        <span className={s.balloonText}>
          <span className={s.balloonTitle}>{strings.table.coachThinking}</span>
        </span>
      </div>
    );
  }
  const best = advice.options[0]!;
  return (
    <div className={s.balloon} role="status" data-testid="coach-balloon">
      <span className={s.balloonText}>
        <span className={s.balloonTitle}>
          {c.suggestion} <InlineCard card={advice.best} />
        </span>
        <span className={s.balloonSub}>
          <RichText segments={shortSummary(best.reasons, names, 1)} />
        </span>
      </span>
      <button type="button" className={s.darkButton} onClick={onWhy}>
        {c.why}
      </button>
    </div>
  );
}

function Thumb({ card }: { card: CardId }) {
  const suit = suitOf(card);
  return (
    <span className={[s.thumb, RED_SUITS.has(suit) ? s.red : ""].join(" ")} aria-hidden="true">
      {rankLabel(card)}
      <SuitIcon suit={suit} size={14} />
    </span>
  );
}

/** Neden? paneli (tasarım 05): gerekçeler, seçeneklerin dereceleri, oyna / kendim seçeyim. */
export function WhySheet({
  advice,
  view,
  names,
  levelLabel,
  onPlay,
  onSelf,
  onClose,
}: {
  advice: CardAdvice;
  view: PlayerView;
  names: readonly string[];
  levelLabel: string;
  onPlay(card: CardId): void;
  onSelf(): void;
  onClose(): void;
}) {
  const best = advice.options[0]!;
  // Yerdeki (açılışta önerilen kartın) rengindeki yokluklar gerekçeyi destekler; en çok iki çıkarım.
  const led = view.currentTrick.plays[0];
  const suit = suitOf(led === undefined ? advice.best : led.card);
  const facts = advice.facts.filter((f) => f.code === "PLAYER_VOID" && f.suit === suit).slice(0, 2);
  const bullets = longReasons([...best.reasons, ...facts], names);
  return (
    <Sheet
      tone="cream"
      leading={<Thumb card={advice.best} />}
      title={
        <>
          {c.whyTitle.split("{card}")[0]}
          <InlineCard card={advice.best} />
          {c.whyTitle.split("{card}")[1]}
        </>
      }
      subtitle={format(c.subtitle, { level: levelLabel })}
      onClose={onClose}
    >
      <ul className={s.bullets}>
        {bullets.map((b, i) => (
          <li key={i}>
            <RichText segments={b} />
          </li>
        ))}
      </ul>
      <h3 className={s.sectionTitle}>{c.options}</h3>
      <ul className={s.options}>
        {advice.options.map((o) => (
          <li key={o.card} className={s.option}>
            <span className={s.optionCard}>
              <InlineCard card={o.card} />
            </span>
            <span>
              <RichText segments={shortSummary(o.reasons, names)} />
              {o.equivalents.length > 0 && (
                <span className={s.same}>
                  {c.sameResult}
                  {o.equivalents.map((e) => (
                    <span key={e}>
                      {" "}
                      <InlineCard card={e} />
                    </span>
                  ))}
                </span>
              )}
            </span>
            <RatingChip rating={o.rating} />
          </li>
        ))}
      </ul>
      <div className={s.buttons}>
        <button type="button" className={s.lightButton} onClick={onSelf}>
          {c.selfChoose}
        </button>
        <button type="button" className={s.darkButton} onClick={() => onPlay(advice.best)}>
          {c.play.split("{card}")[0]}
          <InlineCard card={advice.best} />
          {format(c.play.split("{card}")[1]!, { suffix: accusativeSuffix(advice.best) })}
        </button>
      </div>
    </Sheet>
  );
}

/** Kontrat önerisi (seçim panelinin üstünde). */
export function ContractAdviceBox({ advice, names, onApply }: { advice: ContractAdvice; names: readonly string[]; onApply(): void }) {
  return (
    <div className={s.contractAdvice} role="status">
      <span className={s.contractAdviceHead}>
        <span>{format(c.contractSuggestion, { contract: contractName(advice.best.contract, advice.best.trump) })}</span>
        <button type="button" className={s.smallButton} onClick={onApply}>
          {c.applyContract}
        </button>
      </span>
      {advice.reasons.map((r, i) => (
        <span key={i}>
          <RichText segments={longReason(r, names)} />
        </span>
      ))}
    </div>
  );
}

/** Plakadaki renk bitti göstergesi: çizili renk simgeleri. */
export function VoidBadge({ suits, name }: { suits: readonly Suit[]; name: string }) {
  if (suits.length === 0) return null;
  const label = format(strings.table.voidsOf, { name, suits: suits.map((x) => strings.suits[x]).join(", ") });
  return (
    <span className={s.voids} role="img" aria-label={label} data-testid="void-badge">
      {suits.map((suit) => (
        <span key={suit} className={[s.voidSuit, RED_SUITS.has(suit) ? s.red : ""].join(" ")}>
          <SuitIcon suit={suit} size={11} />
        </span>
      ))}
    </span>
  );
}

/** Hamle değerlendirmesi (destek 6): "İyi hamle", "Riskli hamle · ♠10 daha iyiydi". */
export function MoveFeedbackToast({ move }: { move: CoachMove }) {
  if (move.rating === null) return null;
  const f = c.feedback;
  const cls = move.rating === "weak" ? s.fbWeak : move.rating === "risky" ? s.fbRisky : "";
  let body: ReactNode = f[move.rating];
  if ((move.rating === "weak" || move.rating === "risky") && move.best !== null) {
    const [before, after] = f[move.rating].split("{best}");
    body = (
      <>
        {before}
        <InlineCard card={move.best} />
        {after}
      </>
    );
  }
  return (
    <p className={[s.feedback, cls].join(" ")} role="status" data-testid="move-feedback">
      {body}
    </p>
  );
}

const RANKS_DESC = [14, 13, 12, 11, 10, 9, 8, 7, 6, 5, 4, 3, 2];

/** Kart takibi (tasarım 06): 4×13 kart, çıkan soluk / canlı, senin elin altın çizgi, çıkarımlar. */
export function TrackerSheet({
  view,
  names,
  facts,
  remaining,
  mode,
  onMode,
  onClose,
}: {
  view: PlayerView;
  names: readonly string[];
  facts: readonly Reason[];
  remaining: string | null;
  mode: TrackerMode;
  onMode(mode: TrackerMode): void;
  onClose(): void;
}) {
  const t = strings.tracker;
  const played = playedCards(view);
  const mine = new Set(view.hand);
  const byId = new Map(ALL_CARD_IDS.map((id) => [`${suitOf(id)}${rankOf(id)}`, id]));
  const subtitle = [format(t.played, { n: played.size }), remaining].filter(Boolean).join(" · ");
  const opponents = SEATS.filter((x) => x !== view.seat);
  const withFacts = opponents.filter((seat) => facts.some((f) => f.code === "PLAYER_VOID" && f.seat === seat));
  const without = opponents.filter((seat) => !withFacts.includes(seat));
  return (
    <Sheet title={t.title} subtitle={subtitle} onClose={onClose}>
      <div className={s.modes} role="radiogroup" aria-label={t.title}>
        {(["dimPlayed", "livePlayed"] as const).map((m) => (
          <button key={m} type="button" role="radio" aria-checked={mode === m} className={mode === m ? s.modeOn : s.mode} onClick={() => onMode(m)}>
            {t[m]}
          </button>
        ))}
      </div>
      <div className={s.grid} role="table" aria-label={t.title}>
        {SUITS.map((suit) => (
          <div key={suit} role="row" style={{ display: "contents" }}>
            <span role="rowheader" className={[s.rowSuit, RED_SUITS.has(suit) ? s.red : ""].join(" ")} aria-label={strings.suits[suit]}>
              <SuitIcon suit={suit} size={14} />
            </span>
            {RANKS_DESC.map((rank) => {
              const id = byId.get(`${suit}${rank}`)!;
              const out = played.has(id);
              const isMine = mine.has(id);
              const cls = [
                s.cell,
                RED_SUITS.has(suit) ? s.redCard : "",
                mode === "dimPlayed" && out ? s.out : "",
                mode === "livePlayed" && !out ? s.faded : "",
                isMine ? s.mine : "",
              ].join(" ");
              const state = out ? t.cardPlayed : isMine ? t.cardMine : "";
              return (
                <span key={id} role="cell" className={cls} data-card={id} data-out={out || undefined} aria-label={[strings.suits[suit], rankLabel(id), state].filter(Boolean).join(" ")}>
                  {rankLabel(id)}
                </span>
              );
            })}
          </div>
        ))}
      </div>
      <p className={s.legend}>
        <span>{t.legendMine}</span>
        <span>{mode === "dimPlayed" ? t.legendDim : t.legendLive}</span>
      </p>
      <hr className={s.divider} />
      <h3 className={s.sectionTitle}>{t.inferences}</h3>
      <ul className={s.inferences}>
        {withFacts.map((seat: Seat) =>
          facts
            .filter((f) => f.code === "PLAYER_VOID" && f.seat === seat)
            .map((f, i) => (
              <li key={`${seat}-${i}`}>
                <RichText segments={longReason(f, names)} />
              </li>
            )),
        )}
        {without.length > 0 && <li>{format(t.noneKnown, { names: without.map((x) => names[x]).join(", ") })}</li>}
      </ul>
    </Sheet>
  );
}

/** El analizi: insanın hamleleri koçun değerlendirmesiyle; Zayıf ve Riskli olanlar listelenir. */
export function AnalysisSheet({
  moves,
  handIndex,
  contract,
  names,
  onClose,
}: {
  moves: readonly CoachMove[];
  handIndex: number;
  contract: string;
  names: readonly string[];
  onClose(): void;
}) {
  const t = strings.analysis;
  const rated = moves.filter((m) => m.rating !== null);
  const pending = moves.length - rated.length;
  const count = (r: readonly Rating[]) => rated.filter((m) => r.includes(m.rating!)).length;
  const mistakes = rated.filter((m) => m.rating === "weak" || m.rating === "risky");
  return (
    <Sheet title={t.title} subtitle={format(t.subtitle, { hand: handIndex + 1, contract })} onClose={onClose}>
      {moves.length === 0 ? (
        <p className={s.muted}>{t.empty}</p>
      ) : (
        <p className={s.summaryLine}>
          {format(t.summary, { n: moves.length, good: count(["best", "good"]), weak: count(["weak"]), risky: count(["risky"]) })}
        </p>
      )}
      {pending > 0 && <p className={s.muted}>{format(t.pending, { n: pending })}</p>}
      {rated.length > 0 && mistakes.length === 0 && <p className={s.muted}>{t.clean}</p>}
      <ul className={s.analysisList}>
        {mistakes.map((m) => (
          <li key={m.key} className={s.analysisItem} data-testid="analysis-item">
            <span className={s.analysisHead}>
              <span>
                {format(t.trick, { n: m.trickIndex + 1 })} · {t.played.split("{card}")[0]}
                <InlineCard card={m.card} />
              </span>
              <RatingChip rating={m.rating!} />
            </span>
            <span>
              <RichText segments={shortSummary(m.cardReasons, names)} />
            </span>
            {m.best !== null && (
              <span>
                {t.better.split("{card}")[0]}
                <InlineCard card={m.best} /> — <RichText segments={shortSummary(m.bestReasons, names)} />
              </span>
            )}
          </li>
        ))}
      </ul>
    </Sheet>
  );
}
