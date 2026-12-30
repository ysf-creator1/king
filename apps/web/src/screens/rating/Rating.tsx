import { GAME_KINDS, GAME_STEPS, NEW_MATCHES, TITLE_IDS, TOTAL_STEPS, normalizeCarryCode, type GameKind, type RatingChange, type SeatRating, type TitleIndex } from "@king/protocol";
import { useEffect, useState, type KeyboardEvent } from "react";
import { formStyles as f } from "../../components/Form";
import { Sheet } from "../../components/Sheet";
import { TitleBadge, titleName } from "../../components/TitleBadge";
import { format, strings } from "../../i18n";
import { useRatings } from "../../online/ratingStore";
import { useLobby, useLobbyStore } from "../../online/useLobby";
import o from "../online/Online.module.css";
import s from "./Rating.module.css";

const t = strings.rating;

/** "+14", "−8", "0" (eksi işareti gerçek eksi). */
export const signed = (n: number): string => (n > 0 ? `+${n}` : n < 0 ? `−${-n}` : "0");

export function Delta({ n }: { n: number }) {
  return (
    <span className={s.delta} data-sign={n > 0 ? "up" : n < 0 ? "down" : undefined}>
      {signed(n)}
    </span>
  );
}

const nextText = (points: number, title: TitleIndex, steps: readonly number[]): string =>
  title === 3 ? t.top : format(t.next, { title: titleName((title + 1) as TitleIndex), n: Math.max(1, steps[title + 1]! - points) });

/** Bir oyuncunun masadaki kartı: bu oyundaki ve toplam puanı. */
function RatingCard({ name, game, rating, onClose }: { name: string; game: GameKind; rating: SeatRating; onClose(): void }) {
  return (
    <Sheet fixed title={name} subtitle={strings.games[game].name} leading={<TitleBadge title={rating.title} className={s.big} plain />} onClose={onClose}>
      <ul className={s.list} data-testid="rating-card">
        <li className={s.row}>
          <TitleBadge title={rating.title} className={s.mid} plain />
          <span className={s.headText}>
            <span className={s.rowName}>{titleName(rating.title)}</span>
            <span className={s.small}>
              {strings.games[game].name} · {rating.matches < NEW_MATCHES ? t.newcomer : format(t.matches, { n: rating.matches })}
            </span>
          </span>
          <span className={s.points}>{rating.points}</span>
        </li>
        <li className={s.row}>
          <TitleBadge title={rating.totalTitle} className={s.mid} plain />
          <span className={s.headText}>
            <span className={s.rowName}>{titleName(rating.totalTitle)}</span>
            <span className={s.small}>{t.total}</span>
          </span>
          <span className={s.points}>{rating.total}</span>
        </li>
      </ul>
    </Sheet>
  );
}

/** Plakanın unvan rozeti ve dokununca açılan kartı. Kök öğeye `props` yayılır; puanı olmayanda (yapay zekâ) boş. */
export function useRatedPlate(name: string, game: GameKind | undefined, rating: SeatRating | null | undefined) {
  const [open, setOpen] = useState(false);
  if (!rating || game === undefined) return { props: {}, badge: null };
  const show = () => setOpen(true);
  const props = {
    role: "button",
    tabIndex: 0,
    title: format(t.open, { name }),
    "aria-haspopup": "dialog",
    "data-rated": TITLE_IDS[rating.title],
    onClick: show,
    onKeyDown: (e: KeyboardEvent) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        show();
      }
    },
  } as const;
  const badge = (
    <>
      <TitleBadge title={rating.title} className={s.plateBadge} />
      {open && (
        <span className={s.contain} onClick={(e) => e.stopPropagation()} onKeyDown={(e) => e.stopPropagation()}>
          <RatingCard name={name} game={game} rating={rating} onClose={() => setOpen(false)} />
        </span>
      )}
    </>
  );
  return { props, badge };
}

/** Listede adın yanındaki küçük rozet. */
export function InlineBadge({ title }: { title: TitleIndex | undefined }) {
  return title === undefined ? null : <TitleBadge title={title} className={s.inline} />;
}

/** Maç sonunda kendi puanın: "Güç puanın 1114 +14"; unvan değiştiyse o yazar. */
export function RatingResult({ change }: { change: RatingChange }) {
  const moved = change.title > change.was ? "up" : change.title < change.was ? "down" : undefined;
  return (
    <p className={s.result} style={{ margin: 0 }} data-testid="rating-result" data-title-change={moved}>
      <TitleBadge title={change.title} className={s.mid} plain />
      <span>{moved === undefined ? t.result : format(moved === "up" ? t.up : t.down, { title: titleName(change.title) })}</span>
      <span className={s.points}>{change.points}</span>
      <Delta n={change.delta} />
    </p>
  );
}

/** Puan sayfasına götüren satır: toplam unvan ve puan. */
export function RatingLink({ onOpen }: { onOpen(): void }) {
  const ratings = useRatings();
  return (
    <button type="button" className={s.link} onClick={onOpen} data-testid="rating-link">
      <TitleBadge title={ratings.title} className={s.mid} plain />
      <span className={s.headText}>
        <span className={s.rowName}>{t.title}</span>
        <span className={s.small}>{titleName(ratings.title)}</span>
      </span>
      <span className={s.points}>{ratings.total}</span>
    </button>
  );
}

/** Güç puanı sayfası: toplam, oyunlar, nasıl işlediği, unvan sınırları, başka telefona taşıma. */
export function RatingsSheet({ onClose }: { onClose(): void }) {
  const ratings = useRatings();
  const games = GAME_KINDS.flatMap((kind) => (ratings.games[kind] ? [{ kind, ...ratings.games[kind] }] : [])).sort((a, b) => b.points - a.points);
  return (
    <Sheet fixed title={t.title} subtitle={t.subtitle} onClose={onClose}>
      <div className={s.head} data-testid="rating-total">
        <TitleBadge title={ratings.title} className={s.big} plain />
        <span className={s.headText}>
          <span className={s.name}>{titleName(ratings.title)}</span>
          <span className={s.small}>{nextText(ratings.total, ratings.title, TOTAL_STEPS)}</span>
        </span>
        <span className={s.points}>{ratings.total}</span>
      </div>
      <h3 className={s.heading}>{t.gamesTitle}</h3>
      {games.length === 0 ? (
        <p className={s.text}>{t.empty}</p>
      ) : (
        <ul className={s.list}>
          {games.map((g) => (
            <li key={g.kind} className={s.row}>
              <TitleBadge title={g.title} className={s.mid} plain />
              <span className={s.headText}>
                <span className={s.rowName}>{strings.games[g.kind].name}</span>
                <span className={s.small}>
                  {titleName(g.title)} · {nextText(g.points, g.title, GAME_STEPS)}
                </span>
              </span>
              <span className={s.points}>{g.points}</span>
            </li>
          ))}
        </ul>
      )}
      <h3 className={s.heading}>{t.stepsTitle}</h3>
      <ul className={s.steps}>
        {TITLE_IDS.map((id, i) => (
          <li key={id} className={s.step}>
            <TitleBadge title={i as TitleIndex} className={s.mid} plain />
            <b>{t.titles[id]}</b>
            <span>{format(t.stepGame, { n: GAME_STEPS[i]! })}</span>
            <span>{format(t.stepTotal, { n: TOTAL_STEPS[i]! })}</span>
          </li>
        ))}
      </ul>
      <h3 className={s.heading}>{t.howTitle}</h3>
      <ul className={s.how}>
        {t.how.map((line) => (
          <li key={line}>{line}</li>
        ))}
      </ul>
      <Carry />
    </Sheet>
  );
}

/** Puanı başka telefona taşıma: burada kod al ya da eski telefonun kodunu yaz. */
function Carry() {
  const lobby = useLobbyStore();
  const on = useLobby((st) => st.status === "on");
  const carry = useLobby((st) => st.carry);
  const claim = useLobby((st) => st.claim);
  const [text, setText] = useState("");
  const code = normalizeCarryCode(text);
  useEffect(() => () => lobby.getState().endCarry(), [lobby]);
  useEffect(() => {
    if (carry === null) return;
    const id = setTimeout(() => lobby.setState({ carry: null }), Math.max(0, carry.expiresAt - Date.now()));
    return () => clearTimeout(id);
  }, [carry, lobby]);
  const problem = claim === "notFound" ? t.carryNotFound : claim === "tooMany" ? t.carryTooMany : null;
  return (
    <section className={s.carry} aria-label={t.carryTitle}>
      <h3 className={s.heading} style={{ marginBottom: 0 }}>
        {t.carryTitle}
      </h3>
      <p className={s.text} style={{ margin: 0 }}>
        {on || claim === "done" ? t.carryHint : t.carryOffline}
      </p>
      {claim === "done" ? (
        <p role="status">{t.carryDone}</p>
      ) : (
        on && (
          <>
            {carry ? (
              <>
                <p className={s.code} data-testid="carry-code">
                  {carry.code.slice(0, 4)} {carry.code.slice(4)}
                </p>
                <p className={s.text} style={{ margin: 0 }} role="status">
                  {t.carryShown}
                </p>
              </>
            ) : (
              <button type="button" className={f.secondary} onClick={() => lobby.getState().askCarry()}>
                {t.carryAsk}
              </button>
            )}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (code !== null) lobby.getState().claimCode(code);
              }}
            >
              <span className={s.carryRow}>
                <input className={o.input} aria-label={t.carryLabel} placeholder={t.carryPlaceholder} inputMode="numeric" autoComplete="off" maxLength={12} value={text} onChange={(e) => setText(e.target.value)} />
                <button type="submit" className={f.secondary} disabled={code === null || claim === "sending"}>
                  {t.carryUse}
                </button>
              </span>
            </form>
            {(problem !== null || code !== null) && (
              <p className={s.text} style={{ margin: 0 }} role="status">
                {problem ?? t.carryWarn}
              </p>
            )}
          </>
        )
      )}
    </section>
  );
}
