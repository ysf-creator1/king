import type { BaseView, ModuleId } from "@king/games";
import { TurnButton } from "../../components/TurnButton";
import { ExitButton } from "../../components/ExitButton";
import { PauseButton, PauseVeil, type PauseControl } from "../../components/Pause";
import { HeadSlot } from "./headSlot";
import { Suspense, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { CardBack } from "../../components/CardBack";
import { FlightProvider } from "../../components/flight/Flights";
import { MenuIcon } from "../../components/icons";
import { motionScale, paceOf } from "../../game/motion";
import { Sheet } from "../../components/Sheet";
import { playSound, vibrate } from "../../game/feedback";
import { timingFor, type Settings } from "../../game/settings";
import { format, formatScore, formatTotal, strings } from "../../i18n";
import { MailButton } from "../online/Presence";
import { VoiceButton } from "../online/VoiceButton";
import ts from "../table/Table.module.css";
import { GAME_UI } from "./registry";
import { TileBack } from "./Tile";
import s from "./Tables.module.css";
import type { SeatsInfo } from "./types";
import { GuideContext, NEWCOMER_GAMES } from "./guide";
import { Celebration } from "./Celebration";
import { Joy } from "./Joy";
import { useTables } from "../../tables/useTables";
import { VOICE_MAX_SEATS, type ReactionId } from "@king/protocol";
import { moduleOf } from "../../tables/store";
import { rememberQuestion } from "../../tables/recentQuestions";
import { ICON_ONLY, Scoreboard, hasScoreboard, standingsOf } from "./Scoreboard";
import { BIG_NOTES, LOUD_EVENTS, moduleMoment } from "../../reactions/moments";
import { Reactions } from "../reactions/Reactions";

const t = strings.tables;

export interface ModuleTableProps {
  readonly game: ModuleId;
  readonly view: BaseView;
  readonly seats: SeatsInfo;
  readonly canAct: boolean;
  readonly settings: Settings;
  act(move: unknown): void;
  /** El özetinde "Sonraki el". */
  onNext(): void;
  /** Oyun sonunda "Tekrar oyna" (bilgisayara karşı). */
  readonly onNewGame?: (() => void) | undefined;
  onExit(): void;
  readonly exitLabel: string;
  /** Çevrimiçi: "hazır" denildi, diğerleri bekleniyor. */
  readonly waiting?: string | null;
  /** Çevrimiçi masa: çıkış onayında "yerine bilgisayar oynar" yazar. */
  readonly online?: boolean;
  /** Çevrimiçi oyun sonu: "bir maç daha" paneli; en üstte durur, düğmelerin yerini alır. */
  readonly rematch?: ReactNode;
  /** Masanın üstünde duran şerit (ör. "Yerine yapay zekâ oynuyor · Masaya dön"). */
  readonly banner?: ReactNode;
  /** Ara verme düğmesi ve durdurulmuş oyun; yoksa düğme çıkmaz. */
  readonly pause?: PauseControl | undefined;
  /** Dışarıdan gelen kısa not (ör. "Hamle kabul edilmedi"): `id` değişince gösterilir. */
  readonly notice?: { readonly id: number; readonly text: string } | null;
  /** Çevrimiçi tepki bağlantısı. Yoksa (bilgisayara karşı) benden başka herkes bot, tepkiler yalnız bu cihazda. */
  readonly reactions?: TableReactions;
  renderMenu(close: () => void): ReactNode;
}

/** Çevrimiçi masada tepkiler: bot koltukları (yapay zekâ ya da uzaktaki insan), gelen tepki, gönderme. */
export interface TableReactions {
  readonly bots: readonly number[];
  readonly incoming: { readonly id: number; readonly seat: number; readonly r: ReactionId } | null;
  send(r: ReactionId): void;
}

/** Yeni olayların sesi ve sıra bana gelince çan (Ayarlar → Ses, Titreşim). */
function useCues(view: BaseView, canAct: boolean, { sound, vibration }: Settings, ownSounds = false): void {
  const last = view.events.at(-1)?.id ?? 0;
  const seen = useRef(last);
  const acted = useRef(canAct);
  useEffect(() => {
    const fresh = view.events.filter((e) => e.id > seen.current);
    seen.current = last;
    const turn = canAct && !acted.current;
    acted.current = canAct;
    if (fresh.length === 0 && !turn) return;
    if (sound) {
      const won = view.phase === "over" && (view.winners ?? []).includes(view.me);
      if (won && fresh.some((e) => e.type === "finish")) playSound("win");
      else if (fresh.some((e) => e.type === "sunk")) playSound("penalty");
      else if (fresh.some((e) => LOUD_EVENTS.has(e.type)) || (fresh.some((e) => e.type === "finish") && view.result?.notes.some((n) => BIG_NOTES.has(n.code)))) playSound("big");
      else if (fresh.some((e) => e.type === "finish" || e.type === "trick")) playSound("trick");
      else if (fresh.some((e) => e.type.startsWith("penalty"))) playSound("penalty");
      else if (fresh.length > 0 && !ownSounds) playSound("card");
      if (turn) playSound("turn");
    }
    if (vibration && fresh.some((e) => e.type.startsWith("penalty") && e.seat === view.me)) vibrate([40, 60, 40]);
  }, [view, last, canAct, sound, vibration, ownSounds]);
}

/** El bitince özet, son hamle görülsün diye kısa süre sonra açılır. Masaya dönünce hemen. */
function useSummaryOpen(view: BaseView, delay: number): boolean {
  const key = view.phase === "play" ? null : `${view.round}-${view.phase}`;
  const [shown, setShown] = useState(key);
  useEffect(() => {
    if (key === null) return;
    const id = setTimeout(() => setShown(key), delay);
    return () => clearTimeout(id);
  }, [key, delay]);
  return key !== null && shown === key;
}

/** Yeni oyunların ortak masası: üst çubuk, oyunun tahtası, not balonu, el özeti ve menü. */
export function ModuleTable({
  game,
  view,
  seats,
  canAct,
  settings,
  act,
  onNext,
  onNewGame,
  onExit,
  exitLabel,
  waiting = null,
  online = false,
  rematch,
  banner,
  notice,
  pause,
  reactions,
  renderMenu,
}: ModuleTableProps) {
  const [headSlot, setHeadSlot] = useState<HTMLElement | null>(null);
  const ui = GAME_UI[game];
  const [menuOpen, setMenuOpen] = useState(false);
  const rootRef = useRef<HTMLElement>(null);
  const [note, setNote] = useState<{ id: number; text: string; big?: boolean; joy?: boolean } | null>(null);
  const say = useCallback((text: string) => setNote({ id: Date.now(), text }), []);
  const hold = Math.max(700, ui.summaryHold ?? 0, timingFor(settings).trickHold);
  const summary = useSummaryOpen(view, hold);
  useCues(view, canAct, settings, ui.ownSounds);
  // Sorulan kelime yakın saatlerde yeniden çıkmasın (bilgisayara karşı ve çevrimiçi).
  const question = moduleOf(game).question?.(view as never);
  useEffect(() => {
    if (question !== undefined) rememberQuestion(question);
  }, [question]);
  const finished = useTables((st) => st.results.filter((r) => r.game === game && !r.abandoned).length);
  const newcomer = !online && finished < NEWCOMER_GAMES;
  const guide = useMemo(() => ({ online }), [online]);

  const [noticeId, setNoticeId] = useState(notice?.id ?? 0);
  if (notice && notice.id !== noticeId) {
    setNoticeId(notice.id);
    setNote({ id: 1e9 + notice.id, text: notice.text });
  }

  useEffect(() => {
    if (note === null) return;
    // Yavaş hızda balon daha uzun kalır; uzun yazıya okuma payı eklenir.
    const ms = Math.max(2200, Math.round(1300 * paceOf(settings))) + Math.max(0, note.text.length - 30) * 35;
    const id = setTimeout(() => setNote(null), ms);
    return () => clearTimeout(id);
  }, [note, settings]);

  // Herkesi ilgilendiren olay ("Ayşe göstergeyi gösterdi") kısa süre yazılır.
  const lastId = view.events.at(-1)?.id ?? 0;
  const [announced, setAnnounced] = useState(lastId);
  if (lastId !== announced) {
    setAnnounced(lastId);
    const texts = t.events as Record<string, string | undefined>;
    const event = view.events.findLast((e) => e.id > announced && textFor(texts, [e.type], e.seat === view.me) !== undefined);
    const big = view.result !== null && view.events.some((e) => e.id > announced && e.type === "finish") ? view.result.notes.find((n) => BIG_NOTES.has(n.code)) : undefined;
    if (big) setNote({ id: -lastId, text: noteText(game, big, seats.names, view.me), big: true });
    else if (event)
      setNote({
        id: -event.id,
        big: LOUD_EVENTS.has(event.type),
        joy: event.type === "kept",
        text: format(textFor(texts, [event.type], event.seat === view.me)!, {
          name: seats.names[event.seat] ?? "",
          n: valueText(event.value),
          suit: suitText(event.value),
        }),
      });
  }

  const moment = useMemo(() => moduleMoment(view, ui.lowWins), [view, ui.lowWins]);
  const localBots = useMemo(() => Array.from({ length: view.players }, (_, seat) => seat).filter((seat) => seat !== view.me), [view.players, view.me]);

  const Board = ui.Board;
  const race = online && moduleOf(game).open !== undefined;
  const exitText = race ? strings.exitGame.race : undefined;
  return (
    <FlightProvider rootRef={rootRef} scale={motionScale(settings)} templates={{ card: <CardBack />, tile: <TileBack /> }}>
      <GuideContext.Provider value={guide}>
        <main ref={rootRef} className={[ts.screen, s.moduleScreen].join(" ")} data-testid="module-table" data-game={game} data-info={settings.infoTexts ? "on" : "off"}>
          <header className={s.topBar}>
            <span className={s.exitButton}>
              <ExitButton className={[ts.roundButton, ts.barButton].join(" ")} online={online} text={exitText} onExit={onExit} />
              {pause && <PauseButton className={[ts.roundButton, ts.barButton].join(" ")} control={pause} online={online} race={race} />}
            </span>
            {hasScoreboard(game, view) && <Scoreboard rows={standingsOf(game, view, ui.lowWins ?? false)} me={view.me} names={seats.names} rootRef={rootRef} iconOnly={ICON_ONLY.has(game)} />}
            <div className={s.chip}>
              <h1 className={s.chipTitle}>{strings.games[game].name}</h1>
              <span className={s.chipSub}>{ui.subtitle(view)}</span>
              <span ref={setHeadSlot} className={s.headSlot} />
            </div>
            <span className={ts.topButtons}>
              {online && view.players <= VOICE_MAX_SEATS && <VoiceButton className={[ts.roundButton, ts.barButton].join(" ")} />}
              <MailButton className={[ts.roundButton, ts.barButton].join(" ")} onlyWithMail />
              <TurnButton className={[ts.roundButton, ts.barButton].join(" ")} />
              <button type="button" className={[ts.roundButton, ts.barButton].join(" ")} aria-label={strings.table.menu} onClick={() => setMenuOpen(true)}>
                <MenuIcon size={20} />
              </button>
            </span>
          </header>
          {banner}
          <div className={s.board}>
            <HeadSlot.Provider value={headSlot}>
              <Suspense fallback={null}>
                <Board view={view} seats={seats} canAct={canAct} act={act} settings={settings} say={say} />
              </Suspense>
            </HeadSlot.Provider>
            {/* Kritik bilgi ve uyarı: ortada, küçük, kısa süre (bilgi yazıları kapalıyken de çıkar). */}
            {note && (
              <p key={note.id} className={[s.note, note.big ? s.noteBig : ""].join(" ")} role="status">
                {note.joy && <Joy />}
                {note.text}
              </p>
            )}
          </div>
          <Reactions
            rootRef={rootRef}
            game={game}
            me={view.me}
            names={seats.names}
            bots={reactions?.bots ?? localBots}
            incoming={reactions?.incoming ?? null}
            send={reactions?.send}
            moment={moment}
            stamp={`${view.round}-${lastId}`}
            myTurn={canAct}
            teaseSlow={!newcomer}
            still={motionScale(settings) === 0}
          />
          {summary && view.phase === "over" && (view.winners ?? []).includes(view.me) && motionScale(settings) > 0 && <Celebration />}
          {summary && view.result !== null && (
            <RoundSummary
              game={game}
              view={view}
              names={seats.names}
              onNext={onNext}
              onNewGame={onNewGame}
              onExit={onExit}
              exitLabel={exitLabel}
              waiting={waiting}
              rematch={rematch}
            />
          )}
          {menuOpen && renderMenu(() => setMenuOpen(false))}
          {pause && <PauseVeil control={pause} online={online} exitText={exitText} onExit={onExit} />}
        </main>
      </GuideContext.Provider>
    </FlightProvider>
  );
}

/** Metni bulur: olay ya da not oyuncunun kendisininse önce "…Me" biçimi ("6-6 attın"). */
/** Olay değeri: ondalık sayı virgülle ("7,7"). */
function valueText(value: string | number | undefined): string {
  return typeof value === "number" ? String(value).replace(".", ",") : (value ?? "");
}

/** Olay değeri bir renkse adı ("D" → "Karo"); değilse boş. */
function suitText(value: string | number | undefined): string {
  const suits = strings.suits as Record<string, string>;
  return typeof value === "string" ? (suits[value] ?? "") : "";
}

function textFor(texts: Record<string, string | undefined>, keys: readonly string[], mine: boolean): string | undefined {
  for (const key of mine ? keys.map((k) => `${k}Me`) : []) if (texts[key] !== undefined) return texts[key];
  for (const key of keys) if (texts[key] !== undefined) return texts[key];
  return undefined;
}

export function noteText(game: ModuleId, note: { readonly code: string; readonly seat?: number; readonly n?: number }, names: readonly string[], me = -1): string {
  const text = textFor(t.notes as Record<string, string | undefined>, [`${game}_${note.code}`, note.code], note.seat === me) ?? note.code;
  return format(text, {
    name: note.seat === undefined ? "" : (names[note.seat] ?? ""),
    n: valueText(note.n),
  });
}

/** El sonu ve oyun sonu: ne oldu, kim ne aldı, sonraki adım. */
function RoundSummary({
  game,
  view,
  names,
  onNext,
  onNewGame,
  onExit,
  exitLabel,
  waiting,
  rematch,
}: Pick<ModuleTableProps, "game" | "view" | "onNext" | "onExit" | "exitLabel"> & {
  names: readonly string[];
  onNewGame: (() => void) | undefined;
  waiting: string | null;
  rematch?: ReactNode;
}) {
  const ui = GAME_UI[game];
  const result = view.result!;
  const over = view.phase === "over";
  const winners = view.winners ?? [];
  const word = ui.roundWord ?? "hand";
  let title: string = format(t.roundTitles[word], { n: view.round + 1 });
  if (over) {
    if (winners.length === 0) title = t.draw;
    else if (winners.includes(view.me)) title = strings.gameOver.youWon;
    else
      title = format(winners.length === 1 ? strings.gameOver.winner : t.winners, {
        name: names[winners[0] ?? 0]!,
        names: winners.map((w) => names[w]).join(", "),
      });
  }
  const order = names.map((_, seat) => seat).slice(0, view.players);
  if (over) order.sort((a, b) => Number(winners.includes(b)) - Number(winners.includes(a)) || (ui.lowWins ? 1 : -1) * (view.scores[a]! - view.scores[b]!));
  if (over && ui.rank) order.sort((a, b) => ui.rank!(view, a) - ui.rank!(view, b));
  /** Kalabalıkta satırlar numaralı, kendi sıran başta yazar. */
  const ranked = over && ui.rank !== undefined && view.players > 4;
  const Reveal = ui.Reveal;
  return (
    <Sheet title={title} {...(over ? { subtitle: strings.gameOver.title } : {})}>
      {over && rematch}
      <ul className={s.notes}>
        {ranked && !winners.includes(view.me) && <li>{format(t.finalPlace, { n: ui.rank!(view, view.me) + 1, total: view.players })}</li>}
        {result.notes.map((note, i) => (
          <li key={i}>{noteText(game, note, names, view.me)}</li>
        ))}
        {ui.lowWins && <li>{t.lowWins}</li>}
      </ul>
      {Reveal && (
        <Suspense fallback={null}>
          <Reveal view={view} names={names} />
        </Suspense>
      )}
      <table className={ts.scoreTable}>
        <thead>
          <tr>
            <th scope="col">
              <span className={ts.srOnly}>{strings.summary.player}</span>
            </th>
            <th scope="col">{strings.summary.hand}</th>
            <th scope="col">{ui.totalLabel ?? strings.summary.total}</th>
          </tr>
        </thead>
        <tbody>
          {order.map((seat) => (
            <tr key={seat} className={winners.includes(seat) ? ts.winnerRow : ranked && seat === view.me ? s.myRow : undefined}>
              <th scope="row">
                <span className={ts.rowName}>{ranked ? `${ui.rank!(view, seat) + 1}. ${names[seat]}` : names[seat]}</span>
              </th>
              <td>{formatScore(result.deltas[seat] ?? 0)}</td>
              <td className={ts.totalCell}>{ui.scoreText ? ui.scoreText(view, seat) : formatTotal(view.scores[seat]!)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {over && rematch ? null : over ? (
        <div className={ts.buttonRow}>
          <button type="button" className={ts.secondary} onClick={onExit}>
            {exitLabel}
          </button>
          {onNewGame && (
            <button type="button" className={ts.primary} onClick={onNewGame} autoFocus>
              {strings.gameOver.playAgain}
            </button>
          )}
        </div>
      ) : waiting ? (
        <p className={ts.note} role="status">
          {waiting}
        </p>
      ) : (
        <button type="button" className={ts.primary} onClick={onNext} autoFocus>
          {t.nextRound[word]}
        </button>
      )}
    </Sheet>
  );
}
