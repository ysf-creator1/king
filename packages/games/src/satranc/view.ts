/**
 * Satranç: konum, yasal hamleler ve masa ayarları (docs/kurallar/satranc.md). Gizli bilgi yoktur.
 *
 * Kareler 0–63: `0` a8 (sol üst), `63` h1. Taşlar: 1 piyon, 2 at, 3 fil, 4 kale, 5 vezir, 6 şah; siyahınki eksi.
 */
import { isIndex, isRecord, type BaseView, type RuleField } from "../core.js";

export interface SatrancRules {
  /** Maç kaç oyun: renkler her oyunda değişir. */
  readonly games: number;
}

export const SATRANC_FIELDS: readonly RuleField<SatrancRules>[] = [{ key: "games", kind: "choice", options: [1, 3, 5], fallback: 1 }];

export const PAWN = 1;
export const KNIGHT = 2;
export const BISHOP = 3;
export const ROOK = 4;
export const QUEEN = 5;
export const KING = 6;

/** 1 beyaz, −1 siyah. */
export type ChessSide = 1 | -1;
/** Rok hakları: 1 beyaz kısa, 2 beyaz uzun, 4 siyah kısa, 8 siyah uzun. */
export const CASTLE_ALL = 15;

export interface ChessPosition {
  readonly board: ArrayLike<number>;
  readonly side: ChessSide;
  readonly castle: number;
  /** Geçerken alınabilecek kare; yoksa −1. */
  readonly ep: number;
}

/** `promo`: piyon son sıraya varınca olacağı taş (2–5). */
export interface ChessMove {
  readonly from: number;
  readonly to: number;
  readonly promo?: number;
}

export type SatrancMove = ({ readonly type: "move" } & ChessMove) | { readonly type: "resign" };

export interface SatrancView extends BaseView<SatrancRules> {
  readonly board: readonly number[];
  /** Beyazla oynayan koltuk. */
  readonly white: number;
  readonly castle: number;
  readonly ep: number;
  /** Alış ya da piyon hamlesi olmadan geçen yarım hamle; 100 olunca berabere. */
  readonly quiet: number;
  readonly last: (ChessMove & { readonly seat: number }) | null;
  /** Oyunun hamleleri, kısa yazımla ("Af3", "O-O", "Vxf7#"). */
  readonly moves: readonly string[];
  /** Sıradaki oyuncu şah çekilmiş durumda mı. */
  readonly check: boolean;
  /** Son geri dönülmez hamleden beri gelen konumların özeti (tekrar için; yapay zekâ da bakar). */
  readonly seen: readonly string[];
}

export const chessSideOf = (view: Pick<SatrancView, "white">, seat: number): ChessSide => (seat === view.white ? 1 : -1);

export function startChess(): number[] {
  const back = [ROOK, KNIGHT, BISHOP, QUEEN, KING, BISHOP, KNIGHT, ROOK];
  return Array.from({ length: 64 }, (_, i) => (i < 8 ? -back[i]! : i < 16 ? -PAWN : i >= 56 ? back[i - 56]! : i >= 48 ? PAWN : 0));
}

const KNIGHT_JUMPS = [[1, 2], [2, 1], [2, -1], [1, -2], [-1, -2], [-2, -1], [-2, 1], [-1, 2]] as const;
const DIAGONAL = [[1, 1], [1, -1], [-1, 1], [-1, -1]] as const;
const STRAIGHT = [[1, 0], [-1, 0], [0, 1], [0, -1]] as const;
const ALL = [...DIAGONAL, ...STRAIGHT] as const;

type Rays = readonly (readonly number[])[];
const table = (dirs: readonly (readonly [number, number])[], far: boolean): Rays[] =>
  Array.from({ length: 64 }, (_, at) =>
    dirs.map(([dc, dr]) => {
      const out: number[] = [];
      let c = (at & 7) + dc;
      let r = (at >> 3) + dr;
      while (c >= 0 && c < 8 && r >= 0 && r < 8) {
        out.push(r * 8 + c);
        if (!far) break;
        c += dc;
        r += dr;
      }
      return out;
    }).filter((ray) => ray.length > 0),
  );
const KNIGHT_TO = table(KNIGHT_JUMPS, false).map((rays) => rays.map((r) => r[0]!));
const KING_TO = table(ALL, false).map((rays) => rays.map((r) => r[0]!));
const DIAGONAL_RAYS = table(DIAGONAL, true);
const STRAIGHT_RAYS = table(STRAIGHT, true);

/** `at` karesi `by` tarafının tehdidi altında mı. */
export function attacked(board: ArrayLike<number>, at: number, by: ChessSide): boolean {
  const col = at & 7;
  // Piyon: beyaz yukarı aldığı için tehdit eden beyaz piyon karenin altındadır.
  const row = (at >> 3) + by;
  if (row >= 0 && row < 8) {
    if (col > 0 && board[row * 8 + col - 1] === by * PAWN) return true;
    if (col < 7 && board[row * 8 + col + 1] === by * PAWN) return true;
  }
  for (const k of KNIGHT_TO[at]!) if (board[k] === by * KNIGHT) return true;
  for (const k of KING_TO[at]!) if (board[k] === by * KING) return true;
  for (const ray of DIAGONAL_RAYS[at]!)
    for (const k of ray) {
      const p = board[k]!;
      if (p === 0) continue;
      if (p === by * BISHOP || p === by * QUEEN) return true;
      break;
    }
  for (const ray of STRAIGHT_RAYS[at]!)
    for (const k of ray) {
      const p = board[k]!;
      if (p === 0) continue;
      if (p === by * ROOK || p === by * QUEEN) return true;
      break;
    }
  return false;
}

export function kingAt(board: ArrayLike<number>, side: ChessSide): number {
  for (let i = 0; i < 64; i++) if (board[i] === side * KING) return i;
  return -1;
}

export const inCheck = (board: ArrayLike<number>, side: ChessSide): boolean => attacked(board, kingAt(board, side), -side as ChessSide);

/** Şahın açıkta kalıp kalmadığına bakılmadan hamleler. `capturesOnly`: yalnız alışlar ve vezire çıkışlar (arama ucu). */
export function pseudoMoves({ board, side, castle, ep }: ChessPosition, capturesOnly = false): ChessMove[] {
  const out: ChessMove[] = [];
  const slide = (from: number, rays: Rays) => {
    for (const ray of rays)
      for (const to of ray) {
        const p = board[to]!;
        if (p === 0) {
          if (!capturesOnly) out.push({ from, to });
          continue;
        }
        if (p * side < 0) out.push({ from, to });
        break;
      }
  };
  const pawn = (from: number, to: number) => {
    if (to < 8 || to >= 56) {
      for (const promo of capturesOnly ? [QUEEN] : [QUEEN, KNIGHT, ROOK, BISHOP]) out.push({ from, to, promo });
    } else out.push({ from, to });
  };
  for (let from = 0; from < 64; from++) {
    const piece = board[from]! * side;
    if (piece <= 0) continue;
    if (piece === PAWN) {
      const ahead = from - 8 * side;
      const col = from & 7;
      const last = ahead < 8 || ahead >= 56;
      if (board[ahead] === 0 && (!capturesOnly || last)) {
        pawn(from, ahead);
        const home = side === 1 ? from >= 48 : from < 16;
        if (!capturesOnly && home && board[ahead - 8 * side] === 0) out.push({ from, to: ahead - 8 * side });
      }
      if (col > 0 && (board[ahead - 1]! * side < 0 || ahead - 1 === ep)) pawn(from, ahead - 1);
      if (col < 7 && (board[ahead + 1]! * side < 0 || ahead + 1 === ep)) pawn(from, ahead + 1);
    } else if (piece === KNIGHT || piece === KING) {
      for (const to of (piece === KNIGHT ? KNIGHT_TO : KING_TO)[from]!) {
        const p = board[to]! * side;
        if (p < 0 || (p === 0 && !capturesOnly)) out.push({ from, to });
      }
    }
    if (piece === BISHOP || piece === QUEEN) slide(from, DIAGONAL_RAYS[from]!);
    if (piece === ROOK || piece === QUEEN) slide(from, STRAIGHT_RAYS[from]!);
  }
  if (!capturesOnly) {
    // Rok: şah ve kale yerinden oynamamış, araları boş, şah tehdit altından geçmiyor.
    const home = side === 1 ? 60 : 4;
    const rights = side === 1 ? castle : castle >> 2;
    const foe = -side as ChessSide;
    if (rights & 3 && board[home] === side * KING && !attacked(board, home, foe)) {
      if (rights & 1 && board[home + 3] === side * ROOK && board[home + 1] === 0 && board[home + 2] === 0 && !attacked(board, home + 1, foe)) out.push({ from: home, to: home + 2 });
      if (rights & 2 && board[home - 4] === side * ROOK && board[home - 1] === 0 && board[home - 2] === 0 && board[home - 3] === 0 && !attacked(board, home - 1, foe)) out.push({ from: home, to: home - 2 });
    }
  }
  return out;
}

const CASTLE_CORNERS: Readonly<Record<number, number>> = { 63: 1, 56: 2, 60: 3, 7: 4, 0: 8, 4: 12 };

/** Hamleyi tahtaya işler (`board` değişir); yeni rok hakkı ve geçerken alma karesi döner. */
export function playChess(board: { [at: number]: number }, { castle }: Pick<ChessPosition, "castle">, move: ChessMove): { castle: number; ep: number; captured: number } {
  const { from, to, promo } = move;
  const piece = board[from]!;
  const side = piece > 0 ? 1 : -1;
  let captured = board[to]!;
  board[to] = promo === undefined ? piece : promo * side;
  board[from] = 0;
  let ep = -1;
  if (piece === side * PAWN) {
    if (Math.abs(to - from) === 16) ep = (from + to) / 2;
    // Çapraz gidip boş kareye indiyse geçerken almıştır.
    else if (captured === 0 && (to - from) % 8 !== 0) {
      captured = board[to + 8 * side]!;
      board[to + 8 * side] = 0;
    }
  } else if (piece === side * KING && Math.abs(to - from) === 2) {
    const [rookFrom, rookTo] = to > from ? [to + 1, to - 1] : [to - 2, to + 1];
    board[rookTo] = board[rookFrom]!;
    board[rookFrom] = 0;
  }
  return { castle: castle & ~((CASTLE_CORNERS[from] ?? 0) | (CASTLE_CORNERS[to] ?? 0)), ep, captured };
}

export function afterChess(position: ChessPosition, move: ChessMove): ChessPosition {
  const board = Array.from(position.board);
  const { castle, ep } = playChess(board, position, move);
  return { board, side: -position.side as ChessSide, castle, ep };
}

export function legalChess(position: ChessPosition): ChessMove[] {
  return pseudoMoves(position).filter((move) => !inCheck(afterChess(position, move).board, position.side));
}

export const positionOf = (view: Pick<SatrancView, "board" | "castle" | "ep">, side: ChessSide): ChessPosition => ({ board: view.board, castle: view.castle, ep: view.ep, side });

const LETTERS = ".PNBRQK";
/** Konumun özeti: üç tekrar için (geçerken alma yalnız gerçekten mümkünse ayrı konumdur). */
export function chessKey(position: ChessPosition): string {
  let cells = "";
  for (let i = 0; i < 64; i++) {
    const p = position.board[i]!;
    cells += p >= 0 ? LETTERS[p]! : LETTERS[-p]!.toLowerCase();
  }
  const { ep, side } = position;
  const usable = ep >= 0 && pseudoMoves(position).some((m) => m.to === ep && position.board[m.from] === side * PAWN);
  return `${cells}${side === 1 ? "w" : "b"}${position.castle}${usable ? `e${ep}` : ""}`;
}

/** İki tarafın da mat edecek taşı kalmadı: şahlar, en çok bir hafif taş ya da aynı renk karede filler. */
export function deadPosition(board: ArrayLike<number>): boolean {
  const minors: { piece: number; color: number }[] = [];
  for (let i = 0; i < 64; i++) {
    const p = Math.abs(board[i]!);
    if (p === 0 || p === KING) continue;
    if (p !== KNIGHT && p !== BISHOP) return false;
    minors.push({ piece: p, color: ((i >> 3) + i) & 1 });
  }
  return minors.length < 2 || (minors.every((m) => m.piece === BISHOP) && minors.every((m) => m.color === minors[0]!.color));
}

export const squareName = (at: number): string => String.fromCharCode(97 + (at & 7)) + (8 - (at >> 3));

/** Türkçe harfler: Ş şah, V vezir, K kale, F fil, A at; piyon harfsiz. */
export const PIECE_LETTERS = ["", "", "A", "F", "K", "V", "Ş"] as const;

/** Hamlenin kısa yazımı: "Af3", "exd5", "Kad1", "O-O", "e8=V#". */
export function chessNotation(position: ChessPosition, move: ChessMove): string {
  const { board, side } = position;
  const kind = Math.abs(board[move.from]!);
  const after = afterChess(position, move);
  const check = inCheck(after.board, after.side) ? (legalChess(after).length === 0 ? "#" : "+") : "";
  if (kind === KING && Math.abs(move.to - move.from) === 2) return (move.to > move.from ? "O-O" : "O-O-O") + check;
  const takes = board[move.to] !== 0 || (kind === PAWN && (move.to - move.from) % 8 !== 0);
  let from = "";
  if (kind === PAWN) from = takes ? squareName(move.from)[0]! : "";
  else {
    // Aynı kareye giden aynı tür başka taş varsa sütunu (yetmezse sırası) yazılır.
    const twins = legalChess(position).filter((m) => m.to === move.to && m.from !== move.from && board[m.from] === side * kind);
    if (twins.length > 0) {
      const name = squareName(move.from);
      from = twins.every((m) => (m.from & 7) !== (move.from & 7)) ? name[0]! : twins.every((m) => m.from >> 3 !== move.from >> 3) ? name[1]! : name;
    }
  }
  return `${PIECE_LETTERS[kind]}${from}${takes ? "x" : ""}${squareName(move.to)}${move.promo ? `=${PIECE_LETTERS[move.promo]}` : ""}${check}`;
}

export function parseSatrancMove(raw: unknown): SatrancMove | null {
  if (!isRecord(raw)) return null;
  if (raw.type === "resign") return { type: "resign" };
  if (raw.type !== "move" || !isIndex(raw.from, 64) || !isIndex(raw.to, 64)) return null;
  if (raw.promo === undefined) return { type: "move", from: raw.from, to: raw.to };
  return isIndex(raw.promo, 6) && raw.promo >= KNIGHT ? { type: "move", from: raw.from, to: raw.to, promo: raw.promo } : null;
}
