import { useMemo, useState } from "react";
import { ContractIcon } from "../../components/ContractIcon";
import { ScreenHeader, formStyles as f } from "../../components/Form";
import { Sheet } from "../../components/Sheet";
import { summarize, type GameResult, type StatsSummary } from "../../game/stats";
import { useGame, useGameStore } from "../../game/useGame";
import { format, formatScore, strings } from "../../i18n";
import s from "./Stats.module.css";

const t = strings.stats;

const dateFormat = new Intl.DateTimeFormat("tr-TR", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

/** Ortalama puan: tam sayıya yuvarlanır ("−45", "+120"). */
const avg = (n: number) => formatScore(Math.round(n));

function Tile({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <li className={s.tile}>
      <span className={s.tileValue}>{value}</span>
      <span className={s.tileLabel}>{label}</span>
      {hint && <span className={s.tileHint}>{hint}</span>}
    </li>
  );
}

function Places({ summary }: { summary: StatsSummary }) {
  const max = Math.max(...summary.places, 1);
  return (
    <ul className={s.bars}>
      {summary.places.map((count, i) => (
        <li key={i} className={s.barRow} aria-label={format(t.placeCount, { n: i + 1, count })}>
          <span className={s.barLabel} aria-hidden="true">
            {format(t.place, { n: i + 1 })}
          </span>
          <span className={s.barTrack} aria-hidden="true">
            <span className={i === 0 ? s.barFillFirst : s.barFill} style={{ width: `${(count / max) * 100}%` }} />
          </span>
          <span className={s.barCount} aria-hidden="true">
            {count}
          </span>
        </li>
      ))}
    </ul>
  );
}

function RecentRow({ game }: { game: GameResult }) {
  const levels = [...new Set(game.levels)].map((l) => strings.difficulty[l]).join(" · ");
  return (
    <li className={f.row}>
      <span className={game.won ? s.placeBadgeWin : s.placeBadge}>{format(t.place, { n: game.place })}</span>
      <span className={f.rowText}>
        <span className={f.rowName}>{formatScore(game.score)}</span>
        <span className={f.rowHint}>
          {dateFormat.format(game.endedAt)} · {levels}
        </span>
      </span>
      {game.kingBy === "me" && <span className={s.tag}>{t.king}</span>}
      {game.coached && <span className={s.tag}>{t.coached}</span>}
    </li>
  );
}

/** İstatistik: bilgisayara karşı biten oyunlar (SPEC §4 "Oyun sonu: istatistik"). */
export function Stats() {
  const store = useGameStore();
  const stats = useGame((st) => st.stats);
  const summary = useMemo(() => summarize(stats), [stats]);
  const [confirming, setConfirming] = useState(false);
  const { closeScreen, goTo, resetStats } = store.getState();

  if (summary === null) {
    return (
      <main className={f.screen}>
        <ScreenHeader title={t.title} subtitle={t.subtitle} onBack={closeScreen} />
        <p className={f.hint}>{t.empty}</p>
        <div className={f.footer}>
          <button type="button" className={f.primary} onClick={() => goTo("newGame")}>
            {t.play}
          </button>
        </div>
      </main>
    );
  }

  return (
    <main className={f.screen}>
      <ScreenHeader title={t.title} subtitle={t.subtitle} onBack={closeScreen} />

      <ul className={s.tiles}>
        <Tile label={t.games} value={String(summary.played)} />
        <Tile label={t.wins} value={String(summary.won)} hint={format(t.winRate, { n: Math.round(summary.winRate * 100) })} />
        <Tile label={t.averagePlace} value={summary.averagePlace.toLocaleString("tr-TR", { maximumFractionDigits: 1 })} />
        <Tile label={t.averageScore} value={avg(summary.averageScore)} />
        <Tile label={t.bestScore} value={formatScore(summary.bestScore)} hint={format(t.worstScore, { score: formatScore(summary.worstScore) })} />
        <Tile
          label={t.streak}
          value={String(summary.bestStreak)}
          hint={summary.kingsMade > 0 ? format(t.kings, { n: summary.kingsMade }) : format(t.currentStreak, { n: summary.currentStreak })}
        />
      </ul>

      <h2 className={f.section}>{t.placesTitle}</h2>
      <Places summary={summary} />

      <h2 className={f.section}>{t.byLevel}</h2>
      <p className={f.hint}>{t.byLevelHint}</p>
      <ul className={f.list}>
        {summary.byLevel.map((l) => (
          <li key={l.level} className={f.row}>
            <span className={f.rowText}>
              <span className={f.rowName}>{strings.difficulty[l.level]}</span>
            </span>
            <span className={f.value}>{format(t.levelRow, { won: l.won, played: l.played })}</span>
          </li>
        ))}
      </ul>

      <h2 className={f.section}>{t.byContract}</h2>
      <p className={f.hint}>{t.byContractHint}</p>
      <ul className={f.list}>
        {summary.byContract.map((c) => (
          <li key={c.contract} className={f.row}>
            <span className={s.contractIcon}>
              <ContractIcon contract={c.contract} trump={null} size={32} />
            </span>
            <span className={f.rowText}>
              <span className={f.rowName}>{strings.contracts[c.contract]}</span>
              <span className={f.rowHint}>{format(t.contractRow, { played: c.played, average: avg(c.average) })}</span>
              {c.chosenAverage !== null && <span className={f.rowHint}>{format(t.chosenRow, { n: c.chosen, average: avg(c.chosenAverage) })}</span>}
            </span>
          </li>
        ))}
      </ul>

      <h2 className={f.section}>{t.recent}</h2>
      <ul className={f.list}>
        {summary.recent.map((g) => (
          <RecentRow key={g.id} game={g} />
        ))}
      </ul>

      <div className={f.footer}>
        <button type="button" className={f.secondary} onClick={() => setConfirming(true)}>
          {t.reset}
        </button>
      </div>

      {confirming && (
        <Sheet fixed title={t.resetTitle} subtitle={format(t.resetHint, { n: summary.played })} onClose={() => setConfirming(false)}>
          <div className={s.confirm}>
            <button type="button" className={f.secondary} onClick={() => setConfirming(false)}>
              {t.cancel}
            </button>
            <button
              type="button"
              className={s.danger}
              onClick={() => {
                resetStats();
                setConfirming(false);
              }}
            >
              {t.resetConfirm}
            </button>
          </div>
        </Sheet>
      )}
    </main>
  );
}
