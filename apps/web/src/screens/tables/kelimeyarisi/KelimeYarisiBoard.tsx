import { YARIS_POINTS, upperTr, type KelimeYarisiMove, type KelimeYarisiView } from "@king/games";
import { useEffect, useRef, useState } from "react";
import { BackspaceIcon } from "../../../components/icons";
import { motionScale } from "../../../game/motion";
import { format, strings } from "../../../i18n";
import { ReactionSlot } from "../../reactions/ReactionSlot";
import { MeChip, Plate } from "../Plate";
import s from "../Tables.module.css";
import type { BoardProps } from "../types";
import y from "./KelimeYarisi.module.css";

const t = strings.kelimeYarisi;
/** 8300 → "8,3". */
const seconds = (ms: number) => (Math.round(ms / 100) / 10).toFixed(1).replace(".", ",");

/** Aşamanın kalan süresi: çubuk CSS ile akar, sayı saniyede bir yazılır. */
function Clock({ view }: { view: KelimeYarisiView }) {
  const left = Math.max(0, view.limit - view.clock);
  const [now, setNow] = useState(left);
  useEffect(() => {
    const end = performance.now() + left;
    const tick = () => setNow(Math.max(0, end - performance.now()));
    tick();
    const id = setInterval(tick, 200);
    return () => clearInterval(id);
  }, [left, view]);
  const full = view.rules.time * 1000;
  return (
    <div className={[y.clock, now < 10_000 ? y.hurry : ""].join(" ")} role="timer" aria-label={format(t.timeLeft, { n: Math.ceil(now / 1000) })}>
      <span className={y.bar}>
        <span style={{ transform: `scaleX(${Math.min(1, now / full)})` }} />
      </span>
      <b data-n={Math.ceil(now / 1000)} />
    </div>
  );
}

/** Karıştırınca bekleme: her basışta uzar (art arda basıp kelimeyi harflere buldurmak olmasın). */
const SHUFFLE_WAITS = [3000, 5000, 7000, 9000];

/** "Karıştır": basınca düğme soldan dolar, dolana dek yeniden basılmaz. Yeni kelimede bekleme baştan başlar (`key`). */
function ShuffleButton({ open, onShuffle }: { open: boolean; onShuffle(): void }) {
  const [uses, setUses] = useState(0);
  const [left, setLeft] = useState(0);
  const wait = SHUFFLE_WAITS[Math.min(uses, SHUFFLE_WAITS.length) - 1] ?? 0;
  useEffect(() => {
    if (uses === 0) return;
    const end = performance.now() + wait;
    const id = setInterval(() => {
      const rest = Math.max(0, end - performance.now());
      setLeft(rest);
      if (rest === 0) clearInterval(id);
    }, 100);
    return () => clearInterval(id);
  }, [uses, wait]);
  const cooling = left > 0;
  const shuffle = () => {
    setLeft(SHUFFLE_WAITS[Math.min(uses, SHUFFLE_WAITS.length - 1)]!);
    setUses(uses + 1);
    onShuffle();
  };
  const n = Math.ceil(left / 1000);
  return (
    <button
      type="button"
      className={[s.main, y.shuffle, open ? "" : s.idle].join(" ")}
      disabled={!open || cooling}
      aria-label={cooling ? format(t.shuffleWait, { n }) : undefined}
      onClick={shuffle}
    >
      {cooling && <span className={y.fill} style={{ transform: `scaleX(${1 - left / wait})` }} />}
      <span className={y.shuffleText}>
        {strings.kelimeDizme.shuffle}
        {cooling && <b>{n}</b>}
      </span>
    </button>
  );
}

/** Kelime Yarışı masası: üstte rakiplerin durumu, ortada cevap yerleri, altta karışık harfler. */
export function KelimeYarisiBoard({ view, seats, canAct, act, settings }: BoardProps<KelimeYarisiView, KelimeYarisiMove>) {
  const letters = [...view.letters];
  const key = `${view.question}`;
  const [saved, setSaved] = useState<{ key: string; chosen: readonly number[]; order: readonly number[] }>({ key, chosen: [], order: letters.map((_, i) => i) });
  const state = saved.key === key ? saved : { key, chosen: [], order: letters.map((_, i) => i) };
  const { chosen, order } = state;
  const solving = view.stage === "solve" && view.phase === "play";
  const mine = view.found[view.me]!;
  const open = solving && canAct;
  const wrongId = view.wrong ? `${view.question}-${view.wrong.n}` : "";

  // Bütün yerler dolunca kelime kendiliğinden denenir; yanlışsa yerler kısa süre sonra boşalır.
  const [clearedFor, setClearedFor] = useState("");
  const clearing = wrongId !== "" && clearedFor !== wrongId && chosen.length === letters.length;
  useEffect(() => {
    if (!clearing) return;
    const id = setTimeout(() => {
      setClearedFor(wrongId);
      setSaved((old) => ({ ...old, chosen: [] }));
    }, 550);
    return () => clearTimeout(id);
  }, [clearing, wrongId]);

  const add = (i: number) => {
    if (!open || clearing || chosen.includes(i)) return;
    const next = [...chosen, i];
    setSaved({ ...state, chosen: next });
    if (next.length === letters.length) {
      setClearedFor(wrongId);
      act({ type: "guess", word: next.map((k) => letters[k]!).join("") });
    }
  };
  const remove = (at: number) => open && !clearing && setSaved({ ...state, chosen: chosen.filter((_, i) => i !== at) });
  const shuffle = () => {
    const next = [...order];
    for (let i = next.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [next[i], next[j]] = [next[j]!, next[i]!];
    }
    setSaved({ ...state, order: next });
  };

  const keys = useRef<(e: KeyboardEvent) => void>(() => {});
  useEffect(() => {
    keys.current = (e) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key === "Backspace") return void remove(chosen.length - 1);
      const i = letters.findIndex((ch, k) => ch === e.key.toLocaleLowerCase("tr") && !chosen.includes(k));
      if (i >= 0) add(i);
    };
  });
  useEffect(() => {
    const on = (e: KeyboardEvent) => keys.current(e);
    window.addEventListener("keydown", on);
    return () => window.removeEventListener("keydown", on);
  }, []);

  const stateOf = (seat: number) => {
    const f = view.found[seat];
    if (f) return <span className={y.done}>{format(t.foundIn, { n: seconds(f.ms) })}</span>;
    if (view.gaveUp[seat]) return <span className={y.gave}>{t.gaveUp}</span>;
    return <span className={y.gave}>{solving ? t.thinking : t.notFound}</span>;
  };
  const others = Array.from({ length: view.players - 1 }, (_, i) => (view.me + 1 + i) % view.players);
  const answer = view.answers?.[0] ?? null;
  const shown = answer !== null && !solving ? [...answer] : mine?.word ? [...mine.word] : null;
  const ranking = Array.from({ length: view.players }, (_, seat) => seat).sort((a, b) => (view.found[a]?.ms ?? Infinity) - (view.found[b]?.ms ?? Infinity));
  const still = motionScale(settings) === 0;

  let status = "";
  if (open) status = view.hint.some((h) => h !== null) ? t.hintShown : t.pick;
  else if (solving) status = t.waiting;

  return (
    <>
      <div className={y.others} data-players={view.players}>
        {others.map((seat) => (
          <Plate key={seat} view={view} seats={seats} seat={seat} score={view.scores[seat]!}>
            {stateOf(seat)}
          </Plate>
        ))}
      </div>
      <div className={y.play}>
        {solving && (canAct || !shown) ? <Clock key={key} view={view} /> : <div className={y.clockSpace} />}
        <div className={y.stage}>
          <div className={[y.slots, clearing ? y.wrong : "", shown ? y.solved : ""].join(" ")} data-still={still || undefined} style={{ ["--n" as string]: letters.length }} role="group" aria-label={shown ? upperTr(shown.join("")) : t.answer} key={`${key}-${shown ? "on" : "off"}`}>
            {letters.map((_, at) => {
              const i = chosen[at];
              const text = shown ? shown[at]! : i === undefined ? null : letters[i]!;
              if (text === null) {
                const hint = view.hint[at] ?? null;
                return (
                  <span key={at} className={y.slot} role="img" aria-label={hint ? format(t.hintAt, { n: at + 1, letter: upperTr(hint) }) : format(t.emptyAt, { n: at + 1 })}>
                    {hint && (
                      <span className={y.ghost} aria-hidden="true">
                        {upperTr(hint)}
                      </span>
                    )}
                  </span>
                );
              }
              return shown ? (
                <span key={at} className={y.tile} style={{ animationDelay: `calc(${at} * 45ms * var(--motion, 2))` }}>
                  {upperTr(text)}
                </span>
              ) : (
                <button key={at} type="button" className={y.tile} aria-label={format(t.takeBack, { letter: upperTr(text) })} onClick={() => remove(at)}>
                  {upperTr(text)}
                </button>
              );
            })}
          </div>
          {solving && open && (
            <div className={y.pool}>
              <div className={y.letters} style={{ ["--n" as string]: letters.length }} role="group" aria-label={t.letters}>
                {order.map((i) => (
                  <button key={i} type="button" data-letter={letters[i]} className={[y.tile, y.source, chosen.includes(i) ? y.used : ""].join(" ")} disabled={chosen.includes(i)} onClick={() => add(i)}>
                    {upperTr(letters[i]!)}
                  </button>
                ))}
              </div>
              <button type="button" className={y.erase} aria-label={t.erase} disabled={chosen.length === 0 || clearing} onClick={() => remove(chosen.length - 1)}>
                <BackspaceIcon size={30} />
              </button>
            </div>
          )}
          {solving && !open && (
            <p className={y.message}>
              {mine ? format(t.youFound, { n: seconds(mine.ms) }) : t.youGaveUp}
              <small>{t.waiting}</small>
            </p>
          )}
          {!solving && view.gained && (
            <>
              {view.answers!.length > 1 && <p className={y.also}>{format(t.also, { words: view.answers!.slice(1).map(upperTr).join(", ") })}</p>}
              <ol className={y.ranking}>
                {ranking.map((seat) => (
                  <li key={seat} className={seat === view.me ? y.mine : undefined}>
                    <span>{seats.names[seat]}</span>
                    <span>{view.found[seat] ? format(t.secondsOf, { n: seconds(view.found[seat]!.ms) }) : view.gaveUp[seat] ? t.gaveUp : t.notFound}</span>
                    <b>+{view.gained![seat]}</b>
                  </li>
                ))}
              </ol>
            </>
          )}
        </div>
      </div>
      <div className={s.status}>
        <MeChip view={view} seats={seats} label={seats.names[view.me]!}>
          {format(strings.scoreLine, { n: view.scores[view.me]! })}
        </MeChip>
        <ReactionSlot />
        <p className={[s.statusText, open ? s.statusMine : ""].join(" ")} role="status">
          {status}
        </p>
      </div>
      <div className={[s.actions, y.actions].join(" ")}>
        {solving ? (
          <>
            <button type="button" className={[s.small, y.pass, open ? "" : s.idle].join(" ")} disabled={!open} onClick={() => act({ type: "giveUp" })}>
              {t.giveUp}
            </button>
            <ShuffleButton key={key} open={open} onShuffle={shuffle} />
          </>
        ) : (
          <button type="button" className={[s.main, canAct ? "" : s.idle].join(" ")} disabled={!canAct} onClick={() => act({ type: "ready" })}>
            {view.question + 1 < view.rules.words ? t.next : t.results}
          </button>
        )}
      </div>
      <span className={s.srOnly}>{format(t.pointsHint, { a: YARIS_POINTS[0], b: YARIS_POINTS[1], c: YARIS_POINTS[2], d: YARIS_POINTS[3] })}</span>
    </>
  );
}
