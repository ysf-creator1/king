import { relative, type BaseView } from "@king/games";
import type { ReactNode } from "react";
import { formatTotal, strings } from "../../i18n";
import { Countdown } from "../table/Table";
import { TeaGlass } from "../../components/TeaGlass";
import { useCharacterPlate } from "../characters/CharacterCard";
import { useRatedPlate } from "../rating/Rating";
import s from "./Tables.module.css";
import type { SeatsInfo } from "./types";

export type PlatePlace = "left" | "right" | "top";

/** Rakibin ekrandaki yeri: sıradaki oyuncu sağda (iki kişide karşıda). */
export function placeOf(view: Pick<BaseView, "me" | "players">, seat: number): PlatePlace {
  const r = relative(view, seat);
  if (view.players === 2) return "top";
  if (view.players === 3) return r === 1 ? "right" : "left";
  return r === 1 ? "right" : r === 2 ? "top" : "left";
}

/** Kendi plakam yerine küçük hap (taş masaları): yalnız sayı; sıra bendeyken mavi kenar, süre varsa yanında. */
export function MeChip({ view, seats, label, children }: { view: BaseView; seats: SeatsInfo; label: string; children: ReactNode }) {
  const turn = view.turn === view.me;
  const rated = useRatedPlate(seats.names[view.me]!, seats.rated?.game, seats.rated?.of(view.me));
  return (
    <span className={[s.meChip, turn ? s.meChipTurn : ""].join(" ")} data-seat={view.me} aria-current={turn || undefined} {...rated.props}>
      {rated.badge}
      <span>
        <span className={s.srOnly}>{label} </span>
        {children}
      </span>
      {turn && <span className={s.turnTag} data-label={strings.table.yourTurn} aria-hidden="true" />}
      {seats.timer?.seats.includes(view.me) && <Countdown deadline={seats.timer.deadline} />}
    </span>
  );
}

/** Oyuncu plakası: adı, puanı, sıra çerçevesi, kalan süre ve bağlantı notu. `size`: "compact" küçük, iki satır (ad; puan ve not); "line" küçük, tek satır (yatay ekran). `yours`: sırası gelince kararı ben veriyorum ("Sıra sende"); verilmezse yalnız kendi plakamda. `starter`: eli bu oyuncu başlattı (çay bardağı). */
export function Plate({ view, seats, seat, score, size, yours = seat === view.me, starter = false, children }: { view: BaseView; seats: SeatsInfo; seat: number; score?: ReactNode; size?: "compact" | "line"; yours?: boolean; starter?: boolean; children?: ReactNode }) {
  const name = seats.names[seat]!;
  const note = seats.note(seat);
  const turn = view.turn === seat;
  const character = useCharacterPlate(seat === view.me ? null : seats.character?.(seat));
  const rated = useRatedPlate(name, seats.rated?.game, seats.rated?.of(seat));
  return (
    <div className={[s.plate, turn ? s.plateTurn : "", size === "compact" ? s.plateCompact : size === "line" ? s.plateLine : ""].join(" ")} data-seat={seat} data-starter={starter || undefined} aria-current={turn || undefined} {...character.props} {...rated.props}>
      {rated.badge}
      <span className={s.avatar} aria-hidden="true">
        {name.charAt(0)}
      </span>
      <span className={s.plateText}>
        <span className={s.plateName}>{name}</span>
        {score !== undefined && <span className={s.plateScore}>{typeof score === "number" ? formatTotal(score) : score}</span>}
        {children}
        {turn && yours && <span className={s.turnTag} data-label={strings.table.yourTurn} aria-hidden="true" />}
        {note && <span className={s.plateNote}>{note}</span>}
      </span>
      {seats.timer?.seats.includes(seat) && <Countdown deadline={seats.timer.deadline} />}
      {starter && <TeaGlass />}
      {character.sheet}
    </div>
  );
}
