import { useEffect } from "react";
import { useCalc, useCalcStore } from "../../scorekeeper/useCalc";
import { CalcList } from "./CalcList";
import { CalcSessionScreen } from "./CalcSession";
import { CalcSetup } from "./CalcSetup";

/** Hesap tut bölümü: liste → kurulum → el girişi. */
export function Calc() {
  const store = useCalcStore();
  const loaded = useCalc((st) => st.loaded);
  const view = useCalc((st) => st.view);

  useEffect(() => {
    if (!store.getState().loaded) void store.getState().load();
  }, [store]);

  if (!loaded) return null;
  switch (view) {
    case "setup":
      return <CalcSetup />;
    case "session":
      return <CalcSessionScreen />;
    default:
      return <CalcList />;
  }
}
