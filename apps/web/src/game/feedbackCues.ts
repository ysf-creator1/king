import { viewFor } from "@king/engine";
import { playSound, vibrate, type SoundName } from "./feedback";
import { HUMAN_SEAT } from "./session";
import type { GameStore, GameStoreState } from "./store";

export interface FeedbackCues {
  readonly sounds: readonly SoundName[];
  readonly vibration: readonly number[] | null;
}

const NONE: FeedbackCues = { sounds: [], vibration: null };

function playedCount(st: GameStoreState): number {
  if (st.session === null) return 0;
  const v = viewFor(st.session.state, HUMAN_SEAT);
  return v.trickHistory.length * 4 + v.currentTrick.plays.length;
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

  const penalized = next.flash !== null && next.flash.id !== prev.flash?.id && next.flash.deltas[HUMAN_SEAT] < 0;
  if (penalized) {
    sounds.push("penalty");
    buzz = [40, 60, 40];
  } else if (prev.heldTrick === null && next.heldTrick !== null) {
    sounds.push("trick");
  }

  if (!humanToAct(prev) && humanToAct(next)) sounds.push("turn");

  return { sounds: sound ? sounds : [], vibration: vibration ? buzz : null };
}

/** Uygulama deposuna bağlanır; dönen işlev bağlantıyı keser. */
export function attachFeedback(store: GameStore): () => void {
  return store.subscribe((next, prev) => {
    const cues = cuesFor(prev, next);
    for (const name of cues.sounds) playSound(name);
    if (cues.vibration) vibrate(cues.vibration);
  });
}
