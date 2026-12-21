import type { PlayerView } from "@king/engine";
import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from "react";
import { ContractIcon } from "../../components/ContractIcon";
import { HUMAN_SEAT } from "../../game/session";
import { contractName, format, strings } from "../../i18n";
import s from "./Table.module.css";

const t = strings.table;
/** Kapanış: duyuru küçülerek üstteki kontrat etiketine gider (ms). */
const EXIT_MS = 380;

/**
 * King: kontrat belli olunca ortada büyük duyuru. Simge, kontrat adı, tek satır kural ve
 * küçük yazıyla kimin seçtiği. `durationMs` sonra (ya da dokununca) üstteki etikete küçülerek kapanır.
 * Rakipler bu süre bitmeden ilk kartı atmaz (game/store.ts, sunucuda room.ts `announceMs`).
 */
export function ContractAnnounce({
  view,
  names,
  durationMs,
  targetRef,
  onDone,
}: {
  view: PlayerView;
  names: readonly string[];
  durationMs: number;
  /** Kapanırken gidilecek yer: üstteki kontrat etiketi (ilk çocuğu simgesi). */
  targetRef: RefObject<HTMLElement | null>;
  onDone(): void;
}) {
  const [leaving, setLeaving] = useState(false);
  const boxRef = useRef<HTMLDivElement>(null);
  const iconRef = useRef<HTMLSpanElement>(null);
  const done = useRef(onDone);
  useEffect(() => {
    done.current = onDone;
  });

  useEffect(() => {
    const out = setTimeout(() => setLeaving(true), Math.max(0, durationMs - EXIT_MS));
    return () => clearTimeout(out);
  }, [durationMs]);

  useEffect(() => {
    if (!leaving) return;
    const end = setTimeout(() => done.current(), EXIT_MS);
    return () => clearTimeout(end);
  }, [leaving]);

  // Kapanış yönü: simgenin ortasından etiketin simgesine.
  useLayoutEffect(() => {
    const card = boxRef.current?.firstElementChild as HTMLElement | null | undefined;
    const icon = iconRef.current?.getBoundingClientRect();
    const chip = targetRef.current;
    const target = (chip?.firstElementChild ?? chip)?.getBoundingClientRect();
    if (!leaving || !card || !icon || !target || icon.width === 0) return;
    const top = card.getBoundingClientRect().top;
    // Küçülme simgenin ortasından: simge etiketteki simgenin üstüne oturur.
    card.style.transformOrigin = `50% ${icon.top + icon.height / 2 - top}px`;
    card.style.setProperty("--to-x", `${target.left + target.width / 2 - (icon.left + icon.width / 2)}px`);
    card.style.setProperty("--to-y", `${target.top + target.height / 2 - (icon.top + icon.height / 2)}px`);
    card.style.setProperty("--to-scale", String(Math.max(0.15, target.width / icon.width)));
  }, [leaving, targetRef]);

  if (view.contract === null) return null;
  const numbers = { hand: view.handIndex + 1, total: view.totalHands };
  // Naturel düzende ceza elleri seçimsiz gelir: "seçti" yazılmaz.
  const chosen = view.rules.selectionMode === "secmeli" || view.contract === "koz";
  const by = !chosen
    ? format(t.handOf, { ...numbers, round: Math.floor(view.handIndex / 4) + 1 })
    : view.selector === HUMAN_SEAT
      ? format(t.announceYou, numbers)
      : format(t.announceBy, { ...numbers, name: names[view.selector]! });

  return (
    <div
      ref={boxRef}
      className={[s.announceBig, leaving ? s.announceLeaving : ""].join(" ")}
      role="status"
      aria-label={`${contractName(view.contract, view.trump)}. ${strings.contractShort[view.contract]}. ${by}`}
      onClick={() => setLeaving(true)}
      data-testid="contract-announce"
    >
      <div className={s.announceCard}>
        <span ref={iconRef} className={s.announceIcon}>
          <ContractIcon contract={view.contract} trump={view.trump} size={76} />
        </span>
        <span className={s.announceText}>
          <span className={s.announceTitle}>{contractName(view.contract, view.trump)}</span>
          <span className={s.announceRule}>{strings.contractShort[view.contract]}</span>
          <span className={s.announceBy}>{by}</span>
        </span>
      </div>
      <button type="button" className={s.srOnly} onClick={() => setLeaving(true)}>
        {t.announceClose}
      </button>
    </div>
  );
}
