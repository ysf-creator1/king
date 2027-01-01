import { SUITS, suitOf, type CardId, type Suit } from "@king/engine";
import {
  ucBesSekizPlayable,
  UC_BES_SEKIZ_HAND,
  type UcBesSekizMove,
  type UcBesSekizView,
} from "@king/games";
import { useState } from "react";
import { CardBack } from "../../../components/CardBack";
import type { FlightHints, Phantom } from "../../../components/flight/plan";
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

/** Dipteki kart sayısı: 52 kartın 3 × 16'sı dağıtılır. */
const KITTY = 52 - 3 * UC_BES_SEKIZ_HAND;

/**
 * Kartın yolu: değişimde verilen kart verenden alana, karşılığı geri gider; koz seçilince dipteki kartlar
 * dağıtana gelir, gömülen kartlar ortaya kapalı iner.
 */
function flightsOf(view: UcBesSekizView): FlightHints {
  const last = view.events.at(-1);
  const give = last?.type === "give" ? { from: last.seat, to: Number(last.value), id: last.id } : null;
  const swap = view.lastSwap;
  const me = view.me;
  const extra: Phantom[] = [];
  if (give && give.from !== me && give.to !== me)
    extra.push({ id: `give-${give.id}-a`, from: `seat-${give.from}`, to: `seat-${give.to}`, kind: "card" }, { id: `give-${give.id}-b`, from: `seat-${give.to}`, to: `seat-${give.from}`, kind: "card", delay: 120 });
  if (last?.type === "trump" && last.seat !== me) extra.push({ id: `kitty-${last.id}`, from: "center", to: `seat-${last.seat}`, kind: "card", count: KITTY });
  // Gömme olay yazmaz: koz olayından sonra ilk kart oynanmadan oyun başladıysa kozu seçen gömmüştür.
  if (view.step === "play" && view.history.length === 0 && view.trick.length === 0 && last?.type === "trump" && last.seat !== me)
    extra.push({ id: `bury-${last.id}`, from: `seat-${last.seat}`, to: "center", kind: "card", count: KITTY });
  return {
    origin(key) {
      const card = key.slice(2);
      if (give && swap && give.to === me && card === swap.gave && swap.gave !== swap.got) return { anchor: `seat-${give.from}` };
      if (give && swap && give.from === me && card === swap.got && swap.gave !== swap.got) return { anchor: `seat-${give.to}` };
      if (last?.type === "trump" && last.seat === me && view.step === "discard") return { anchor: "center", faceDown: true };
      return null;
    },
    dest(key) {
      const card = key.slice(2);
      if (give && swap && give.from === me && card === swap.gave && swap.gave !== swap.got) return { anchor: `seat-${give.to}` };
      if (give && swap && give.to === me && card === swap.got && swap.gave !== swap.got) return { anchor: `seat-${give.from}` };
      if (view.buried.includes(card as CardId)) return { anchor: "center", faceDown: true };
      return null;
    },
    extra,
  };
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

  // Koz seçilene dek dipteki kartlar ortada kapalı durur.
  const kitty =
    view.phase === "play" && (view.step === "give" || view.step === "trump") ? (
      <div className={c.kitty} data-solid role="img" aria-label={format(t.kitty, { n: KITTY })}>
        {Array.from({ length: KITTY }, (_, i) => (
          <CardBack key={i} />
        ))}
      </div>
    ) : undefined;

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
      starter={view.dealer}
      plateLine={plateLine}
      panel={
        canAct && view.step === "trump" ? (
          <TrumpChoice view={view} act={act} />
        ) : undefined
      }
      badge={<TrumpBadge trump={view.trump} />}
      {...(kitty ? { center: kitty } : {})}
      flights={flightsOf(view)}
      {...(view.step === "play"
        ? {}
        : { illegal: () => strings.okey.notYourTurn })}
      onPlay={play}
      say={say}
    />
  );
}
