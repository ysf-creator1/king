import { partnerOf, type BatakView, type BaseView, type PistiView, type PisYediliView, type TavlaView, type ModuleId, type OkeyView, type YuzBirView } from "@king/games";
import type { ComponentType } from "react";
import { format, strings } from "../../i18n";
import { BatakBoard } from "./batak/BatakBoard";
import { TavlaBoard } from "./tavla/TavlaBoard";
import { PistiBoard } from "./pisti/PistiBoard";
import { PisYediliBoard } from "./pisyedili/PisYediliBoard";
import { OkeyBoard, OkeyRevealView } from "./okey/OkeyBoard";
import { YuzBirBoard } from "./yuzbir/YuzBirBoard";
import type { BoardProps } from "./types";

/** Bir oyunun ekranı: tahtası ve ortak çerçevenin ihtiyaç duyduğu birkaç metin. */
export interface GameUi {
  readonly Board: ComponentType<BoardProps>;
  /** Üst çubukta oyun adının altı. */
  subtitle(view: BaseView): string;
  /** El özetinde puan tablosunun üstünde gösterilen (örn. bitenin perleri). */
  readonly Reveal?: ComponentType<{ readonly view: BaseView; readonly names: readonly string[] }>;
  /** Özetteki son sütun (varsayılan "Toplam"). */
  readonly totalLabel?: string;
  scoreText?(view: BaseView, seat: number): string;
  /** Az puan iyi mi (101). */
  readonly lowWins?: boolean;
}

/** Tahtalar kendi görüş türüyle yazılır; kayıt ortak türle tutulur (görüş o oyunun modülünden gelir). */
const ui = <V extends BaseView>(entry: {
  Board: ComponentType<BoardProps<V, never>>;
  subtitle(view: V): string;
  Reveal?: ComponentType<{ readonly view: V; readonly names: readonly string[] }>;
  totalLabel?: string;
  scoreText?(view: V, seat: number): string;
  lowWins?: boolean;
}): GameUi => entry as unknown as GameUi;

const t = strings.tables;

export const GAME_UI: Readonly<Record<ModuleId, GameUi>> = {
  okey: ui<OkeyView>({
    Board: OkeyBoard,
    subtitle: (view) => format(t.round, { n: view.round + 1 }),
    Reveal: OkeyRevealView,
    totalLabel: strings.okey.left,
  }),
  yuzBir: ui<YuzBirView>({
    Board: YuzBirBoard,
    subtitle: (view) => format(t.roundOf, { n: view.round + 1, total: view.rules.rounds }),
    scoreText: (view, seat) => (view.rules.partners ? format(strings.yuzBir.teamScore, { n: view.scores[seat]!, team: view.scores[seat]! + view.scores[partnerOf(seat)]! }) : String(view.scores[seat])),
    lowWins: true,
  }),
  tavla: ui<TavlaView>({
    Board: TavlaBoard,
    subtitle: (view) => format(strings.tavla.matchOf, { n: view.rules.matchTo, game: view.round + 1 }),
    totalLabel: strings.tavla.matchScore,
  }),
  pisti: ui<PistiView>({
    Board: PistiBoard,
    subtitle: (view) => format(strings.pisti.subtitle, { n: view.round + 1, target: view.rules.target }),
  }),
  pisYedili: ui<PisYediliView>({
    Board: PisYediliBoard,
    subtitle: (view) => format(strings.pisti.subtitle, { n: view.round + 1, target: view.rules.target }),
    lowWins: true,
  }),
  batak: ui<BatakView>({
    Board: BatakBoard,
    subtitle: (view) => format(t.roundOf, { n: view.round + 1, total: view.rules.rounds }),
  }),
};
