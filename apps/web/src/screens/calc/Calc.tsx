import { useEffect } from "react";
import { useBackLayer } from "../../nav/layers";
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

  // Geri tuşu önce listeye döner, sonra bölümden çıkar.
  useBackLayer(loaded && view !== "list" ? () => store.getState().openList() : undefined);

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
