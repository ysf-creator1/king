import { useEffect } from "react";
import { useGame, useGameStore } from "./game/useGame";
import { MainMenu } from "./screens/MainMenu";
import { NewGame } from "./screens/NewGame";
import { Table } from "./screens/table/Table";

export function App() {
  const store = useGameStore();
  const screen = useGame((s) => s.screen);

  useEffect(() => {
    if (!store.getState().loaded) store.getState().init();
  }, [store]);

  switch (screen) {
    case "newGame":
      return <NewGame />;
    case "table":
      return <Table />;
    default:
      return <MainMenu />;
  }
}
