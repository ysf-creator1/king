import { SEATS, type PlayerView } from "@king/engine";
import { useEffect, useRef } from "react";
import { ContractIcon } from "../../components/ContractIcon";
import { contractName, format, formatScore, strings } from "../../i18n";
import { HUMAN_SEAT } from "../../game/session";
import s from "./HandsTable.module.css";

const t = strings.kingHands;
const tone = (n: number) => (n < 0 ? "neg" : n > 0 ? "pos" : undefined);

/** Puan durumunun "Eller" sekmesi: her elde ne oynandı, kim seçti, kim kaç puan aldı. Süren el en altta, toplam sabit. */
export function HandsTable({ view, names }: { view: PlayerView; names: readonly string[] }) {
  const live = view.phase === "play" && view.contract !== null;
  const endRef = useRef<HTMLTableRowElement>(null);
  // Uzun oyunda son eller görünür açılır.
  useEffect(() => endRef.current?.scrollIntoView?.({ block: "nearest" }), []);
  if (view.history.length === 0 && !live) return <p className={s.empty}>{t.empty}</p>;
  const rows = [
    ...view.history.map((h) => ({ index: h.handIndex, selector: h.selector, contract: h.contract, trump: h.trump, scores: h.scores, live: false })),
    ...(live ? [{ index: view.handIndex, selector: view.selector, contract: view.contract!, trump: view.trump, scores: view.handScores, live: true }] : []),
  ];
  return (
    <table className={s.hands}>
      <thead>
        <tr>
          <th scope="col">{t.hand}</th>
          {SEATS.map((seat) => (
            <th key={seat} scope="col" data-me={seat === HUMAN_SEAT || undefined}>
              {names[seat]}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map((row, i) => (
          <tr key={row.index} ref={i === rows.length - 1 ? endRef : undefined} data-live={row.live || undefined}>
            <th scope="row">
              <i>{row.index + 1}</i>
              <ContractIcon contract={row.contract} trump={row.trump} size={26} />
              <span>
                <b>{contractName(row.contract, row.trump)}</b>
                <small>{row.live ? t.playing : format(t.by, { name: names[row.selector]! })}</small>
              </span>
            </th>
            {SEATS.map((seat) => (
              <td key={seat} data-tone={tone(row.scores[seat])}>
                {formatScore(row.scores[seat])}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
      <tfoot>
        <tr>
          <th scope="row">{strings.summary.total}</th>
          {SEATS.map((seat) => (
            <td key={seat} data-tone={tone(view.totals[seat] + (live ? view.handScores[seat] : 0))}>
              {formatScore(view.totals[seat] + (live ? view.handScores[seat] : 0))}
            </td>
          ))}
        </tr>
      </tfoot>
    </table>
  );
}
