import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import { DAYI_EVERYWHERE, feedbackStore, newsOf, useFeedback, type FeedbackOpen } from "../../feedback/store";
import type { GameStoreState } from "../../game/store";
import { useGame, useGameStore } from "../../game/useGame";
import { strings } from "../../i18n";
import type { OnlineState } from "../../online/store";
import { useOnlineStore } from "../../online/useOnline";
import type { TablesState } from "../../tables/store";
import { useTablesStore } from "../../tables/useTables";
import { activityOf } from "../../usage/watch";
import { obstaclesIn, type Box } from "../reactions/spot";
import { Dayi } from "./Dayi";
import { boxAt, chooseCorner, cornerScale, isFree, pageCorner, type CornerSpot } from "./place";
import s from "./Feedback.module.css";

const t = strings.feedback;
/** Açılışta ve haber gelince Dayı bu kadar konuşur, sonra kenara çekilir. */
const TALK_MS = 5000;
const GONE_MS = 6000;
const MEASURE_MS = 700;

/** Uygulamanın her yerinde duran Dayı (App içinde bir kez): ana ekranda konuşup kenara çekilir, öbür ekranlarda küçük ve saydam. */
export function DayiCorner() {
  const menu = useGame((st) => st.screen === "menu");
  const everywhere = useGame((st) => st.settings.dayi);
  const [gone, setGone] = useState(false);
  if (menu) return <MenuDayi />;
  if (!DAYI_EVERYWHERE || (!everywhere && !gone)) return null;
  return <SideDayi gone={gone && !everywhere} setGone={setGone} />;
}

/** Açılıştaki söz bir kez söylenir (ana ekrana her dönüşte değil). */
let greeted = false;

function MenuDayi() {
  const news = useFeedback((st) => newsOf(st.notes));
  /** Söylenen söz: açılış ("hello") ya da haberin kimliği. */
  const [said, setSaid] = useState<string | null>(greeted ? "hello" : null);
  const line = news?.id ?? "hello";
  const [hello] = useState(() => news === null && !greeted);
  const talking = news ? said !== news.id : hello && said === null;
  useEffect(() => {
    if (!talking) return;
    greeted = true;
    const id = setTimeout(() => setSaid(line), TALK_MS);
    return () => clearTimeout(id);
  }, [talking, line]);
  const title = news ? (news.status === "done" ? t.newsDone : t.newsReply) : t.title;
  return (
    <button
      type="button"
      className={s.menuDayi}
      data-talking={talking}
      data-news={news !== null}
      data-float
      onClick={() => {
        setSaid(line);
        feedbackStore.getState().show({ page: news ? "notes" : "write" });
      }}
    >
      {/* Düğmenin adı balondaki yazıdır; Dayı susunca balon görünmez ama ad kalır. */}
      <span className={s.speech}>
        <span className={s.speechInner}>
          <span className={s.speechTitle}>{title}</span>
          <span className={s.speechText}>{news ? (news.text ? `“${news.text}”` : t.voiceClip) : t.entry}</span>
        </span>
      </span>
      <span className={s.face}>
        <Dayi pose="head" size={54} />
      </span>
    </button>
  );
}

/** Dayı'ya buradan basılınca panelde hazır gelen yer. */
function whereNow(game: GameStoreState, tables: TablesState, online: OnlineState): FeedbackOpen {
  const activity = activityOf(game, tables, online);
  if (activity !== null) return { page: "write", where: activity.replace("online:", "") as NonNullable<FeedbackOpen["where"]>, atTable: true };
  if (game.screen === "section") return { page: "write", where: game.sectionId };
  if (game.screen === "settings") return { page: "write", where: game.settingsGame };
  if (game.screen === "online") return { page: "write", where: online.room?.game ?? null };
  return { page: "write", where: ["game", "gameSettings", "gameRules", "newGame"].includes(game.screen) ? game.gameId : null };
}

function SideDayi({ gone, setGone }: { gone: boolean; setGone(on: boolean): void }) {
  const game = useGameStore();
  const tables = useTablesStore();
  const online = useOnlineStore();
  const screen = useGame((st) => st.screen);
  const spot = useCornerSpot(screen);
  useEffect(() => {
    if (!gone) return;
    const id = setTimeout(() => setGone(false), GONE_MS);
    return () => clearTimeout(id);
  }, [gone, setGone]);
  if (gone)
    return (
      <div className={s.gone} role="status" data-float>
        <Dayi pose="head" size={40} />
        <span>{t.corner.gone}</span>
        <button
          type="button"
          onClick={() => {
            game.getState().updateSettings({ dayi: true });
            setGone(false);
          }}
        >
          {t.corner.undo}
        </button>
      </div>
    );
  if (spot === null) return null;
  return (
    <div className={s.corner} style={{ "--k": cornerScale(), ...(spot === "page" ? {} : { left: spot.left, top: spot.top }) } as CSSProperties} data-page={spot === "page"} data-crowded={spot !== "page" && spot.crowded} data-testid="dayi-corner" data-float>
      <button type="button" className={s.cornerFace} aria-label={t.title} onClick={() => feedbackStore.getState().show(whereNow(game.getState(), tables.getState(), online.getState()))}>
        <Dayi pose="head" size={40 * cornerScale()} />
      </button>
      <button
        type="button"
        className={s.cornerClose}
        data-small
        aria-label={t.corner.close}
        onClick={() => {
          setGone(true);
          game.getState().updateSettings({ dayi: false });
        }}
      >
        <span aria-hidden="true">×</span>
      </button>
    </div>
  );
}

/** Çentik ve ev çubuğu payı (px). */
const inset = (name: "--safe-right" | "--safe-bottom") => parseFloat(getComputedStyle(document.documentElement).getPropertyValue(name)) || 0;

const zones = (root: HTMLElement): Box[] => [...root.querySelectorAll("[data-zone], [data-board]")].map((el) => el.getBoundingClientRect()).filter((r) => r.width > 0);

function pageSpot(root: HTMLElement, vw: number, vh: number, k: number): CornerSpot | null {
  const main = root.querySelector("main");
  const found = root.querySelector<HTMLElement>("main > header");
  const header = found && getComputedStyle(found).position === "sticky" ? found : null;
  return pageCorner(header?.getBoundingClientRect() ?? null, header ? obstaclesIn(header, null) : [], main?.getBoundingClientRect() ?? null, vw, vh, k);
}

/**
 * Masada boş bir yer ölçülür; kayan sayfada başlığın sağı, orası doluysa sağ alt köşe ("page"). Yer ancak üst üste iki ölçümde doluysa
 * değişir: uçan bir kart ya da kısa bir yazı Dayı'yı zıplatmaz.
 */
function useCornerSpot(screen: string): CornerSpot | "page" | null {
  const [spot, setSpot] = useState<CornerSpot | "page" | null>(null);
  const current = useRef<CornerSpot | "page" | null>(null);
  const blocked = useRef(0);
  useLayoutEffect(() => {
    current.current = null;
    const measure = (fresh = false) => {
      const root = document.getElementById("root");
      if (!root) return;
      const [vw, vh, k] = [window.innerWidth - inset("--safe-right"), window.innerHeight - inset("--safe-bottom"), cornerScale()];
      const old = fresh ? null : current.current;
      let next: CornerSpot | "page";
      if (Math.max(root.scrollHeight, document.documentElement.scrollHeight) > window.innerHeight + 4) next = pageSpot(root, vw, vh, k) ?? "page";
      else {
        const obstacles = obstaclesIn(root, null);
        if (old !== null && old !== "page" && !old.crowded) {
          blocked.current = isFree(boxAt(old.left, old.top, k), obstacles) ? 0 : blocked.current + 1;
          if (blocked.current < 2) return;
        }
        next = chooseCorner(obstacles, zones(root), vw, vh, k);
      }
      blocked.current = 0;
      current.current = next;
      setSpot(next);
    };
    // İlk yer ekran çizilip taşlar dağıtılınca; o ana kadar görünmez.
    const first = setTimeout(() => measure(true), 350);
    const id = setInterval(() => measure(), MEASURE_MS);
    const onResize = () => measure(true);
    window.addEventListener("resize", onResize);
    return () => {
      clearTimeout(first);
      clearInterval(id);
      window.removeEventListener("resize", onResize);
    };
  }, [screen]);
  return spot;
}
