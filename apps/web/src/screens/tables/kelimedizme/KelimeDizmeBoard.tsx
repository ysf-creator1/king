import {
  ALPHABET,
  DIZME_CELLS,
  DIZME_CENTER,
  DIZME_PREMIUM,
  DIZME_SIZE,
  DIZME_SWAP_MIN,
  JOKER,
  cellIsJoker,
  cellLetter,
  cellPoints,
  checkPlacement,
  letterPoints,
  toCell,
  upperTr,
  type DizmeTile,
  type KelimeDizmeMove,
  type KelimeDizmeView,
} from "@king/games";
import { useEffect, useMemo, useRef, useState, type PointerEvent } from "react";
import { Sheet } from "../../../components/Sheet";
import { format, strings } from "../../../i18n";
import { ReactionSlot } from "../../reactions/ReactionSlot";
import { MeChip, Plate } from "../Plate";
import s from "../Tables.module.css";
import type { BoardProps } from "../types";
import { useHint } from "../useHint";
import w from "./KelimeDizme.module.css";

const t = strings.kelimeDizme;
const face = (letter: number) => (letter === JOKER ? "" : upperTr(ALPHABET[letter]!));
const cellName = (at: number) => `${String.fromCharCode(65 + (at % DIZME_SIZE))}${Math.floor(at / DIZME_SIZE) + 1}`;

/** Istakadaki bir harf: aynı harften iki tane olabildiği için sırasıyla (`i`) anılır. */
interface Placed extends DizmeTile {
  readonly i: number;
}
interface Draft {
  readonly key: string;
  readonly tiles: readonly Placed[];
  /** Istaka sırası (ıstaka yerlerinin dizilişi). */
  readonly order: readonly number[];
  /** Yazma yeri ve yönü: harfe dokununca oraya gider. */
  readonly cursor: { readonly at: number; readonly down: boolean } | null;
  readonly picked: number | null;
}

/**
 * Kelime Dizmece masası. Üç yolla dizilir: harfi sürükle; harfe sonra kareye dokun; ya da kareye dokunup
 * (yeniden dokununca yön değişir) harflere sırayla dokun. Kelime geçerliyse puanı hemen görünür.
 */
export function KelimeDizmeBoard({ view, seats, canAct, act, say }: BoardProps<KelimeDizmeView, KelimeDizmeMove>) {
  // Istaka değişince (hamlem oynandı) taslak baştan başlar; rakip oynarken dizdiğim durur.
  const key = `${view.rack.join(",")}|${view.scores[view.me]}`;
  const fresh: Draft = { key, tiles: [], order: view.rack.map((_, i) => i), cursor: null, picked: null };
  const [saved, setDraft] = useState<Draft>(fresh);
  // Rakip benim dizdiğim kareye kelime koyduysa o harfler ıstakaya döner.
  const draft = saved.key !== key ? fresh : saved.tiles.some((x) => view.board[x.at] !== 0) ? { ...saved, tiles: [] } : saved;
  const { tiles, order, cursor, picked } = draft;
  const update = (patch: Partial<Draft>) => setDraft({ ...draft, ...patch });
  const [joker, setJoker] = useState<{ readonly i: number; readonly at: number } | null>(null);
  const [swap, setSwap] = useState<readonly number[] | null>(null);
  const { hint, available, show } = useHint<KelimeDizmeMove>("kelimeDizme", view, "hard");
  const boardRef = useRef<HTMLDivElement>(null);

  const pending = new Map(tiles.map((x) => [x.at, x]));
  const used = new Set(tiles.map((x) => x.i));
  const check = useMemo(() => (tiles.length > 0 ? checkPlacement(view.board, tiles) : null), [view.board, tiles]);
  const step = cursor?.down ? DIZME_SIZE : 1;
  const free = (at: number) => view.board[at] === 0 && !pending.has(at);

  /** Yazma yerinden sonraki boş kare; satır bittiyse null. */
  const after = (at: number, down: boolean, taken: ReadonlySet<number>): Draft["cursor"] => {
    for (let c = at; ; ) {
      if (down ? c >= DIZME_CELLS - DIZME_SIZE : c % DIZME_SIZE === DIZME_SIZE - 1) return null;
      c += down ? DIZME_SIZE : 1;
      if (view.board[c] === 0 && !taken.has(c)) return { at: c, down };
    }
  };
  const put = (i: number, at: number, letter?: number) => {
    if (!free(at)) return;
    const own = view.rack[i]!;
    if (own === JOKER && letter === undefined) return setJoker({ i, at });
    const next: Placed = { i, at, letter: letter ?? own, joker: own === JOKER };
    // Yön: iki harf dizildiyse onların yönü, yoksa seçili yön.
    const first = tiles.find((x) => x.i !== i);
    const down = first ? first.at % DIZME_SIZE === at % DIZME_SIZE : (cursor?.down ?? false);
    const all = [...tiles.filter((x) => x.i !== i), next];
    update({ tiles: all, picked: null, cursor: after(at, down, new Set(all.map((x) => x.at))) });
  };
  const tapLetter = (i: number) => {
    if (used.has(i)) return;
    if (cursor && free(cursor.at)) return put(i, cursor.at);
    update({ picked: picked === i ? null : i });
  };
  const tapCell = (at: number) => {
    const mine = pending.get(at);
    if (mine) return update({ tiles: tiles.filter((x) => x !== mine), cursor: { at, down: cursor?.down ?? false } });
    if (view.board[at] !== 0) return;
    if (picked !== null) return put(picked, at);
    update({ cursor: cursor?.at === at ? (cursor.down ? null : { at, down: true }) : { at, down: cursor?.down ?? false } });
  };
  const back = () => {
    const last = tiles.at(-1);
    if (last) update({ tiles: tiles.slice(0, -1), cursor: { at: last.at, down: cursor?.down ?? false } });
  };
  const clear = () => update({ tiles: [], cursor: null, picked: null });
  const shuffle = () => {
    const next = [...order];
    for (let i = next.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [next[i], next[j]] = [next[j]!, next[i]!];
    }
    update({ order: next });
  };
  const play = () => {
    if (!check) return;
    if (!check.ok) return say(check.problem === "word" ? format(t.notWord, { word: upperTr(check.bad.join(", ")) }) : t.problems[check.problem as "gap"]);
    act({ type: "place", tiles: tiles.map(({ at, letter, joker: j }) => ({ at, letter, joker: j })) });
  };

  // İpucu bulunan kelimeyi tahtaya dizer; "Oyna" yine oyuncuda. Kelime yoksa değiştirilecek harfleri seçili gösterir.
  const [hinted, setHinted] = useState<KelimeDizmeMove | null>(null);
  if (hint !== null && hint !== hinted) {
    setHinted(hint);
    if (hint.type === "place") {
      const free2 = view.rack.map((l, i) => ({ l, i }));
      const placed = hint.tiles.map((x): Placed => {
        const at = free2.findIndex((r) => r.l === (x.joker ? JOKER : x.letter));
        return { ...x, i: free2.splice(at, 1)[0]!.i };
      });
      setDraft({ ...draft, tiles: placed, cursor: null, picked: null });
    } else if (hint.type === "swap") {
      const left = view.rack.map((l, i) => ({ l, i }));
      setSwap(hint.letters.map((letter) => left.splice(left.findIndex((r) => r.l === letter), 1)[0]!.i));
    }
  }
  // Torba da bitmişse geriye yalnız pas kalır.
  useEffect(() => {
    if (hint?.type === "pass") say(t.hintPass);
  }, [hint, say]);

  // Klavye: harfler yazma yerine, geri tuşu siler, Enter oynar (bilgisayarda).
  const keys = useRef<(e: KeyboardEvent) => void>(() => {});
  useEffect(() => {
    keys.current = (e) => {
      if (e.metaKey || e.ctrlKey || e.altKey || joker !== null || swap !== null || view.phase !== "play") return;
      const letter = ALPHABET.indexOf(e.key.toLocaleLowerCase("tr"));
      if (e.key === "Backspace") back();
      else if (e.key === "Enter" && tiles.length > 0 && canAct && !(document.activeElement instanceof HTMLButtonElement)) play();
      else if (e.key.length === 1 && letter >= 0 && cursor) {
        const i = view.rack.findIndex((l, at) => l === letter && !used.has(at));
        if (i >= 0) put(i, cursor.at);
      }
    };
  });
  useEffect(() => {
    const on = (e: KeyboardEvent) => keys.current(e);
    window.addEventListener("keydown", on);
    return () => window.removeEventListener("keydown", on);
  }, []);

  // Sürükleme: ıstakadan tahtaya (parmağın biraz üstündeki kareye konur: parmak kapatmasın).
  const [drag, setDrag] = useState<{ i: number; x0: number; y0: number; dx: number; dy: number; moved: boolean; over: number | null } | null>(null);
  const skip = useRef(false);
  const cellUnder = (e: PointerEvent) => {
    const lift = e.pointerType === "touch" ? 34 : 0;
    const el = document.elementFromPoint?.(e.clientX, e.clientY - lift)?.closest<HTMLElement>("[data-cell]");
    return el && boardRef.current?.contains(el) ? Number(el.dataset.cell) : null;
  };
  const down = (i: number) => (e: PointerEvent<HTMLButtonElement>) => {
    skip.current = false;
    if (e.button !== 0 || used.has(i)) return;
    setDrag({ i, x0: e.clientX, y0: e.clientY, dx: 0, dy: 0, moved: false, over: null });
    e.currentTarget.setPointerCapture?.(e.pointerId);
  };
  const move = (e: PointerEvent<HTMLButtonElement>) => {
    if (!drag) return;
    const [dx, dy] = [e.clientX - drag.x0, e.clientY - drag.y0];
    const moved = drag.moved || Math.hypot(dx, dy) > 7;
    setDrag({ ...drag, dx, dy, moved, over: moved ? cellUnder(e) : null });
  };
  const up = (e: PointerEvent<HTMLButtonElement>) => {
    if (!drag) return;
    setDrag(null);
    if (!drag.moved) return;
    skip.current = true;
    const at = cellUnder(e);
    if (at !== null && free(at)) put(drag.i, at);
  };

  const others = Array.from({ length: view.players - 1 }, (_, i) => (view.me + 1 + i) % view.players);
  const lastCells = new Set(tiles.length === 0 && view.last ? view.last.words[0]!.cells : []);
  const newest = tiles.at(-1)?.at;
  /** Rozet: kelime geçerliyse puanı, sözlükte yoksa ✗. Diziliş henüz tamamlanmadıysa bir şey denmez. */
  const verdict = check !== null && (check.ok || check.problem === "word");

  let status = "";
  if (view.turn !== null && !canAct) status = format(strings.tables.playing, { name: seats.names[view.turn]! });
  else if (canAct && check) status = check.ok ? check.words.map((x) => `${upperTr(x.word)} ${x.points}`).join(" · ") : check.problem === "word" ? format(t.notWord, { word: upperTr(check.bad.join(", ")) }) : t.problems[check.problem as "gap"];
  else if (canAct) status = view.board.every((c) => c === 0) ? t.firstWord : t.pick;

  return (
    <>
      <div className={w.others} data-players={view.players}>
        {others.map((seat) => (
          <Plate key={seat} view={view} seats={seats} seat={seat} score={view.scores[seat]!} />
        ))}
        <span className={w.bag} data-solid role="img" aria-label={format(t.bagLabel, { n: view.bag })}>
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M8 3h8l-2 4c5 3 7 7 6 11-.6 2.200-2 3-4 3H8c-2 0-3.400-.8-4-3-1-4 1-8 6-11z" />
          </svg>
          <span data-n={view.bag} />
        </span>
      </div>
      <div className={w.fit}>
        <div ref={boardRef} className={w.board} role="group" aria-label={t.board} data-fan>
          {view.board.map((fixed, at) => {
            const mine = pending.get(at);
            const cell = mine ? toCell(mine.letter, mine.joker) : fixed;
            const premium = DIZME_PREMIUM[at]!;
            const isCursor = cursor?.at === at && cell === 0;
            const label = cell !== 0 ? `${cellName(at)}: ${upperTr(ALPHABET[cellLetter(cell)]!)}${mine ? `, ${t.pending}` : ""}` : `${cellName(at)}: ${at === DIZME_CENTER ? t.center : premium ? t.premium[premium] : t.empty}`;
            return (
              <button
                key={at}
                type="button"
                data-cell={at}
                className={[w.cell, cell !== 0 ? w.tile : "", mine ? w.mine : "", cell !== 0 && cellIsJoker(cell) ? w.joker : "", lastCells.has(at) ? w.last : "", isCursor ? w.cursor : "", drag?.over === at && cell === 0 ? w.over : "", at === newest && verdict ? w.judged : ""].join(" ")}
                data-premium={cell === 0 ? (at === DIZME_CENTER ? "center" : (premium ?? undefined)) : undefined}
                aria-label={label}
                onClick={() => tapCell(at)}
              >
                {cell !== 0 && (
                  <>
                    <span className={w.letter} aria-hidden="true">
                      {upperTr(ALPHABET[cellLetter(cell)]!)}
                    </span>
                    <span className={w.points} data-n={cellPoints(cell) || ""} aria-hidden="true" />
                  </>
                )}
                {isCursor && (
                  <span className={w.arrow} aria-hidden="true">
                    {step === 1 ? "→" : "↓"}
                  </span>
                )}
                {at === newest && check && verdict && (
                  <span className={[w.badge, check.ok ? w.good : w.badWord].join(" ")} data-n={check.ok ? `+${check.points}` : "✗"} aria-hidden="true" />
                )}
              </button>
            );
          })}
        </div>
      </div>
      <div className={s.status}>
        <MeChip view={view} seats={seats} label={seats.names[view.me]!}>
          {format(strings.scoreLine, { n: view.scores[view.me]! })}
        </MeChip>
        <ReactionSlot />
        <p className={[s.statusText, canAct ? s.statusMine : ""].join(" ")} role="status">
          {status}
        </p>
      </div>
      <div className={[w.rack, view.turn === view.me ? s.handTurn : ""].join(" ")} role="group" aria-label={t.rack}>
        {order.map((i) => {
          const letter = view.rack[i];
          if (letter === undefined) return null;
          const dragging = drag?.i === i && drag.moved;
          return (
            <button
              key={i}
              type="button"
              data-letter={letter}
              className={[w.rackTile, used.has(i) ? w.away : "", picked === i ? w.picked : "", dragging ? w.dragging : ""].join(" ")}
              disabled={used.has(i)}
              aria-pressed={picked === i}
              aria-label={letter === JOKER ? t.joker : format(t.letter, { letter: face(letter), n: letterPoints(letter) })}
              style={dragging ? { transform: `translate(${drag.dx}px, ${drag.dy - 30}px) scale(0.8)` } : undefined}
              onClick={() => (skip.current ? (skip.current = false) : tapLetter(i))}
              onPointerDown={down(i)}
              onPointerMove={move}
              onPointerUp={up}
              onPointerCancel={() => setDrag(null)}
            >
              {letter === JOKER ? (
                <svg viewBox="0 0 16 16" aria-hidden="true">
                  <path d="m8 1 2.100 4.600 5 .5-3.800 3.300 1.100 4.900L8 11.800l-4.400 2.500 1.100-4.900L.9 6.100l5-.5Z" />
                </svg>
              ) : (
                <>
                  <span aria-hidden="true">{face(letter)}</span>
                  <span className={w.points} data-n={letterPoints(letter)} aria-hidden="true" />
                </>
              )}
            </button>
          );
        })}
      </div>
      <div className={s.actions}>
        {tiles.length > 0 ? (
          <button type="button" className={s.small} onClick={clear}>
            {t.clear}
          </button>
        ) : (
          <button type="button" className={s.small} onClick={shuffle}>
            {t.shuffle}
          </button>
        )}
        {tiles.length === 0 && (
          <button type="button" className={s.small} disabled={!canAct} onClick={() => (view.bag >= DIZME_SWAP_MIN ? setSwap([]) : act({ type: "pass" }))}>
            {view.bag >= DIZME_SWAP_MIN ? t.swap : strings.tables.pass}
          </button>
        )}
        {available && tiles.length === 0 && (
          <button
            type="button"
            className={s.small}
            disabled={!canAct}
            onClick={() => {
              show();
            }}
          >
            {strings.tables.hint}
          </button>
        )}
        <button type="button" className={[s.main, canAct ? "" : s.idle].join(" ")} disabled={!canAct || tiles.length === 0} onClick={play}>
          {check?.ok ? format(t.playFor, { n: check.points }) : t.play}
        </button>
      </div>

      {joker && (
        <Sheet title={t.jokerTitle} onClose={() => setJoker(null)}>
          <div className={w.alphabet}>
            {[...ALPHABET].map((ch, letter) => (
              <button
                key={ch}
                type="button"
                onClick={() => {
                  setJoker(null);
                  put(joker.i, joker.at, letter);
                }}
              >
                {upperTr(ch)}
              </button>
            ))}
          </div>
        </Sheet>
      )}
      {swap && (
        <Sheet title={t.swapTitle} onClose={() => setSwap(null)}>
          <p className={w.swapHint}>{hint?.type === "swap" ? t.hintSwap : t.swapHint}</p>
          <div className={w.swapRow}>
            {view.rack.map((letter, i) => (
              <button key={i} type="button" className={[w.rackTile, swap.includes(i) ? w.picked : ""].join(" ")} aria-pressed={swap.includes(i)} aria-label={letter === JOKER ? t.joker : format(t.letter, { letter: face(letter), n: letterPoints(letter) })} onClick={() => setSwap(swap.includes(i) ? swap.filter((x) => x !== i) : [...swap, i])}>
                <span aria-hidden="true">{letter === JOKER ? "★" : face(letter)}</span>
              </button>
            ))}
          </div>
          <div className={w.swapActions}>
            <button
              type="button"
              className={s.small}
              onClick={() => {
                setSwap(null);
                act({ type: "pass" });
              }}
            >
              {strings.tables.pass}
            </button>
            <button
              type="button"
              className={s.main}
              disabled={swap.length === 0}
              onClick={() => {
                setSwap(null);
                act({ type: "swap", letters: swap.map((i) => view.rack[i]!) });
              }}
            >
              {format(t.swapGo, { n: swap.length })}
            </button>
          </div>
        </Sheet>
      )}
    </>
  );
}
