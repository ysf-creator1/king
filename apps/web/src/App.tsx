import { useEffect } from "react";
import { useGame, useGameStore } from "./game/useGame";
import { Calc } from "./screens/calc/Calc";
import { MainMenu } from "./screens/MainMenu";
import { NewGame } from "./screens/NewGame";
import { Table } from "./screens/table/Table";
import { Training } from "./screens/Training";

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
    case "training":
      return <Training />;
    case "calc":
      return <Calc />;
    default:
      return <MainMenu />;
  }
}
