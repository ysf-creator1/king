import type { Suit } from "@king/engine";
import type { ReactNode } from "react";
import type { GameId } from "../games/catalog";
import { DominoFace } from "../screens/tables/domino/DominoTile";
import { ChessPiece } from "../screens/tables/squares/pieces";
import { RED_SUITS, SuitIcon } from "./SuitIcon";
import s from "./GameEmblem.module.css";

function CardEmblem({ rank, suit }: { rank: string; suit: Suit }) {
  return (
    <span className={[s.card, RED_SUITS.has(suit) ? s.red : ""].join(" ")}>
      {rank}
      <SuitIcon suit={suit} size={22} />
    </span>
  );
}

/** Üç kişilik batak: yelpaze gibi açılmış üç as. */
function FanEmblem() {
  return (
    <span className={s.fan}>
      {(["H", "C", "S"] as const).map((suit) => (
        <CardEmblem key={suit} rank="A" suit={suit} />
      ))}
    </span>
  );
}

function TileEmblem({ number, tone }: { number: string; tone: "red" | "blue" }) {
  return (
    <span className={[s.tile, tone === "red" ? s.red : s.blue].join(" ")}>
      {number}
      <span className={s.pip} />
    </span>
  );
}

/** Tavla simgeleri: zarlar, katlama küpü, üst üste pullar. */
function BoardEmblem({ children }: { children: ReactNode }) {
  return (
    <span className={s.board}>
      <svg viewBox="0 0 48 48" width="48" height="48" focusable="false">
        {children}
      </svg>
    </span>
  );
}

const die = (x: number, y: number, pips: readonly (readonly [number, number])[]) => (
  <g transform={`translate(${x} ${y})`}>
    <rect width="20" height="20" rx="4" className={s.ivory} />
    {pips.map(([cx, cy]) => (
      <circle key={`${cx}-${cy}`} cx={cx} cy={cy} r="2.1" className={s.ink} />
    ))}
  </g>
);

function checker(y: number, dark: boolean) {
  return (
    <g key={y}>
      <circle cx="24" cy={y} r="9" className={dark ? s.ink : s.ivory} />
      <circle cx="24" cy={y} r="5.5" className={dark ? s.ringLight : s.ringDark} />
    </g>
  );
}

/** Kelime yarışları: içinde harf olan kronometre. */
function WatchEmblem({ letter }: { letter: string }) {
  return (
    <span className={s.clock}>
      <svg viewBox="0 0 48 56" width="54" height="63" focusable="false">
        <path d="M19 3h10v6H19zM38 11l5 5-4 4-5-5z" className={s.gold} />
        <circle cx="24" cy="33" r="20.500" className={s.gold} />
        <circle cx="24" cy="33" r="16.500" className={s.ivory} />
        <text x="23" y="40.500" textAnchor="middle" className={s.clockText}>
          {letter}
        </text>
        <path d="M24 16.500A16.500 16.500 0 0 1 40.500 33H36A12 12 0 0 0 24 21z" className={s.sweep} />
      </svg>
    </span>
  );
}

const EMBLEMS: Record<GameId, ReactNode> = {
  batak: <CardEmblem rank="A" suit="S" />,
  king: <CardEmblem rank="K" suit="H" />,
  pisti: <CardEmblem rank="J" suit="C" />,
  pisYedili: <CardEmblem rank="7" suit="D" />,
  papazKimde: <CardEmblem rank="K" suit="S" />,
  ucBesSekiz: <CardEmblem rank="8" suit="H" />,
  okey: <TileEmblem number="13" tone="blue" />,
  yuzBir: <TileEmblem number="101" tone="red" />,
  tavla: (
    <BoardEmblem>
      {die(3, 14, [[6, 6], [14, 14], [10, 10], [14, 6], [6, 14]])}
      {die(25, 14, [[6, 5], [14, 5], [6, 10], [14, 10], [6, 15], [14, 15]])}
    </BoardEmblem>
  ),
  turnuvaTavla: (
    <BoardEmblem>
      <rect x="9" y="9" width="30" height="30" rx="5" className={s.ivory} />
      <text x="24" y="30" textAnchor="middle" className={s.cubeText}>
        64
      </text>
    </BoardEmblem>
  ),
  kizTavlasi: <BoardEmblem>{[12, 24, 36].map((y, i) => checker(y, i % 2 === 1))}</BoardEmblem>,
  perisan: <TileEmblem number="P" tone="red" />,
  dama: (
    <BoardEmblem>
      <circle cx="24" cy="26.500" r="17" className={s.ringDarkFill} />
      <circle cx="24" cy="24" r="17" className={s.ivory} />
      <circle cx="24" cy="24" r="13" className={s.ringDark} />
      <path d="M15.500 30 14 18.500l5.500 4.500L24 15l4.500 8 5.500-4.500L32.500 30z" className={s.gold} />
    </BoardEmblem>
  ),
  satranc: (
    <span className={s.board}>
      <span className={s.chess}>
        <ChessPiece piece={2} />
      </span>
    </span>
  ),
  domino: (
    <span className={s.domino}>
      <DominoFace tile={3 * 7 + 5} />
    </span>
  ),
  kastet: (
    <span className={s.fan}>
      {["5", "6", "7"].map((n) => (
        <span key={n} className={[s.miniTile, s.red].join(" ")}>
          {n}
        </span>
      ))}
    </span>
  ),
  kelimeDizme: (
    <span className={s.letter}>
      K<small>1</small>
    </span>
  ),
  kelimeYarisi: <WatchEmblem letter="A" />,
  ucluBatak: <FanEmblem />,
  wordRace: <WatchEmblem letter="W" />,
  // yeni-oyun: simge
};

/** Oyunun küçük resmi: kart, okey taşı ya da tavla tahtası. Süs: ekran okuyucu görmez. */
export function GameEmblem({ game }: { game: GameId }) {
  return (
    <span className={s.emblem} aria-hidden="true">
      {EMBLEMS[game]}
    </span>
  );
}
