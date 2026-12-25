import type { ReactionId } from "@king/protocol";
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type RefObject } from "react";
import { createPortal } from "react-dom";
import type { GameId } from "../../games/catalog";
import { format, strings } from "../../i18n";
import { useBackLayer } from "../../nav/layers";
import { botReaction, type Moment } from "../../reactions/bots";
import { characterByName } from "../../bots/characterNames";
import { useProgressStore } from "../../progress/useProgress";
import { GROUPS, reactionDef, reactionsOf, reactionText, stickersOf, type ReactionGroup } from "../../reactions/catalog";
import { loadPrefs, pushRecent, savePrefs, type ReactionPrefs } from "../../reactions/recent";
import s from "./Reactions.module.css";
import "./reactionArt.css";
import { MovingText } from "./MovingText";
import { bubbleSpot, buttonSize, chooseSpot, DESKTOP_QUERY, EDGE, obstaclesIn, type Spot } from "./spot";
import { Sticker } from "./Stickers";
import { track } from "../../usage/track";

const t = strings.reactions;

/** Gönderen bu kadar bekler (sunucu da sınırlar). */
export const SEND_COOLDOWN_MS = 3000;
/** Balonun ekranda kalma süresi: çıkartmanın bir sahnesi kadar (reactionArt.css); emoji daha kısa. */
const SHOW_MS = 3600;
const EMOJI_MS = 2500;
/** İki bot tepkisi arası en az. */
const BOT_GAP_MS = 6000;
/** Sıra bende bu kadar kalırsa bot "Uyuma!" diyebilir. */
export const SLOW_MS = 20_000;


export interface ReactionsProps {
  readonly rootRef: RefObject<HTMLElement | null>;
  readonly game: GameId;
  /** Kendi koltuğum. Bütün koltuklar odadaki (mutlak) düzendedir; ekrandaki plakayı `place` bulur. */
  readonly me: number;
  /** Mutlak koltuktan plakanın `data-seat` değerine (King'de göreli koltuk); yoksa aynısı. */
  readonly place?: ((seat: number) => number) | undefined;
  readonly names: readonly string[];
  /** Tepki verebilecek bot koltukları. */
  readonly bots: readonly number[];
  /** Başka bir insandan gelen tepki (çevrimiçi). */
  readonly incoming?: { readonly id: number; readonly seat: number; readonly r: ReactionId } | null;
  /** Çevrimiçi: tepkiyi odaya gönderir. */
  readonly send?: ((r: ReactionId) => void) | undefined;
  /** Masadaki son an (büyük olay, el sonu, oyun sonu): botlar buna tepki verebilir. */
  readonly moment: Moment | null;
  /** Anahtarların ortak parçası (el ve son olay): çevrimiçinde herkes aynı bot cevabını görür. */
  readonly stamp: string;
  /** Sıra bende (yavaş kalırsam bot takılır). */
  readonly myTurn: boolean;
  /** Yavaşlık takılması açık mı (yol gösterilen ilk maçlarda kapalı). */
  readonly teaseSlow: boolean;
  /** Hareket kapalı: çıkartmalar durur. */
  readonly still: boolean;
}

interface Bubble {
  readonly uid: number;
  readonly seat: number;
  readonly r: ReactionId;
}

type Panel = null | "emoji" | "phrase";
type Tab = "recent" | ReactionGroup | "emojis";

let bubbleUid = 0;

function seatEl(root: HTMLElement | null, seat: number): HTMLElement | null {
  return root?.querySelector<HTMLElement>(`[data-seat="${seat}"]`) ?? root?.querySelector<HTMLElement>('[data-seat="*"]') ?? null;
}

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

/** Masada tepkiler: kendi plakamın yanında iki küçük düğme (🙂 ve 💬), plakalardan çıkan balonlar ve bot tepkileri. */
const same = (seat: number) => seat;

export function Reactions({ rootRef, game, me, place = same, names, bots, incoming = null, send, moment, stamp, myTurn, teaseSlow, still }: ReactionsProps) {
  const progress = useProgressStore();
  const [bubbles, setBubbles] = useState<readonly Bubble[]>([]);
  const [panel, setPanel] = useState<Panel>(null);
  const [prefs, setPrefs] = useState<ReactionPrefs>(loadPrefs);
  const [cooling, setCooling] = useState(false);
  const [spot, setSpot] = useState<Spot | null>(null);
  const spotRef = useRef<Spot | null>(null);
  /** Tahtanın ayırdığı yer (`ReactionSlot`); varsa düğmeler onun içine çizilir. */
  const [slot, setSlot] = useState<HTMLElement | null>(null);
  const buttonsRef = useRef<HTMLDivElement>(null);
  const timers = useRef(new Set<ReturnType<typeof setTimeout>>());
  const seen = useRef(new Set<string>());
  const lastBot = useRef(-Infinity);
  const live = useRef({ prefs, bots, me, stamp, names });
  useLayoutEffect(() => {
    live.current = { prefs, bots, me, stamp, names };
  });
  /** Masa açılırken zaten olan an (ör. el özetine dönüş) tepki almaz. */
  const opening = useRef(moment?.key);

  const later = useCallback((fn: () => void, ms: number) => {
    const id = setTimeout(() => {
      timers.current.delete(id);
      fn();
    }, ms);
    timers.current.add(id);
  }, []);
  useEffect(() => {
    const all = timers.current;
    return () => all.forEach(clearTimeout);
  }, []);

  const show = useCallback(
    (seat: number, r: ReactionId) => {
      if (seat !== live.current.me && live.current.prefs.hide) return;
      const uid = ++bubbleUid;
      setBubbles((list) => [...list.filter((b) => b.seat !== seat), { uid, seat, r }]);
      later(() => setBubbles((list) => list.filter((b) => b.uid !== uid)), r.startsWith("e-") ? EMOJI_MS : SHOW_MS);
    },
    [later],
  );

  const react = useCallback(
    (m: Moment) => {
      if (seen.current.has(m.key)) return;
      seen.current.add(m.key);
      const out = botReaction(m, live.current.bots, (seat) => characterByName(live.current.names[seat]));
      if (out === null) return;
      const now = Date.now();
      if (now - lastBot.current < BOT_GAP_MS) return;
      lastBot.current = now + out.delay;
      later(() => show(out.seat, out.r), out.delay);
    },
    [later, show],
  );

  // Masadaki anlar.
  useEffect(() => {
    if (moment && moment.key !== opening.current) react(moment);
  }, [moment, react]);

  // Başkasından gelen tepki; botlar ara sıra cevap verir.
  const incomingId = incoming?.id ?? null;
  useEffect(() => {
    if (incoming === null) return;
    show(incoming.seat, incoming.r);
    react({ key: `reply-${incoming.seat}-${incoming.r}-${live.current.stamp}`, kind: "reply", seat: incoming.seat, r: incoming.r });
    // Yalnız yeni tepkide çalışır.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [incomingId]);

  // Sıra bende uzun kalırsam bir bot takılabilir.
  useEffect(() => {
    if (!myTurn || !teaseSlow) return;
    const key = `slow-${stamp}`;
    const id = setTimeout(() => react({ key, kind: "slow", seat: live.current.me }), SLOW_MS);
    return () => clearTimeout(id);
  }, [myTurn, teaseSlow, stamp, react]);

  // Düğmelerin yeri: tahtanın ayırdığı yer; yoksa (King) kendi plakamın çevresinde boş bir yer. Plaka yer değiştirebilir, sık bakılır.
  const layerRef = useRef<HTMLDivElement>(null);
  const measure = useCallback(() => {
    const root = rootRef.current;
    const box = [...(root?.querySelectorAll<HTMLElement>("[data-reaction-slot]") ?? [])].find((el) => getComputedStyle(el).display !== "none") ?? null;
    setSlot(box);
    const plate = box ? null : seatEl(root, place(me));
    let next: Spot | null = null;
    if (root && plate) {
      const r = plate.getBoundingClientRect();
      next = chooseSpot(r, obstaclesIn(root, layerRef.current), window.innerWidth, window.innerHeight, spotRef.current?.at ?? null, buttonSize());
    }
    spotRef.current = next;
    setSpot((old) => (old?.left === next?.left && old?.top === next?.top ? old : next));
  }, [rootRef, me, place]);
  useLayoutEffect(measure);
  useEffect(() => {
    // İlk çizimde kök öğenin ref'i henüz bağlı değildir: hemen bir daha ölç.
    measure();
    window.addEventListener("resize", measure);
    const id = setInterval(measure, 800);
    return () => {
      window.removeEventListener("resize", measure);
      clearInterval(id);
    };
  }, [measure]);

  const close = useCallback(() => setPanel(null), []);
  useBackLayer(panel !== null ? close : undefined);
  useEffect(() => {
    if (panel === null) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && close();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [panel, close]);

  const choose = (r: ReactionId) => {
    if (cooling) return;
    close();
    show(me, r);
    send?.(r);
    track("tepki", { g: game, r, cevrimici: send !== undefined });
    progress.getState().count("reacted");
    const next = { ...prefs, recent: pushRecent(prefs.recent, r) };
    setPrefs(next);
    savePrefs(next);
    setCooling(true);
    later(() => setCooling(false), SEND_COOLDOWN_MS);
    react({ key: `reply-${me}-${r}-${stamp}`, kind: "reply", seat: me, r });
  };

  const toggleHide = () => {
    const next = { ...prefs, hide: !prefs.hide };
    setPrefs(next);
    savePrefs(next);
    if (next.hide) setBubbles((list) => list.filter((b) => b.seat === me));
  };

  const buttons = (
    <div ref={buttonsRef} className={s.buttons} data-testid="reaction-buttons">
          <button
            type="button"
            className={s.button}
            aria-label={t.emojiButton}
            aria-expanded={panel === "emoji"}
            disabled={cooling}
            onClick={() => setPanel(panel === "emoji" ? null : "emoji")}
          >
            <span aria-hidden="true">🙂</span>
          </button>
          <button
            type="button"
            className={s.button}
            aria-label={t.phraseButton}
            aria-expanded={panel === "phrase"}
            disabled={cooling}
            onClick={() => setPanel(panel === "phrase" ? null : "phrase")}
          >
            <span aria-hidden="true">💬</span>
          </button>
    </div>
  );

  return (
    <div ref={layerRef} className={[s.layer, still ? `${s.still} rx-still` : ""].join(" ")}>
      {slot ? createPortal(buttons, slot) : spot && (
        <div className={s.floating} style={{ left: spot.left, top: spot.top }}>
          {buttons}
        </div>
      )}
      {panel && (slot || spot) && <ReactionPanel kind={panel} game={game} anchorRef={buttonsRef} prefs={prefs} onChoose={choose} onToggleHide={toggleHide} onClose={close} />}
      {bubbles.map((b) => (
        <ReactionBubble key={b.uid} rootRef={rootRef} bubble={b} own={b.seat === me} plate={place(b.seat)} game={game} name={names[b.seat] ?? ""} />
      ))}
    </div>
  );
}

/** Gönderenin plakasından çıkan balon: ekrana sığacak şekilde plakanın üstünde (yer yoksa altında). */
function ReactionBubble({ rootRef, bubble, own: mine, plate: plateSeat, game, name }: { rootRef: RefObject<HTMLElement | null>; bubble: Bubble; own: boolean; plate: number; game: GameId; name: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ left: number; top: number } | null>(null);
  /** Kalabalık masada ortak şeritten çıkar: kimden geldiği yazılır. */
  const [named, setNamed] = useState(false);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    // Açılış animasyonu küçükten başlar: ölçekten etkilenmeyen boy.
    const own = { width: el.offsetWidth, height: el.offsetHeight };
    const anchor = seatEl(rootRef.current, plateSeat);
    setNamed(anchor?.dataset.seat === "*");
    const plate = anchor?.getBoundingClientRect();
    const desk = mine && typeof window.matchMedia === "function" && window.matchMedia(DESKTOP_QUERY).matches;
    const held = desk ? rootRef.current?.querySelector('[data-my-hand], [data-zone="hand"]')?.getBoundingClientRect() : undefined;
    // Eli olmayan oyun (tavla, dama): sağdaki sütunun solunda kalan oyun alanının alt ortası.
    const hand = held ?? (desk ? { left: 0, right: plate && plate.left > vw * 0.6 ? plate.left : vw, top: vh - 40, bottom: vh } : undefined);
    setPos(bubbleSpot(own, plate, hand, vw, vh));
  }, [rootRef, plateSeat, mine]);
  const def = reactionDef(bubble.r);
  const text = reactionText(bubble.r, game);
  return (
    <div
      ref={ref}
      className={[s.bubble, def.kind === "phrase" ? `${s.phrase} rx-say` : s.picture, def.kind === "sticker" ? s.withCaption : ""].join(" ")}
      style={pos ? { left: pos.left, top: pos.top } : { visibility: "hidden" }}
      data-testid="reaction-bubble"
      data-float
      data-reaction={bubble.r}
    >
      <span className={s.srOnly}>{format(t.from, { name, text })}</span>
      {named && (
        <span className={s.who} aria-hidden="true">
          {name}
        </span>
      )}
      {def.kind === "phrase" ? (
        <MovingText text={text} fx={def.fx} />
      ) : def.kind === "emoji" ? (
        <span className={s.emoji} aria-hidden="true">
          {def.emoji}
        </span>
      ) : (
        <>
          <span className={s.sticker}>
            <Sticker id={bubble.r} />
          </span>
          <span className={s.caption}>
            <MovingText text={text} fx={def.fx} />
          </span>
        </>
      )}
    </div>
  );
}

/** Küçük panel (oyun görünür kalsın diye tam ekran değil): emoji/çıkartma sekmeleri ya da laf listesi. */
function ReactionPanel({
  kind,
  game,
  anchorRef,
  prefs,
  onChoose,
  onToggleHide,
  onClose,
}: {
  kind: "emoji" | "phrase";
  game: GameId;
  /** Düğmeler: panel onların üstünde (yer yoksa altında) açılır. */
  anchorRef: RefObject<HTMLElement | null>;
  prefs: ReactionPrefs;
  onChoose(r: ReactionId): void;
  onToggleHide(): void;
  onClose(): void;
}) {
  const recent = prefs.recent.filter((r) => !r.startsWith("p-"));
  const [tab, setTab] = useState<Tab>(recent.length > 0 ? "recent" : GROUPS[0]);
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ left: number; top: number } | null>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const own = el.getBoundingClientRect();
    const anchor = anchorRef.current?.getBoundingClientRect() ?? { left: vw / 2, top: vh / 2, width: 0, bottom: vh / 2 };
    const center = anchor.left + anchor.width / 2;
    const left = clamp(center - own.width / 2, EDGE, vw - own.width - EDGE);
    const above = anchor.top - own.height - 8;
    const top = above >= EDGE ? above : clamp(anchor.bottom + 8, EDGE, vh - own.height - EDGE);
    setPos((old) => (old?.left === left && old?.top === top ? old : { left, top }));
  }, [anchorRef, tab, kind]);

  const items =
    kind === "phrase" ? reactionsOf("phrase").map((r) => r.id) : tab === "recent" ? recent : (tab === "emojis" ? reactionsOf("emoji") : stickersOf(tab)).map((r) => r.id);
  const tabs: Tab[] = [...(recent.length > 0 ? (["recent"] as const) : []), ...GROUPS, "emojis"];
  const tabLabel: Record<Tab, string> = { recent: t.tabRecent, ...t.tabGroups, emojis: t.tabEmojis };

  return (
    <>
      <div className={s.backdrop} aria-hidden="true" onPointerDown={onClose} />
      <div
        ref={ref}
        className={[s.panel, "rx-still", kind === "phrase" ? s.panelPhrases : ""].join(" ")}
        style={pos ? { left: pos.left, top: pos.top } : { visibility: "hidden" }}
        role="dialog"
        aria-label={kind === "phrase" ? t.phrasesTitle : t.emojiButton}
        data-testid="reaction-panel"
      >
        {kind === "emoji" ? (
          <div className={s.tabs} role="tablist">
            {tabs.map((id) => (
              <button key={id} type="button" role="tab" aria-selected={tab === id} className={s.tab} onClick={() => setTab(id)}>
                {tabLabel[id]}
              </button>
            ))}
          </div>
        ) : (
          <p className={s.panelTitle}>{t.phrasesTitle}</p>
        )}
        <div className={kind === "phrase" ? s.phraseList : s.grid}>
          {items.map((id) => {
            const def = reactionDef(id);
            const text = reactionText(id, game);
            return (
              <button key={id} type="button" className={kind === "phrase" ? s.phraseItem : s.cell} aria-label={def.kind === "phrase" ? undefined : text} onClick={() => onChoose(id)} data-reaction={id}>
                {def.kind === "phrase" ? (
                  text
                ) : def.kind === "emoji" ? (
                  <span className={s.emojiSmall}>{def.emoji}</span>
                ) : (
                  <>
                    <Sticker id={id} />
                    <span className={s.cellCaption} aria-hidden="true">
                      {text}
                    </span>
                  </>
                )}
              </button>
            );
          })}
        </div>
        <label className={s.hide}>
          <input type="checkbox" checked={prefs.hide} onChange={onToggleHide} />
          <span>{t.hideOthers}</span>
        </label>
      </div>
    </>
  );
}
