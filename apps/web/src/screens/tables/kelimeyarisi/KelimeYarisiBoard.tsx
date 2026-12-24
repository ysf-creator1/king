import { YARIS_CROWD, YARIS_POINTS, standing, upperTr, type KelimeYarisiMove, type KelimeYarisiView, type YarisLabel } from "@king/games";
import { useEffect, useRef, useState } from "react";
import { BackspaceIcon, ChevronIcon } from "../../../components/icons";
import { Sheet } from "../../../components/Sheet";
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

const labelText = (label: YarisLabel): string => (label === "eylem" || label === "sifat" || label === "isim" ? t.kinds[label] : strings.gameFields.kelimeYarisi.categories.options[label]);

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

/** Dik telefonda ikili kelime en çok bu kadar harfle tek sıraya sığar; uzununda ikinci kelime alta iner. */
const ONE_ROW = 8;

/** Kalabalık yarışta cevap ekranında en çok bu kadar kişi (ben yoksam bir satır da ben). */
const TOP = 5;

/** Kalabalık yarış: herkesin plakası yerine benim sıram, kaç kişinin bulduğu ve öndeki üç kişi. Dokununca bütün sıralama. */
function CrowdStrip({ view, names }: { view: KelimeYarisiView; names: readonly string[] }) {
  const [open, setOpen] = useState(false);
  const order = Array.from({ length: view.players }, (_, seat) => ({ seat, rank: standing(view, seat) })).sort((a, b) => a.rank - b.rank);
  const found = view.found.filter((f) => f !== null).length;
  const started = view.scores.some((n) => n > 0);
  return (
    <>
      <button type="button" className={y.crowd} data-seat="*" aria-haspopup="dialog" onClick={() => setOpen(true)}>
        <span className={y.place}>
          <b>{started ? format(t.place, { n: order.find((o) => o.seat === view.me)!.rank + 1 }) : format(t.racers, { n: view.players })}</b>
          <span>{format(t.foundCount, { n: found, total: view.players })}</span>
        </span>
        <span className={y.leaders} aria-label={t.leaders}>
          {started &&
            order.slice(0, 3).map(({ seat, rank }) => (
              <span key={seat} className={seat === view.me ? y.leadMe : undefined}>
                <i>{rank + 1}</i>
                <span>{names[seat]}</span>
                <b>{view.scores[seat]}</b>
              </span>
            ))}
        </span>
        <ChevronIcon size={18} />
      </button>
      {open && (
        <Sheet title={t.standings} subtitle={format(t.racers, { n: view.players })} onClose={() => setOpen(false)}>
          <ol className={[y.ranking, y.full].join(" ")}>
            {order.map(({ seat, rank }) => (
              <li key={seat} className={seat === view.me ? y.mine : undefined}>
                <span>{format(t.rankRow, { n: rank + 1, name: names[seat]! })}</span>
                <span>{view.found[seat] === null ? "" : format(t.foundIn, { n: seconds(view.found[seat]!) })}</span>
                <b>{view.scores[seat]}</b>
              </li>
            ))}
          </ol>
        </Sheet>
      )}
    </>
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
  const crowd = view.players > YARIS_CROWD;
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
    const f = view.found[seat]!;
    if (f !== null) return <span className={y.done}>{format(t.foundIn, { n: seconds(f) })}</span>;
    if (view.passed.includes(seat)) return <span className={y.gave}>{t.gaveUp}</span>;
    return <span className={y.gave}>{solving ? t.thinking : t.notFound}</span>;
  };
  const others = Array.from({ length: view.players - 1 }, (_, i) => (view.me + 1 + i) % view.players);
  const answer = view.answers?.[0] ?? null;
  const shown = answer !== null && !solving ? [...answer] : view.word ? [...view.word] : null;
  const ranking = Array.from({ length: view.players }, (_, seat) => seat).sort((a, b) => (view.found[a] ?? Infinity) - (view.found[b] ?? Infinity) || a - b);
  /** Kalabalıkta ilk beş ve ben. */
  const rows = crowd ? ranking.filter((seat, i) => (i < TOP && view.found[seat] !== null) || seat === view.me) : ranking;
  const still = motionScale(settings) === 0;

  /** Yerler, kelime kelime: ikili kelimede araları açık durur. */
  const places = letters.map((_, at) => at);
  const words = view.gap > 0 ? [places.slice(0, view.gap), places.slice(view.gap)] : [places];
  const slotAt = (at: number) => {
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
  };

  let status = "";
  if (open) status = view.hint.some((h) => h !== null) ? t.hintShown : t.pick;
  else if (solving) status = t.waiting;

  return (
    <>
      <div className={y.others} data-players={Math.min(view.players, YARIS_CROWD + 1)}>
        {crowd ? (
          <CrowdStrip view={view} names={seats.names} />
        ) : (
          others.map((seat) => (
            <Plate key={seat} view={view} seats={seats} seat={seat} score={view.scores[seat]!}>
              {stateOf(seat)}
            </Plate>
          ))
        )}
      </div>
      <div className={y.play}>
        {solving && (canAct || !shown) ? <Clock key={key} view={view} /> : <div className={y.clockSpace} />}
        <div className={y.stage}>
          <p className={y.category} data-open={view.category !== null || undefined}>
            {view.category !== null && <span key={key}>{format(t.category, { name: labelText(view.category) })}</span>}
          </p>
          <div
            className={[y.slots, clearing ? y.wrong : "", shown ? y.solved : ""].join(" ")}
            data-still={still || undefined}
            data-words={words.length}
            data-long={letters.length > ONE_ROW || undefined}
            style={{ ["--n" as string]: letters.length, ["--longest" as string]: Math.max(...words.map((w) => w.length)) }}
            role="group"
            aria-label={shown ? upperTr(words.map((w) => w.map((at) => shown[at]).join("")).join(" ")) : [t.answer, view.gap > 0 ? format(t.twoWords, { a: view.gap, b: letters.length - view.gap }) : ""].filter(Boolean).join(". ")}
            key={`${key}-${shown ? "on" : "off"}`}
          >
            {words.map((places) => (
              <span key={places[0]} className={y.word}>
                {places.map(slotAt)}
              </span>
            ))}
          </div>
          {solving && open && (
            <div className={y.pool}>
              <div className={y.letters} data-many={letters.length > 9 || undefined} data-long={letters.length > ONE_ROW || undefined} style={{ ["--n" as string]: letters.length, ["--cols" as string]: letters.length <= 5 ? letters.length : Math.ceil(letters.length / 2) }} role="group" aria-label={t.letters}>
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
              {mine !== null ? format(t.youFound, { n: seconds(mine) }) : t.youGaveUp}
              <small>{t.waiting}</small>
            </p>
          )}
          {!solving && view.gained && (
            <>
              {view.answers!.length > 1 && <p className={y.also}>{format(t.also, { words: view.answers!.slice(1).map(upperTr).join(", ") })}</p>}
              <ol className={y.ranking}>
                {rows.map((seat) => (
                  <li key={seat} className={seat === view.me ? y.mine : undefined}>
                    <span>{crowd && view.found[seat] !== null ? format(t.rankRow, { n: ranking.indexOf(seat) + 1, name: seats.names[seat]! }) : seats.names[seat]}</span>
                    <span>{view.found[seat] !== null ? format(t.secondsOf, { n: seconds(view.found[seat]!) }) : view.passed.includes(seat) ? t.gaveUp : t.notFound}</span>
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
