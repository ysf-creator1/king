import type { ContractKind, Suit } from "@king/engine";
import { RED_SUITS, SuitIcon } from "./SuitIcon";
import s from "./ContractIcon.module.css";

/** Kontrat çipindeki yuvarlak simge: koz için koz rengi, cezalar için kısa işaret. */
export function ContractIcon({ contract, trump, size = 32 }: { contract: ContractKind | null; trump: Suit | null; size?: number }) {
  let content;
  let red = false;
  if (contract === "koz" && trump !== null) {
    content = <SuitIcon suit={trump} size={size * 0.56} />;
    red = RED_SUITS.has(trump);
  } else if (contract === "kupa") {
    content = <SuitIcon suit="H" size={size * 0.56} />;
    red = true;
  } else if (contract === "rifki") {
    content = (
      <span className={s.text}>
        K<SuitIcon suit="H" size={size * 0.34} />
      </span>
    );
    red = true;
  } else {
    const mark = { elAlmaz: "E", erkek: "KJ", kiz: "Q", sonIki: "2", koz: "?" } as const;
    content = <span className={s.text}>{contract === null ? "·" : mark[contract]}</span>;
  }
  return (
    <span className={[s.icon, red ? s.red : ""].join(" ")} style={{ width: size, height: size, fontSize: size * 0.42 }} aria-hidden="true">
      {content}
    </span>
  );
}
