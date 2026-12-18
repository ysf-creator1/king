import { SUITS, suitOf, type CardId, type Suit } from "@king/engine";
import {
  ucBesSekizPlayable,
  UC_BES_SEKIZ_HAND,
  type UcBesSekizMove,
  type UcBesSekizView,
} from "@king/games";
import { useState } from "react";
import { cardName, format, strings } from "../../../i18n";
import { CardTable, TrumpBadge } from "../cards/CardTable";
import { ChoiceBox, SuitChoices } from "../cards/Choices";
import c from "../cards/Cards.module.css";
import s from "../Tables.module.css";
import type { BoardProps } from "../types";

const t = strings.ucBesSekiz;

function TrumpChoice({
  view,
  act,
}: {
  view: UcBesSekizView;
  act(move: UcBesSekizMove): void;
}) {
  const count = (suit: Suit) =>
    view.hand.filter((card) => suitOf(card) === suit).length;
  const [suit, setSuit] = useState<Suit>(() =>
    SUITS.reduce((a, b) => (count(b) > count(a) ? b : a)),
  );
  return (
    <ChoiceBox title={strings.batak.chooseTrump}>
      <SuitChoices
        label={strings.batak.chooseTrump}
        hand={view.hand}
        value={suit}
        onChange={setSuit}
      />
      <div className={c.buttons}>
        <button
          type="button"
          className={s.main}
          onClick={() => act({ type: "trump", suit })}
        >
          {format(strings.batak.trumpIs, { suit: strings.suits[suit] })}
        </button>
      </div>
    </ChoiceBox>
  );
}

/** Son değişim (yalnız iki tarafına): ne verildi, ne geldi. */
function swapText(view: UcBesSekizView, names: readonly string[]): string {
  const swap = view.lastSwap;
  if (
    !swap ||
    swap.gave === null ||
    swap.got === null ||
    (view.step !== "give" && view.step !== "trump")
  )
    return "";
  const same = swap.gave === swap.got;
  if (swap.from === view.me)
    return format(same ? t.gaveBack : t.gave, {
      card: cardName(swap.gave),
      got: cardName(swap.got),
      name: names[swap.to]!,
    });
  return format(same ? t.gotBack : t.got, {
    card: cardName(swap.gave),
    got: cardName(swap.got),
    name: names[swap.from]!,
  });
}

/** 3-5-8 masası: (değişim), koz, gömme, sonra 16 el. */
export function UcBesSekizBoard({
  view,
  seats,
  canAct,
  act,
  settings,
  say,
}: BoardProps<UcBesSekizView, UcBesSekizMove>) {
  const names = seats.names;
  const plateLine = (seat: number) =>
    format(t.tricksOf, { n: view.tricks[seat]!, of: view.targets[seat]! });
  const name = view.turn === null ? "" : names[view.turn]!;
  const swap = view.exchanges[0];
  let status = "";
  if (canAct) {
    if (view.step === "give")
      status = format(t.yourGive, {
        name: names[swap!.to]!,
        n: view.exchanges.filter((e) => e.from === view.me).length,
      });
    else if (view.step === "trump") status = t.yourTrump;
    else if (view.step === "discard") status = t.yourDiscard;
    else
      status =
        view.trick.length === 0 ? strings.batak.lead : strings.table.yourTurn;
  } else if (view.phase === "play" && view.turn !== null) {
    if (view.step === "give")
      status = format(t.giving, {
        name,
        to: swap!.to === view.me ? t.toYou : names[swap!.to]!,
      });
    else if (view.step === "trump")
      status = format(strings.batak.choosing, { name });
    else if (view.step === "discard") status = format(t.discarding, { name });
    else status = format(strings.tables.playing, { name });
  }
  const news = swapText(view, names);
  if (news) status = status ? `${news}. ${status}` : news;

  // Gömme: kartlar tek dokunuşla seçilip bırakılır, "Göm" hepsini birden gömer (geri alınabilsin).
  const burying = canAct && view.step === "discard";
  const need = view.hand.length - UC_BES_SEKIZ_HAND;
  const [marked, setMarked] = useState<readonly CardId[]>([]);
  const chosen = burying ? marked.filter((card) => view.hand.includes(card)) : [];
  const bury = () => {
    setMarked([]);
    for (const card of chosen) act({ type: "discard", card });
  };

  const play = (card: CardId) => {
    if (view.step === "give") act({ type: "give", card });
    else if (burying)
      setMarked(chosen.includes(card) ? chosen.filter((x) => x !== card) : chosen.length < need ? [...chosen, card] : chosen);
    else act({ type: "play", card });
  };
  return (
    <CardTable
      view={view}
      seats={seats}
      settings={settings}
      hand={view.hand}
      trick={view.trick}
      history={view.history}
      trump={view.trump}
      legal={canAct ? ucBesSekizPlayable(view) : []}
      status={status}
      {...(view.step === "give" ? { tapAgain: t.tapAgainGive } : {})}
      {...(burying ? { marked: chosen } : {})}
      actions={
        burying ? (
          <button type="button" className={s.main} disabled={chosen.length !== need} onClick={bury}>
            {format(t.bury, { n: chosen.length, of: need })}
          </button>
        ) : undefined
      }
      mine={canAct}
      plateLine={plateLine}
      panel={
        canAct && view.step === "trump" ? (
          <TrumpChoice view={view} act={act} />
        ) : undefined
      }
      badge={<TrumpBadge trump={view.trump} />}
      {...(view.step === "play"
        ? {}
        : { illegal: () => strings.okey.notYourTurn })}
      onPlay={play}
      say={say}
    />
  );
}
