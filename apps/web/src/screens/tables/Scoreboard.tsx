import type { BaseView, ModuleId } from "@king/games";
import { useEffect, useRef, useState, type CSSProperties, type ReactNode, type RefObject } from "react";
import { createPortal } from "react-dom";
import { format, formatTotal, strings } from "../../i18n";
import { useBackLayer } from "../../nav/layers";
import { moduleOf } from "../../tables/store";
import s from "./Scoreboard.module.css";

const t = strings.podium;

/** Bir basamakta duran: tek oyuncu ya da eşli oyunda takım. */
interface Standing {
  readonly seats: readonly number[];
  readonly score: number;
  /** 1'den; eşit puan aynı sırayı paylaşır. */
  readonly place: number;
}

/** Eşlerin puanı ayrı yazılıp toplanan oyunlar; öbür eşli oyunlarda iki eşin puanı zaten aynıdır. */
const SUMMED: ReadonlySet<ModuleId> = new Set(["yuzBir", "perisan", "kastet"]);

export function standingsOf(game: ModuleId, view: BaseView, lowWins: boolean): Standing[] {
  const teams = moduleOf(game).partnered?.(view.rules as never, view.players) ?? false;
  const groups = teams ? [[0, 2], [1, 3]] : Array.from({ length: view.players }, (_, seat) => [seat]);
  return ranked(groups.map((seats) => ({ seats, score: seats.slice(0, SUMMED.has(game) ? 2 : 1).reduce((sum, seat) => sum + view.scores[seat]!, 0) })), view.me, lowWins);
}

/** Puana göre sıralar; eşitlikte ben önce yazılırım. */
export function ranked(rows: readonly Omit<Standing, "place">[], me: number, lowWins = false): Standing[] {
  const better = (a: number, b: number) => (lowWins ? a < b : a > b);
  return rows
    .map((row) => ({ ...row, place: 1 + rows.filter((other) => better(other.score, row.score)).length }))
    .sort((a, b) => a.place - b.place || Number(b.seats.includes(me)) - Number(a.seats.includes(me)));
}

/** Skor tablosu bu oyunda anlamlı mı: tek oyunluk maçta puan ancak sonda yazılır; kelime yarışlarının kendi sıralaması var. */
export function hasScoreboard(game: ModuleId, view: BaseView): boolean {
  const rules = view.rules as { readonly games?: number; readonly matchTo?: number };
  return game !== "kelimeYarisi" && game !== "wordRace" && rules.games !== 1 && rules.matchTo !== 1;
}

/** Masası hep dolu oyunlar: açık tablo hiç denenmez (kullanıcı kararı, 25.12.2026). */
export const ICON_ONLY: ReadonlySet<ModuleId> = new Set(["yuzBir"]);

/** Kürsüdeki yerler: birinci ortada ve en yüksekte, ikinci solda, üçüncü sağda, dördüncü yerde. */
const SPOTS = ["first", "second", "third", "fourth"] as const;

/**
 * Açık tablonun örtmemesi gerekenler: oyuncu kutuları, kartlar, taşlar, düğmeler, oyun tahtası, başlık.
 * Bunların dışında kalan yazı ve simgeler (koz, torba, köşedeki ad) `data-solid` ile işaretlenir; e2e/scoreboard.spec.ts denetler.
 */
const OCCUPIED = 'button, h1, header p, [data-testid="penalty-counter"], [data-seat], [data-anchor^="seat-"], [data-anchor^="hand-"], [data-anchor^="hand-"] > *, [data-fly], [data-fan], [data-solid]';
/** Geçici şeyler (açılan pencere, tepki balonu ve paneli) yer kaplamış sayılmaz; tepki düğmeleri kalıcıdır. */
const PASSING = '[role="dialog"], [data-testid^="reaction"]:not([data-testid="reaction-buttons"]), [data-scoreboard]';
const GAP = 4;
const CHECK_MS = 700;
/**
 * Tablo köşeden en çok bu kadar aşağı kayar (ekran boyunun payı): dik ekranda soldaki oyuncunun altı da boştur.
 * Geniş ekranda önce iki köşeye bakılır; ikisi de doluysa yan sütunda rakiplerin altına iner.
 */
const SLIDE = { tall: [0.56], wide: [0.08, 0.2] };
/** Kürsüden tabloya dönüş: yer bu kadar ölçüm üst üste boşsa. Her dönüşten sonra bekleme iki katına çıkar (gidip gelmesin). */
const RETURN_CHECKS = 4;
const RETURN_WAIT_MS = 4_000;

type Size = { readonly offsetWidth: number; readonly offsetHeight: number };
type Spot = { readonly left: number; readonly top: number };

/** Tablonun sığdığı yer: eskisi hâlâ boşsa o; değilse soldan, sonra sağdan yukarıdan aşağı. Yatay telefonda ya da yer yoksa null. */
function freeSpot(root: HTMLElement, box: Size, current: Spot | null | undefined): Spot | null {
  if (innerWidth > innerHeight && innerHeight <= 560) return null;
  const area = root.getBoundingClientRect();
  const { offsetWidth: width, offsetHeight: height } = box;
  const taken = [...root.querySelectorAll(OCCUPIED)].filter((el) => !el.closest(PASSING)).map((el) => el.getBoundingClientRect());
  const wide = innerWidth > innerHeight;
  const bar = root.querySelector("[data-exit]")?.getBoundingClientRect();
  const top = wide ? area.top + 10 : Math.max(area.top + 10, (bar?.bottom ?? 0) + 8);
  const fits = ({ left, top }: Spot) => taken.every((r) => r.width === 0 || r.right + GAP <= left || r.left - GAP >= left + width || r.bottom + GAP <= top || r.top - GAP >= top + height);
  if (current && fits(current)) return current;
  for (const slide of wide ? SLIDE.wide : SLIDE.tall)
    for (const left of [area.left + 10, area.right - width - 10]) for (let y = top; y <= top + area.height * slide; y += 6) if (fits({ left, top: y })) return { left, top: y };
  return null;
}

/** Puan durumunun ikinci sekmesi (King: her elde ne oynandı, kim ne aldı). */
export interface ScoreDetail {
  readonly label: string;
  readonly content: ReactNode;
}

/**
 * Masadaki skor tablosu. Yer varsa köşede açık durur (kim önde, kaç puan); hiçbir şeyin üstüne binmez.
 * Yer yoksa ya da telefon yataysa üst çubukta canlı kürsü olur: sıra değişince oyuncular basamak değiştirir.
 * İkisine de dokununca masanın üstünde yarı saydam puan durumu açılır, bir daha dokununca kapanır.
 */
export function Scoreboard({ rows, me, names, rootRef, iconOnly = false, detail }: { rows: readonly Standing[]; me: number; names: readonly string[]; rootRef: RefObject<HTMLElement | null>; iconOnly?: boolean; detail?: ScoreDetail }) {
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<"now" | "detail">("now");
  const boxRef = useRef<HTMLButtonElement>(null);
  /** null: tablo sığmıyor (kürsü); undefined: daha ölçülmedi. */
  const [spot, setSpot] = useState<Spot | null | undefined>(iconOnly ? null : undefined);
  const close = () => setOpen(false);
  useBackLayer(open ? close : undefined);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    addEventListener("keydown", onKey);
    return () => removeEventListener("keydown", onKey);
  }, [open]);

  // Masa dolunca tablo kürsüye döner; yer yeniden açılınca geri gelir (oyuncu notu, 31.12.2026: "bir süre sonra kayboldu").
  useEffect(() => {
    if (iconOnly) return;
    let misses = 0;
    /** Kürsüye dönerkenki tablo boyu: yer açıldı mı diye bununla bakılır. */
    let away: { readonly size: string; readonly box: Size; readonly until: number } | null = null;
    let wait = RETURN_WAIT_MS;
    let hits = 0;
    let current: Spot | null = null;
    let measured = "";
    const check = () => {
      const root = rootRef.current;
      const box = boxRef.current;
      const size = `${innerWidth}x${innerHeight}`;
      if (!root) return;
      if (away) {
        if (away.size === size) {
          hits = Date.now() >= away.until && freeSpot(root, away.box, null) ? hits + 1 : 0;
          if (hits < RETURN_CHECKS) return;
          wait *= 2;
        } else wait = RETURN_WAIT_MS;
        away = null;
        hits = 0;
        current = null;
      }
      if (!box) return setSpot(undefined);
      if (measured !== size) current = null;
      measured = size;
      const found = freeSpot(root, box, current);
      if (found && found === current) misses = 0;
      // Uçan kart gibi geçici çakışma sayılmaz: tablo ancak iki ölçüm üst üste sığmazsa yer değiştirir.
      else if (++misses > 1 || (found && current === null)) {
        misses = 0;
        current = found;
        if (!found) away = { size, box: { offsetWidth: box.offsetWidth, offsetHeight: box.offsetHeight }, until: Date.now() + wait };
        setSpot(found);
      }
    };
    const first = setTimeout(check, 60);
    const id = setInterval(check, CHECK_MS);
    return () => {
      clearTimeout(first);
      clearInterval(id);
    };
  }, [iconOnly, rootRef]);

  const started = rows.some((row) => row.score !== rows[0]!.score);
  const letter = (row: Standing) => names[row.seats[0]!]!.slice(0, 1).toLocaleUpperCase("tr");
  const nameOf = (row: Standing) => row.seats.map((seat) => names[seat]).join(" + ");
  const isMe = (row: Standing) => row.seats.includes(me) || undefined;
  const spoken = `${t.open}: ${rows.map((row) => `${nameOf(row)} ${formatTotal(row.score)}`).join(", ")}`;
  // aria-label değil: görünen yazıyla ad ayrışınca sesle kumanda düğmeyi bulamaz.
  const label = <span className={s.spoken}>{spoken}</span>;
  return (
    <>
      {spot === null ? (
        <button type="button" className={s.mini} data-scoreboard="icon" aria-expanded={open} onClick={() => setOpen(true)}>
          {label}
          <span className={s.steps} aria-hidden="true">
            <i data-spot="second" />
            <i data-spot="first" />
            {rows.length > 2 && <i data-spot="third" />}
          </span>
          {started &&
            rows
              .slice(0, 3)
              .map((row, i) => ({ row, at: SPOTS[i]! }))
              .sort((a, b) => a.row.seats[0]! - b.row.seats[0]!)
              .map(({ row, at }) => (
                <span key={row.seats[0]} className={s.dot} data-spot={at} data-me={isMe(row)} aria-hidden="true">
                  {letter(row)}
                </span>
              ))}
        </button>
      ) : (
        createPortal(
          <button ref={boxRef} type="button" className={s.table} data-scoreboard="table" style={spot ?? { visibility: "hidden" }} aria-expanded={open} onClick={() => setOpen(true)}>
            {label}
            {rows.map((row) => (
              <span key={row.seats[0]} className={s.line} data-me={isMe(row)} data-first={(started && row.place === 1) || undefined} aria-hidden="true">
                <i>{started ? row.place : "–"}</i>
                <span>{nameOf(row)}</span>
                <b>{formatTotal(row.score)}</b>
              </span>
            ))}
          </button>,
          document.body,
        )
      )}
      {open &&
        createPortal(
          <div className={s.veil} role="dialog" aria-label={t.title} data-tabs={detail ? true : undefined} onClick={close}>
            {detail && (
              <div className={s.tabs} role="tablist" onClick={(e) => e.stopPropagation()}>
                {(["now", "detail"] as const).map((id) => (
                  <button key={id} type="button" role="tab" aria-selected={tab === id} onClick={() => setTab(id)}>
                    {id === "now" ? t.now : detail.label}
                  </button>
                ))}
              </div>
            )}
            {detail && tab === "detail" ? (
              <div className={s.detail} role="tabpanel" onClick={(e) => e.stopPropagation()}>
                {detail.content}
              </div>
            ) : (
              <>
                <div className={s.stage} aria-hidden="true">
                  {rows.slice(0, 3).map((row, i) => (
                    <div key={row.seats[0]} className={s.column} data-spot={SPOTS[i]} style={{ "--i": i } as CSSProperties}>
                      <span className={s.big} data-me={isMe(row)}>
                        {letter(row)}
                      </span>
                      <span className={s.block}>{started ? row.place : ""}</span>
                    </div>
                  ))}
                </div>
                <ol className={s.rows}>
                  {rows.map((row) => {
                    const gap = Math.abs(row.score - rows[0]!.score);
                    return (
                      <li key={row.seats[0]} data-me={isMe(row)}>
                        <span className={s.place}>{started ? row.place : "–"}</span>
                        <span className={s.name}>{nameOf(row)}</span>
                        <span className={s.gap}>{!started ? "" : gap > 0 ? format(t.behind, { n: gap }) : rows.filter((r) => r.place === 1).length > 1 ? t.even : t.leader}</span>
                        <b>{formatTotal(row.score)}</b>
                      </li>
                    );
                  })}
                </ol>
              </>
            )}
            <button type="button" className={s.close} autoFocus>
              {started ? t.close : `${t.start} · ${t.close}`}
            </button>
          </div>,
          document.body,
        )}
    </>
  );
}
