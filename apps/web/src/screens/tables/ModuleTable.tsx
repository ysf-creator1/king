import type { BaseView, ModuleId } from "@king/games";
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { CardBack } from "../../components/CardBack";
import { FlightProvider } from "../../components/flight/Flights";
import { MenuIcon } from "../../components/icons";
import { motionScale } from "../../game/motion";
import { Sheet } from "../../components/Sheet";
import { playSound, vibrate } from "../../game/feedback";
import { timingFor, type Settings } from "../../game/settings";
import { format, formatScore, formatTotal, strings } from "../../i18n";
import { MailButton } from "../online/Presence";
import ts from "../table/Table.module.css";
import { GAME_UI } from "./registry";
import { TileBack } from "./Tile";
import s from "./Tables.module.css";
import type { SeatsInfo } from "./types";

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
  /** Oyun sonunda "Yeni oyun"; yoksa düğme görünmez (çevrimiçinde yalnız kurucu başlatır). */
  readonly onNewGame?: (() => void) | undefined;
  onExit(): void;
  readonly exitLabel: string;
  /** Çevrimiçi: "hazır" denildi, diğerleri bekleniyor. */
  readonly waiting?: string | null;
  renderMenu(close: () => void): ReactNode;
}

/** Yeni olayların sesi ve sıra bana gelince çan (Ayarlar → Ses, Titreşim). */
function useCues(view: BaseView, canAct: boolean, { sound, vibration }: Settings): void {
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
      if (fresh.some((e) => e.type === "finish" || e.type === "trick")) playSound("trick");
      else if (fresh.some((e) => e.type.startsWith("penalty"))) playSound("penalty");
      else if (fresh.length > 0) playSound("card");
      if (turn) playSound("turn");
    }
    if (vibration && fresh.some((e) => e.type.startsWith("penalty") && e.seat === view.me)) vibrate([40, 60, 40]);
  }, [view, last, canAct, sound, vibration]);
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

/**
 * Kısa not, olayın sahibinin plakasının yanında çıkar: masanın ortasını (yığın, deste, el) kapatmaz.
 * Üstteki oyuncunun notu plakasının altında, alttakinin üstünde durur.
 */
function SeatNote({ text, seat }: { text: string; seat: number }) {
  const ref = useRef<HTMLParagraphElement>(null);
  const [place, setPlace] = useState<CSSProperties | null>(null);
  useLayoutEffect(() => {
    const bubble = ref.current;
    const board = bubble?.parentElement;
    const plate = board?.querySelector<HTMLElement>(`[data-seat="${seat}"]`);
    if (!bubble || !board || !plate) return;
    const area = board.getBoundingClientRect();
    const box = plate.getBoundingClientRect();
    const half = bubble.offsetWidth / 2;
    const center = Math.min(Math.max(box.left + box.width / 2 - area.left, half + 6), area.width - half - 6);
    const upper = box.top + box.height / 2 - area.top < area.height * 0.6;
    setPlace(upper ? { left: center, top: box.bottom - area.top + 6 } : { left: center, bottom: area.bottom - box.top + 6 });
  }, [seat]);
  return (
    <p ref={ref} className={[s.note, place ? s.noteAtSeat : ""].join(" ")} style={place ?? undefined} role="status">
      {text}
    </p>
  );
}

/** Yeni oyunların ortak masası: üst çubuk, oyunun tahtası, not balonu, el özeti ve menü. */
export function ModuleTable({ game, view, seats, canAct, settings, act, onNext, onNewGame, onExit, exitLabel, waiting = null, renderMenu }: ModuleTableProps) {
  const ui = GAME_UI[game];
  const [menuOpen, setMenuOpen] = useState(false);
  const rootRef = useRef<HTMLElement>(null);
  const [note, setNote] = useState<{ id: number; text: string; seat: number } | null>(null);
  const me = view.me;
  const say = useCallback((text: string) => setNote({ id: Date.now(), text, seat: me }), [me]);
  const hold = Math.max(700, timingFor(settings.speed).trickHold);
  const summary = useSummaryOpen(view, hold);
  useCues(view, canAct, settings);

  useEffect(() => {
    if (note === null) return;
    const id = setTimeout(() => setNote(null), 2200);
    return () => clearTimeout(id);
  }, [note]);

  // Herkesi ilgilendiren olay ("Ayşe göstergeyi gösterdi") kısa süre yazılır.
  const lastId = view.events.at(-1)?.id ?? 0;
  const [announced, setAnnounced] = useState(lastId);
  if (lastId !== announced) {
    setAnnounced(lastId);
    const texts = t.events as Record<string, string | undefined>;
    const event = view.events.findLast((e) => e.id > announced && texts[e.type] !== undefined);
    if (event)
      setNote({
        id: -event.id,
        seat: event.seat,
        text: format(textFor(texts, [event.type], event.seat === view.me)!, {
          name: seats.names[event.seat] ?? "",
          n: event.value ?? "",
          suit: suitText(event.value),
        }),
      });
  }

  const Board = ui.Board;
  return (
    <FlightProvider rootRef={rootRef} scale={motionScale(settings)} templates={{ card: <CardBack />, tile: <TileBack /> }}>
      <main ref={rootRef} className={[ts.screen, s.moduleScreen].join(" ")} data-testid="module-table" data-game={game}>
        <header className={s.topBar}>
          <div className={s.chip}>
            <h1 className={s.chipTitle}>{strings.games[game].name}</h1>
            <span className={s.chipSub}>{ui.subtitle(view)}</span>
          </div>
          <span className={ts.topButtons}>
            <MailButton className={ts.roundButton} onlyWithMail />
            <button type="button" className={ts.roundButton} aria-label={strings.table.menu} onClick={() => setMenuOpen(true)}>
              <MenuIcon size={20} />
            </button>
          </span>
        </header>
        <div className={s.board}>
          <Board view={view} seats={seats} canAct={canAct} act={act} settings={settings} say={say} />
          {note && <SeatNote key={note.id} text={note.text} seat={note.seat} />}
        </div>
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
          />
        )}
        {menuOpen && renderMenu(() => setMenuOpen(false))}
      </main>
    </FlightProvider>
  );
}

/** Metni bulur: olay ya da not oyuncunun kendisininse önce "…Me" biçimi ("6-6 attın"). */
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

export function noteText(
  game: ModuleId,
  note: { readonly code: string; readonly seat?: number; readonly n?: number },
  names: readonly string[],
  me = -1,
): string {
  const text = textFor(t.notes as Record<string, string | undefined>, [`${game}_${note.code}`, note.code], note.seat === me) ?? note.code;
  return format(text, {
    name: note.seat === undefined ? "" : (names[note.seat] ?? ""),
    n: note.n ?? "",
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
}: Pick<ModuleTableProps, "game" | "view" | "onNext" | "onExit" | "exitLabel"> & {
  names: readonly string[];
  onNewGame: (() => void) | undefined;
  waiting: string | null;
}) {
  const ui = GAME_UI[game];
  const result = view.result!;
  const over = view.phase === "over";
  const winners = view.winners ?? [];
  const word = ui.roundWord ?? "hand";
  let title: string = format(t.roundTitles[word], { n: view.round + 1 });
  if (over) {
    if (winners.includes(view.me)) title = strings.gameOver.youWon;
    else
      title = format(winners.length === 1 ? strings.gameOver.winner : t.winners, {
        name: names[winners[0] ?? 0]!,
        names: winners.map((w) => names[w]).join(", "),
      });
  }
  const order = names.map((_, seat) => seat).slice(0, view.players);
  if (over) order.sort((a, b) => Number(winners.includes(b)) - Number(winners.includes(a)) || (ui.lowWins ? 1 : -1) * (view.scores[a]! - view.scores[b]!));
  const Reveal = ui.Reveal;
  return (
    <Sheet title={title} {...(over ? { subtitle: strings.gameOver.title } : {})}>
      <ul className={s.notes}>
        {result.notes.map((note, i) => (
          <li key={i}>{noteText(game, note, names, view.me)}</li>
        ))}
        {ui.lowWins && <li>{t.lowWins}</li>}
      </ul>
      {Reveal && <Reveal view={view} names={names} />}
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
            <tr key={seat} className={winners.includes(seat) ? ts.winnerRow : undefined}>
              <th scope="row">
                <span className={ts.rowName}>{names[seat]}</span>
              </th>
              <td>{formatScore(result.deltas[seat] ?? 0)}</td>
              <td className={ts.totalCell}>{ui.scoreText ? ui.scoreText(view, seat) : formatTotal(view.scores[seat]!)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {over ? (
        <div className={ts.buttonRow}>
          <button type="button" className={ts.secondary} onClick={onExit}>
            {exitLabel}
          </button>
          {onNewGame && (
            <button type="button" className={ts.primary} onClick={onNewGame} autoFocus>
              {strings.gameOver.newGame}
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
