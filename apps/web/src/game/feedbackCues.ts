import { viewFor, type PlayerView, type Seat } from "@king/engine";
import type { OnlineState, OnlineStore } from "../online/store";
import { playSound, vibrate, type SoundName } from "./feedback";
import { HUMAN_SEAT } from "./session";
import type { Settings } from "./settings";
import type { GameStore, GameStoreState, ScoreFlash } from "./store";

export interface FeedbackCues {
  readonly sounds: readonly SoundName[];
  readonly vibration: readonly number[] | null;
}

const NONE: FeedbackCues = { sounds: [], vibration: null };

function viewCount(v: PlayerView): number {
  return v.trickHistory.length * 4 + v.currentTrick.plays.length;
}

function playedCount(st: GameStoreState): number {
  return st.session === null ? 0 : viewCount(viewFor(st.session.state, HUMAN_SEAT));
}

function penalizedBy(prev: ScoreFlash | null, next: ScoreFlash | null, seat: Seat): boolean {
  return next !== null && next.id !== prev?.id && next.deltas[seat] < 0;
}

function finish(settings: Pick<Settings, "sound" | "vibration">, sounds: SoundName[], buzz: number[] | null): FeedbackCues {
  return { sounds: settings.sound ? sounds : [], vibration: settings.vibration ? buzz : null };
}

function humanToAct(st: GameStoreState): boolean {
  if (st.session === null || st.heldTrick !== null || st.screen !== "table") return false;
  const s = st.session.state;
  return (s.phase === "play" && s.turn === HUMAN_SEAT) || (s.phase === "select" && s.selector === HUMAN_SEAT);
}

/**
 * Depodaki bir değişikliğin sesleri ve titreşimi (saf, test edilir). Ayarlar kapalıysa boş döner.
 * Kart düştü → "card"; el toplandı → "trick" (sana ceza yazıldıysa "penalty" + titreşim); sıra sana geldi → "turn".
 */
export function cuesFor(prev: GameStoreState, next: GameStoreState): FeedbackCues {
  const { sound, vibration } = next.settings;
  if ((!sound && !vibration) || next.session === null || next.screen !== "table") return NONE;
  const sameGame = prev.session !== null && prev.session.id === next.session.id;
  const sounds: SoundName[] = [];
  let buzz: number[] | null = null;

  if (sameGame && prev.session !== next.session && playedCount(next) > playedCount(prev)) sounds.push("card");

  if (penalizedBy(prev.flash, next.flash, HUMAN_SEAT)) {
    sounds.push("penalty");
    buzz = [40, 60, 40];
  } else if (prev.heldTrick === null && next.heldTrick !== null) {
    sounds.push("trick");
  }

  if (!humanToAct(prev) && humanToAct(next)) sounds.push("turn");

  return finish(next.settings, sounds, buzz);
}

/** Çevrimiçi masada sıra bende mi (görüş döndürülmüş: ben 0. koltuk). */
function onlineToAct(st: OnlineState): boolean {
  const g = st.game;
  if (g === null || st.heldTrick !== null || g.wait !== "turn" || !g.pending.includes(0)) return false;
  return g.view.phase === "play" || g.view.phase === "select";
}

/**
 * Çevrimiçi deponun değişikliği için aynı işaretler. Ayarlar ve hangi ekranda olunduğu oyun
 * deposundan gelir; çevrimiçi bölümde değilsek ses yok.
 */
export function onlineCuesFor(prev: OnlineState, next: OnlineState, app: Pick<GameStoreState, "settings" | "screen">): FeedbackCues {
  const { sound, vibration } = app.settings;
  if ((!sound && !vibration) || app.screen !== "online" || next.game === null) return NONE;
  const sameRoom = prev.game !== null && prev.session !== null && prev.session.code === next.session?.code;
  const sounds: SoundName[] = [];
  let buzz: number[] | null = null;

  if (sameRoom && prev.game!.view.handIndex === next.game.view.handIndex && viewCount(next.game.view) > viewCount(prev.game!.view)) sounds.push("card");

  if (penalizedBy(prev.flash, next.flash, 0)) {
    sounds.push("penalty");
    buzz = [40, 60, 40];
  } else if (prev.heldTrick === null && next.heldTrick !== null) {
    sounds.push("trick");
  }

  if (!onlineToAct(prev) && onlineToAct(next)) sounds.push("turn");

  return finish(app.settings, sounds, buzz);
}

function emit(cues: FeedbackCues): void {
  for (const name of cues.sounds) playSound(name);
  if (cues.vibration) vibrate(cues.vibration);
}

/** Uygulama deposuna bağlanır; dönen işlev bağlantıyı keser. */
export function attachFeedback(store: GameStore, online?: OnlineStore): () => void {
  const offGame = store.subscribe((next, prev) => emit(cuesFor(prev, next)));
  const offOnline = online?.subscribe((next, prev) => emit(onlineCuesFor(prev, next, store.getState())));
  return () => {
    offGame();
    offOnline?.();
  };
}
