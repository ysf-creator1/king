import { useEffect } from "react";
import { ProgressRecorder } from "./progress/useProgress";
import { ProgressToast } from "./screens/progress/ProgressSheet";
import { useCardScaleVar } from "./game/cardScale";
import { unlockAudio } from "./game/feedback";
import { attachFeedback } from "./game/feedbackCues";
import { turnBack, watchFullscreen } from "./game/turnScreen";
import { attachUnfinishedCleanup } from "./game/unfinished";
import { useGame, useGameStore } from "./game/useGame";
import { useTablesStore } from "./tables/useTables";
import { Calc } from "./screens/calc/Calc";
import { attachFeedbackSync } from "./feedback/sync";
import { DayiCorner } from "./screens/feedback/DayiCorner";
import { FeedbackLayer } from "./screens/feedback/FeedbackSheet";
import { MainMenu } from "./screens/MainMenu";
import { GamePage } from "./screens/games/GamePage";
import { SectionScreen } from "./screens/games/SectionScreen";
import { Online } from "./screens/online/Online";
import { appNav } from "./nav/appNav";
import { attachHistory } from "./nav/history";
import { layerCount, subscribeLayers } from "./nav/layers";
import { attachUpdates, browserServiceWorker } from "./pwa/update";
import { takeInviteCode } from "./online/config";
import { GAME_IDS, type GameId } from "./games/catalog";
import { appOnlineStore } from "./online/useOnline";
import { attachLobby } from "./online/lobbyLink";
import { appLobbyStore } from "./online/useLobby";
import { InviteBanner } from "./screens/online/Presence";
import { NewGame } from "./screens/NewGame";
import { GameRules } from "./screens/tables/GameRules";
import { GameSettings } from "./screens/tables/GameSettings";
import { PlayScreen } from "./screens/tables/PlayScreen";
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
import { motionScale } from "./game/motion";
import { applyDeck } from "./theme/decks";
import type { Screen } from "./game/store";

export function App() {
  useCardScaleVar();
  const store = useGameStore();
  const tables = useTablesStore();
  const screen = useGame((s) => s.screen);
  const deck = useGame((s) => s.settings.deck);
  const bigIndices = useGame((s) => s.settings.bigIndices);
  const reduceMotion = useGame((s) => s.settings.reduceMotion);
  const tileShapes = useGame((s) => s.settings.tileShapes);
  const textSize = useGame((s) => s.settings.textSize);
  const cardSize = useGame((s) => s.settings.cardSize);

  useEffect(() => {
    if (!store.getState().loaded) store.getState().init();
    // Davet bağlantısı (…/?oda=123456): doğrudan "Arkadaşlarla oyna", kod yazılı.
    const invite = takeInviteCode();
    if (invite !== null) {
      appOnlineStore().getState().setInvite(invite.code);
      // Odanın oyunu: oyun adları ve "Oda kur" seçimi buna göre (bilinmiyorsa King kalır).
      if (invite.game !== null && (GAME_IDS as readonly string[]).includes(invite.game)) store.setState({ gameId: invite.game as GameId });
      store.getState().goTo("online");
    }
  }, [store]);

  // Süresi dolan yarım oyunlar silinir (açılışta depolar kendileri ayıklar).
  useEffect(() => attachUnfinishedCleanup(store, tables), [store, tables]);

  // Telefonun geri tuşu bir önceki ekrana döner.
  useEffect(() => attachHistory(appNav(store, appOnlineStore())), [store]);

  // Yeni sürüm yalnız ana ekranda boştayken yüklenir.
  useEffect(() => {
    const worker = browserServiceWorker();
    if (worker === null) return;
    const lobby = appLobbyStore();
    return attachUpdates({
      ...worker,
      isIdle: () => store.getState().screen === "menu" && layerCount() === 0 && lobby.getState().incoming.length === 0,
      subscribe: (listener) => {
        const off = [store.subscribe(listener), subscribeLayers(listener), lobby.subscribe(listener)];
        return () => off.forEach((f) => f());
      },
    });
  }, [store]);

  useEffect(() => attachFeedback(store, appOnlineStore()), [store]);

  // Lobi: çevrimiçi sayısı ve oyun teklifleri (internet varken ve "Çevrimiçi görün" açıkken).
  useEffect(() => attachLobby(store, appOnlineStore(), appLobbyStore()), [store]);

  // "Dayı'ya söyle": bekleyen notlar gider, cevapları gelir (hiç not yoksa ağa çıkılmaz).
  useEffect(() => attachFeedbackSync(), []);

  // Düğmeyle yan çevrilen ekran masadan çıkınca telefona bırakılır (masadan açılan Ayarlar ve Kurallar'da yan kalır).
  useEffect(() => {
    const online = appOnlineStore();
    const look = () => {
      const now = store.getState().screen;
      if (now === "menu" || now === "section" || now === "game" || (now === "online" && online.getState().room?.phase !== "playing")) turnBack();
    };
    const off = [watchFullscreen(), store.subscribe(look), online.subscribe(look)];
    return () => off.forEach((f) => f());
  }, [store]);

  useEffect(() => {
    // Tarayıcılar sesi ancak bir dokunuştan sonra açar.
    window.addEventListener("pointerdown", unlockAudio, { once: true });
    return () => window.removeEventListener("pointerdown", unlockAudio);
  }, []);

  useEffect(() => applyDeck(deck, bigIndices), [deck, bigIndices]);

  useEffect(() => {
    document.documentElement.toggleAttribute("data-reduce-motion", reduceMotion);
  }, [reduceMotion]);

  useEffect(() => {
    document.documentElement.toggleAttribute("data-tile-shapes", tileShapes);
  }, [tileShapes]);

  // Hareket hızı: CSS'teki süreler `--motion` katıyla çarpılır (game/motion.ts).
  const speed = useGame((s) => s.settings.speed);
  const animSpeed = useGame((s) => s.settings.animSpeed);
  useEffect(() => {
    document.documentElement.style.setProperty("--motion", String(motionScale({ speed, animSpeed, reduceMotion })));
  }, [speed, animSpeed, reduceMotion]);

  useEffect(() => {
    document.documentElement.dataset.text = textSize;
  }, [textSize]);

  useEffect(() => {
    document.documentElement.dataset.cards = cardSize;
  }, [cardSize]);

  return (
    <>
      <CurrentScreen screen={screen} />
      <InviteBanner />
      <ProgressRecorder />
      <ProgressToast />
      <DayiCorner />
      <FeedbackLayer />
    </>
  );
}

function CurrentScreen({ screen }: { screen: Screen }) {
  switch (screen) {
    case "section":
      return <SectionScreen />;
    case "game":
      return <GamePage />;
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
    case "play":
      return <PlayScreen />;
    case "gameSettings":
      return <GameSettings />;
    case "gameRules":
      return <GameRules />;
    case "online":
      return <Online />;
    default:
      return <MainMenu />;
  }
}
