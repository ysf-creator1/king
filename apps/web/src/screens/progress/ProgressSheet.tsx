import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { MedalIcon } from "../../components/icons";
import { Sheet } from "../../components/Sheet";
import { GAMES, type GameId } from "../../games/catalog";
import { format, strings } from "../../i18n";
import {
  BADGE_ICONS,
  BADGE_IDS,
  rankOf,
  type RankInfo,
} from "../../progress/progress";
import { useProgress, useProgressStore } from "../../progress/useProgress";
import { RatingLink, RatingsSheet } from "../rating/Rating";
import s from "./Progress.module.css";

const t = strings.progress;

/** Sonraki kademe için ne gerekiyor ("Masa Kurdu için Zor'a karşı 4/15 galibiyet"). */
export function nextText(game: GameId, info: RankInfo): string {
  if (info.next === null) return t.top;
  const chance = GAMES.find((g) => g.id === game)?.chance === true;
  const vars = {
    have: info.next.have,
    need: info.next.need,
    rank: t.ranks[info.next.rank],
  };
  if (chance) return format(t.nextChance, vars);
  return format(
    info.next.rank === "gedikli"
      ? t.nextGedikli
      : info.next.rank === "masaKurdu"
        ? t.nextMasaKurdu
        : t.nextBasKose,
    vars,
  );
}

const dateText = (at: number) =>
  new Date(at).toLocaleDateString("tr-TR", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });

/** Kademeler (her oyunda ayrı) ve rozetler. `focus` verilirse o oyunun kademesi üstte. */
export function ProgressSheet({ onClose, focus }: { onClose(): void; focus?: GameId }) {
  const progress = useProgress((st) => st.progress);
  const [ratings, setRatings] = useState(false);
  const games = GAMES.filter((g) => g.ready).sort((a, b) => (a.id === focus ? -1 : b.id === focus ? 1 : 0));
  const earned = BADGE_IDS.filter((id) => progress.badges[id] !== undefined).length;
  const ranks = (
    <>
      <h3 className={s.heading}>{t.ranksTitle}</h3>
      <p className={s.hint}>{t.ranksHint}</p>
      <ul className={s.ranks}>
        {games.map((g) => {
          const info = rankOf(g.id, progress.games[g.id]);
          return (
            <li key={g.id} className={s.rankRow} data-rank={info.rank}>
              <span className={s.rankGame}>{strings.games[g.id].name}</span>
              <span className={s.rankChip}>{t.ranks[info.rank]}</span>
              <span className={s.rankNext}>{nextText(g.id, info)}</span>
            </li>
          );
        })}
      </ul>
    </>
  );
  const badges = (
    <>
      <h3 className={s.heading}>
        {t.badgesTitle} <span className={s.count}>{format(t.badgesCount, { n: earned, total: BADGE_IDS.length })}</span>
      </h3>
      <ul className={s.badges}>
        {BADGE_IDS.map((id) => {
          const at = progress.badges[id];
          return (
            <li key={id} className={s.badge} data-earned={at !== undefined || undefined} data-testid={`badge-${id}`}>
              <span className={s.badgeIcon} aria-hidden="true">
                {BADGE_ICONS[id]}
              </span>
              <span className={s.badgeText}>
                <span className={s.badgeName}>{t.badges[id].name}</span>
                <span className={s.badgeHint}>{t.badges[id].hint}</span>
                <span className={s.badgeWhen}>{at !== undefined ? format(t.earnedOn, { date: dateText(at) }) : t.locked}</span>
              </span>
            </li>
          );
        })}
      </ul>
    </>
  );
  if (ratings) return <RatingsSheet key="ratings" onClose={() => setRatings(false)} />;
  // Oyun sayfasından açılınca o oyunun kademesi, ana ekrandan açılınca rozetler üstte.
  return (
    <Sheet fixed title={t.title} subtitle={t.subtitle} onClose={onClose}>
      <RatingLink onOpen={() => setRatings(true)} />
      {focus ? ranks : badges}
      {focus ? badges : ranks}
    </Sheet>
  );
}

/** Oyun sayfasında kademe satırı: dokununca kademeler ve rozetler. */
export function RankRow({ game }: { game: GameId }) {
  const tally = useProgress((st) => st.progress.games[game]);
  const [open, setOpen] = useState(false);
  const info = rankOf(game, tally);
  const ratio = info.next ? Math.min(1, info.next.have / info.next.need) : 1;
  return (
    <>
      <button
        type="button"
        className={s.rankButton}
        onClick={() => setOpen(true)}
        data-testid="rank-row"
        data-rank={info.rank}
      >
        <MedalIcon size={24} />
        <span className={s.rankButtonText}>
          <span className={s.rankButtonTitle}>
            {format(t.rankRow, { rank: t.ranks[info.rank] })}
          </span>
          <span className={s.rankButtonNext}>{nextText(game, info)}</span>
          <span className={s.bar} aria-hidden="true">
            <span
              className={s.barFill}
              style={{ width: `${Math.round(ratio * 100)}%` }}
            />
          </span>
        </span>
      </button>
      {open && <ProgressSheet focus={game} onClose={() => setOpen(false)} />}
    </>
  );
}

const TOAST_MS = 4500;

/** Yeni rozet ya da kademe: ekranın üstünde kısa bildirim (dokunmayı engellemez). */
export function ProgressToast() {
  const store = useProgressStore();
  const notice = useProgress((st) => st.notice);
  useEffect(() => {
    if (notice === null) return;
    const id = setTimeout(() => store.getState().dismiss(), TOAST_MS);
    return () => clearTimeout(id);
  }, [notice, store]);
  if (notice === null || typeof document === "undefined") return null;
  const lines: { icon: string; text: string }[] = [];
  if (notice.rank)
    lines.push({
      icon: "🎖️",
      text: format(t.toastRank, {
        game: strings.games[notice.rank.game].name,
        rank: t.ranks[notice.rank.rank],
      }),
    });
  const [first, ...rest] = notice.badges;
  if (first)
    lines.push({
      icon: BADGE_ICONS[first],
      text:
        format(t.toastBadge, { name: t.badges[first].name }) +
        (rest.length > 0 ? ` ${format(t.toastMore, { n: rest.length })}` : ""),
    });
  return createPortal(
    <div className={s.toastLayer}>
      <div
        key={notice.id}
        className={s.toast}
        role="status"
        data-testid="progress-toast"
      >
        {lines.map((line) => (
          <span key={line.text} className={s.toastLine}>
            <span aria-hidden="true">{line.icon}</span> {line.text}
          </span>
        ))}
      </div>
    </div>,
    document.body,
  );
}
