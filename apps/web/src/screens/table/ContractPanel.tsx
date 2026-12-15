import {
  CONTRACT_KINDS,
  SUITS,
  legalContractsFromView,
  penaltyCounts,
  selectionRights,
  suitOf,
  type ContractKind,
  type PenaltyKind,
  type PlayerView,
  type Suit,
} from "@king/engine";
import type { ContractAdvice } from "@king/ai";
import { useEffect, useRef, useState } from "react";
import { ContractIcon } from "../../components/ContractIcon";
import { RED_SUITS, SuitIcon } from "../../components/SuitIcon";
import { contractName, format, formatScore, strings } from "../../i18n";
import { ContractAdviceBox } from "./CoachViews";
import s from "./Table.module.css";

const t = strings.select;

/** Seçilemeyen kontratın nedeni (SPEC §4: "kullanılmış olanlar kilitli, nedeni yazılı"). */
function lockReason(view: PlayerView, kind: ContractKind): string {
  const rights = selectionRights(view.history, view.seat);
  if (kind === "koz") {
    if (rights.trumpsLeft <= 0) return t.noTrumpLeft;
    return format(t.trumpLocked, { n: view.rules.firstHandsPenaltyOnly });
  }
  if (rights.penaltiesLeft <= 0) return t.noPenaltyLeft;
  return format(t.usedUp, { used: penaltyCounts(view.history)[kind as PenaltyKind], max: view.rules.maxPerPenalty });
}

export function ContractPanel({
  view,
  names,
  advice,
  onSelect,
}: {
  view: PlayerView;
  names: readonly string[];
  /** Koçun kontrat önerisi (eğitici mod, öneri görünürken). */
  advice: ContractAdvice | null;
  onSelect(contract: ContractKind, trump: Suit | null): void;
}) {
  const legal = legalContractsFromView(view);
  const naturel = view.rules.selectionMode === "naturel";
  const [kind, setKind] = useState<ContractKind | null>(naturel ? (legal[0] ?? null) : null);
  // Varsayılan koz rengi: elde en çok kartı olan renk.
  const longest = SUITS.reduce((best, suit) =>
    view.hand.filter((c) => suitOf(c) === suit).length > view.hand.filter((c) => suitOf(c) === best).length ? suit : best,
  );
  const [trump, setTrump] = useState<Suit>(longest);
  const rights = selectionRights(view.history, view.seat);
  const suitRow = useRef<HTMLDivElement>(null);

  // Kısa ekranda koz rengi satırı onay düğmesinin altında kalmasın.
  useEffect(() => {
    if (kind === "koz") suitRow.current?.scrollIntoView?.({ block: "center", behavior: "smooth" });
  }, [kind]);

  return (
    <section className={s.selectPanel} aria-labelledby="select-title">
      <h2 id="select-title" className={s.panelTitle}>
        {t.title}
      </h2>
      <p className={s.panelHint}>
        {naturel ? t.naturelTrump : format(t.rights, { penalties: rights.penaltiesLeft, trumps: rights.trumpsLeft })}
      </p>
      {advice && (
        <ContractAdviceBox
          advice={advice}
          names={names}
          onApply={() => {
            setKind(advice.best.contract);
            if (advice.best.trump !== null) setTrump(advice.best.trump);
          }}
        />
      )}
      {!naturel && (
        <div className={s.contractGrid} role="radiogroup" aria-label={t.title}>
          {CONTRACT_KINDS.map((k) => {
            const ok = legal.includes(k);
            return (
              <button
                key={k}
                type="button"
                role="radio"
                aria-checked={kind === k}
                disabled={!ok}
                className={[s.contractOption, kind === k ? s.on : ""].join(" ")}
                onClick={() => setKind(k)}
              >
                <ContractIcon contract={k} trump={k === "koz" ? trump : null} size={28} />
                <span className={s.optionText}>
                  <span className={s.optionName}>{contractName(k)}</span>
                  <span className={s.optionHint}>{ok ? format(strings.contractUnits[k], { n: formatScore(view.rules.scores[k]) }) : lockReason(view, k)}</span>
                </span>
              </button>
            );
          })}
        </div>
      )}
      {kind === "koz" && (
        <div ref={suitRow} className={s.suitRow} role="radiogroup" aria-label={t.chooseTrump}>
          {SUITS.map((suit) => (
            <button
              key={suit}
              type="button"
              role="radio"
              aria-checked={trump === suit}
              aria-label={strings.suits[suit]}
              className={[s.suitOption, trump === suit ? s.on : "", RED_SUITS.has(suit) ? s.redSuit : ""].join(" ")}
              onClick={() => setTrump(suit)}
            >
              <SuitIcon suit={suit} size={26} />
              <span className={s.suitCount}>{view.hand.filter((c) => suitOf(c) === suit).length}</span>
            </button>
          ))}
        </div>
      )}
      <button
        type="button"
        className={[s.primary, s.stickyConfirm].join(" ")}
        disabled={kind === null}
        onClick={() => kind !== null && onSelect(kind, kind === "koz" ? trump : null)}
      >
        {kind === null ? t.title : format(t.confirm, { contract: contractName(kind, kind === "koz" ? trump : null) })}
      </button>
    </section>
  );
}
