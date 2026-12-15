import { useEffect } from "react";
import { unlockAudio } from "./game/feedback";
import { attachFeedback } from "./game/feedbackCues";
import { useGame, useGameStore } from "./game/useGame";
import { Calc } from "./screens/calc/Calc";
import { MainMenu } from "./screens/MainMenu";
import { Online } from "./screens/online/Online";
import { takeInviteCode } from "./online/config";
import { appOnlineStore } from "./online/useOnline";
import { attachLobby } from "./online/lobbyLink";
import { appLobbyStore } from "./online/useLobby";
import { InviteBanner } from "./screens/online/Presence";
import { NewGame } from "./screens/NewGame";
import { Table } from "./screens/table/Table";
import { Training } from "./screens/Training";
import { Lesson } from "./screens/learn/Lesson";
import { Lessons } from "./screens/learn/Lessons";
import { Puzzle } from "./screens/learn/Puzzle";
import { Puzzles } from "./screens/learn/Puzzles";
import { RuleEditor } from "./screens/rules/RuleEditor";
import { RuleProfiles } from "./screens/rules/RuleProfiles";
import { DeckPicker } from "./screens/settings/DeckPicker";
import { Settings } from "./screens/settings/Settings";
import { Stats } from "./screens/stats/Stats";
import { applyDeck } from "./theme/decks";
import type { Screen } from "./game/store";

export function App() {
  const store = useGameStore();
  const screen = useGame((s) => s.screen);
  const deck = useGame((s) => s.settings.deck);
  const bigIndices = useGame((s) => s.settings.bigIndices);
  const reduceMotion = useGame((s) => s.settings.reduceMotion);

  useEffect(() => {
    if (!store.getState().loaded) store.getState().init();
    // Davet bağlantısı (…/?oda=123456): doğrudan "Arkadaşlarla oyna", kod yazılı.
    const invite = takeInviteCode();
    if (invite !== null) {
      appOnlineStore().getState().setInvite(invite);
      store.getState().goTo("online");
    }
  }, [store]);

  useEffect(() => attachFeedback(store, appOnlineStore()), [store]);

  // Lobi: çevrimiçi sayısı ve oyun teklifleri (internet varken ve "Çevrimiçi görün" açıkken).
  useEffect(() => attachLobby(store, appOnlineStore(), appLobbyStore()), [store]);

  useEffect(() => {
    // Tarayıcılar sesi ancak bir dokunuştan sonra açar.
    window.addEventListener("pointerdown", unlockAudio, { once: true });
    return () => window.removeEventListener("pointerdown", unlockAudio);
  }, []);

  useEffect(() => applyDeck(deck, bigIndices), [deck, bigIndices]);

  useEffect(() => {
    document.documentElement.toggleAttribute("data-reduce-motion", reduceMotion);
  }, [reduceMotion]);

  return (
    <>
      <CurrentScreen screen={screen} />
      <InviteBanner />
    </>
  );
}

function CurrentScreen({ screen }: { screen: Screen }) {
  switch (screen) {
    case "newGame":
      return <NewGame />;
    case "table":
      return <Table />;
    case "training":
      return <Training />;
    case "calc":
      return <Calc />;
    case "settings":
      return <Settings />;
    case "decks":
      return <DeckPicker />;
    case "rules":
      return <RuleProfiles />;
    case "ruleEditor":
      return <RuleEditor />;
    case "lessons":
      return <Lessons />;
    case "lesson":
      return <Lesson />;
    case "puzzles":
      return <Puzzles />;
    case "puzzle":
      return <Puzzle />;
    case "stats":
      return <Stats />;
    case "online":
      return <Online />;
    default:
      return <MainMenu />;
  }
}
