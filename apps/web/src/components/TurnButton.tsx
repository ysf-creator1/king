import { useState } from "react";
import { createPortal } from "react-dom";
import { canTurn, turnBack, turnToLandscape, useTurned } from "../game/turnScreen";
import { useLandscape } from "../game/useLandscape";
import { strings } from "../i18n";
import ts from "../screens/table/Table.module.css";
import { TurnIcon } from "./icons";
import { Sheet } from "./Sheet";

const t = strings.turn;

/** Masanın üst çubuğunda: ekranı yan çevirir, bir daha basınca geri. Telefon zaten yan tutuluyorsa çıkmaz. */
export function TurnButton({ className }: { className?: string }) {
  const landscape = useLandscape();
  const turned = useTurned();
  const [able] = useState(canTurn);
  const [help, setHelp] = useState(false);
  if (!able || (landscape && !turned)) return null;
  const press = () => {
    if (turned) turnBack();
    else void turnToLandscape().then((ok) => setHelp(!ok));
  };
  return (
    <>
      <button type="button" className={className} aria-label={turned ? t.back : t.turn} onClick={press}>
        <TurnIcon size={20} />
      </button>
      {help &&
        createPortal(
          <Sheet title={t.failed} onClose={() => setHelp(false)}>
            <p className={ts.sheetText}>{t.help}</p>
          </Sheet>,
          document.getElementById("root") ?? document.body,
        )}
    </>
  );
}
