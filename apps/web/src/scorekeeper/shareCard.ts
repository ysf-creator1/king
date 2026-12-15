/**
 * Paylaşım görseli (SPEC §6, design/screens/11-paylasim-gorseli.png): 1080×1350 PNG.
 * `shareCardModel` saf (test edilir); `drawShareCard` modeli 540×675 mantıksal birimde çizer,
 * `renderSharePng` bunu 2 kat ölçekle PNG yapar. Renk simgeleri ve onay işareti yol (path) olarak
 * çizilir: gömülü fontlarda ♠♥♦♣ ve ✓ yok.
 */
import { SEATS, type PerSeat, type Seat, type Suit, type TableRules } from "@king/engine";
import { SUIT_PATHS } from "../components/suitPaths";
import { format, formatScore, strings } from "../i18n";
import { font, shareThemes, type ShareTheme, type ShareThemeName } from "../theme/tokens";
import { highlights, type ScoreLine } from "./model";

const t = strings.calc;

export interface ShareCardInput {
  readonly sessionName: string;
  readonly players: PerSeat<string>;
  readonly lines: readonly ScoreLine[];
  readonly rules: TableRules;
  readonly handLimit: number;
  readonly finished: boolean;
  /** King yapan oyuncu (KURALLAR §9); kazanan odur. */
  readonly kingSeat: Seat | null;
  /** Unix zamanı (ms). */
  readonly date: number;
  /** Alt satırın sağı: "King · Hesap tut" ya da "King · Bilgisayara karşı". */
  readonly source: string;
  /** Verilirse başlık bu olur (örn. "Kazandım!"). */
  readonly title?: string | undefined;
}

export interface ShareRow {
  readonly rank: number;
  readonly name: string;
  readonly total: number;
  /** Çubuğun boyu: |puan| / en büyük |puan|, 0–1. */
  readonly fraction: number;
}

export interface ShareFact {
  readonly label: string;
  readonly name: string;
  readonly suit: Suit | null;
  readonly detail: string;
}

export interface ShareCardModel {
  readonly kicker: string;
  readonly title: string;
  readonly subtitle: string;
  readonly rows: readonly ShareRow[];
  readonly facts: readonly [ShareFact, ShareFact, ShareFact];
  readonly footer: string;
  /** Alt satırda onay işareti (sıfır toplam doğrulandı). */
  readonly verified: boolean;
  readonly source: string;
}

/** "Ali", "Ali ve Ceren", "Ali, Burak ve Ceren". */
export function joinNames(names: readonly string[]): string {
  if (names.length <= 1) return names[0] ?? "";
  return `${names.slice(0, -1).join(", ")}${t.and}${names.at(-1)}`;
}

/** "14 Aralık 2026" (yerel saat). */
export function formatDate(ms: number): string {
  const d = new Date(ms);
  return `${d.getDate()} ${t.months[d.getMonth()]} ${d.getFullYear()}`;
}

export function shareCardModel(input: ShareCardInput): ShareCardModel {
  const totals = [0, 0, 0, 0];
  for (const line of input.lines) line.scores.forEach((v, i) => (totals[i]! += v));
  const king = input.kingSeat;
  const key = (s: Seat) => (s === king ? Number.POSITIVE_INFINITY : totals[s]!);
  const order = [...SEATS].sort((a, b) => key(b) - key(a) || a - b);
  const maxAbs = Math.max(1, ...totals.map(Math.abs));
  const rows = order.map((seat) => ({
    rank: 1 + order.filter((o) => key(o) > key(seat)).length,
    name: input.players[seat],
    total: totals[seat]!,
    fraction: Math.abs(totals[seat]!) / maxAbs,
  }));
  const leaders = rows.filter((r) => r.rank === 1).map((r) => r.name);

  let title: string;
  if (input.title) title = input.title;
  else if (king !== null) title = format(t.kingMade, { name: input.players[king] });
  else if (input.lines.length === 0) title = input.sessionName;
  else if (input.finished) title = format(t.won, { names: joinNames(leaders) });
  else title = format(t.leading, { names: joinNames(leaders) });

  const h = highlights(input.lines, input.rules);
  const names = (seats: readonly Seat[]) => joinNames(seats.map((s) => input.players[s]));
  const facts: [ShareFact, ShareFact, ShareFact] = [
    h.mostTricks
      ? { label: t.card.mostTricks, name: names(h.mostTricks.seats), suit: null, detail: format(t.card.tricks, { n: h.mostTricks.value }) }
      : { label: t.card.mostTricks, name: t.card.none, suit: null, detail: "" },
    h.rifki
      ? { label: t.card.rifki, name: names(h.rifki.seats), suit: null, detail: format(t.card.times, { n: h.rifki.value }) }
      : { label: t.card.rifki, name: t.card.none, suit: null, detail: "" },
    h.bestTrump
      ? { label: t.card.bestTrump, name: input.players[h.bestTrump.seat], suit: h.bestTrump.trump, detail: formatScore(h.bestTrump.score) }
      : { label: t.card.bestTrump, name: t.card.none, suit: null, detail: "" },
  ];

  const sum = totals.reduce((a, b) => a + b, 0);
  const finished = input.finished || king !== null;
  return {
    kicker: format(t.card.kicker, { n: input.lines.length }),
    title,
    subtitle: `${formatDate(input.date)} · ${input.sessionName}`,
    rows,
    facts,
    footer: finished
      ? format(t.card.total, { total: formatScore(sum) })
      : format(t.card.inProgress, { hand: input.lines.length, total: input.handLimit }),
    verified: finished,
    source: input.source,
  };
}

// ——— Çizim ———

export const CARD_WIDTH = 540;
export const CARD_HEIGHT = 675;
export const PNG_SCALE = 2;
const PAD = 36;
const INNER = CARD_WIDTH - 2 * PAD;

/** Çizimde kullanılan bağlam yöntemleri (testte sahte bağlam verilebilsin). */
export type DrawContext = Pick<
  CanvasRenderingContext2D,
  | "fillStyle"
  | "strokeStyle"
  | "lineWidth"
  | "font"
  | "textAlign"
  | "textBaseline"
  | "fillRect"
  | "fillText"
  | "measureText"
  | "beginPath"
  | "roundRect"
  | "arc"
  | "fill"
  | "stroke"
  | "save"
  | "restore"
  | "translate"
  | "scale"
  | "moveTo"
  | "lineTo"
  | "lineCap"
  | "lineJoin"
> & { fill(path?: Path2D | CanvasFillRule): void };

const DISPLAY = font.display;
const BODY = font.body;

/** Metni `max` genişliğe sığdırır; sığmazsa sonuna … koyar. */
export function fitText(ctx: Pick<DrawContext, "measureText">, text: string, max: number): string {
  if (ctx.measureText(text).width <= max) return text;
  let s = text;
  while (s.length > 1 && ctx.measureText(`${s}…`).width > max) s = s.slice(0, -1);
  return `${s.trimEnd()}…`;
}

/** Harf aralıklı metin (canvas `letterSpacing` her tarayıcıda yok). */
function spacedText(ctx: DrawContext, text: string, x: number, y: number, spacing: number) {
  let cx = x;
  for (const ch of text) {
    ctx.fillText(ch, cx, y);
    cx += ctx.measureText(ch).width + spacing;
  }
}

function roundRect(ctx: DrawContext, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

function suitPath(ctx: DrawContext, suit: Suit, x: number, y: number, size: number, color: string) {
  if (typeof Path2D === "undefined") return;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(size / 24, size / 24);
  ctx.fillStyle = color;
  ctx.fill(new Path2D(SUIT_PATHS[suit]));
  ctx.restore();
}

function checkMark(ctx: DrawContext, x: number, y: number, size: number, color: string) {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = size / 7;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.beginPath();
  ctx.moveTo(x, y + size * 0.55);
  ctx.lineTo(x + size * 0.38, y + size * 0.9);
  ctx.lineTo(x + size, y + size * 0.15);
  ctx.stroke();
  ctx.restore();
}

/** Modeli 540×675 mantıksal birimde çizer (çağıran ölçekler). */
export function drawShareCard(ctx: DrawContext, model: ShareCardModel, theme: ShareTheme): void {
  ctx.fillStyle = theme.bg;
  ctx.fillRect(0, 0, CARD_WIDTH, CARD_HEIGHT);
  ctx.textBaseline = "middle";
  ctx.textAlign = "left";

  // Üst satır: "KING GECESİ · 20 EL" ve dört renk.
  ctx.fillStyle = theme.muted;
  ctx.font = `700 13px ${BODY}`;
  spacedText(ctx, model.kicker, PAD, PAD + 9, 13 * 0.14);
  (["S", "H", "D", "C"] as const).forEach((suit, i) => suitPath(ctx, suit, CARD_WIDTH - PAD - 4 * 20 + i * 20 + 2, PAD + 1, 16, theme.accent));

  // Başlık (sığmazsa küçülür) ve tarih.
  let size = 46;
  ctx.font = `800 ${size}px ${DISPLAY}`;
  while (size > 26 && ctx.measureText(model.title).width > INNER) {
    size -= 2;
    ctx.font = `800 ${size}px ${DISPLAY}`;
  }
  ctx.fillStyle = theme.fg;
  ctx.fillText(fitText(ctx, model.title, INNER), PAD, 96);
  ctx.font = `400 15px ${BODY}`;
  ctx.fillStyle = theme.muted;
  ctx.fillText(fitText(ctx, model.subtitle, INNER), PAD, 134);

  // Sıralama.
  const barX = PAD + 16 + 34 + 14 + 92 + 14;
  const barW = CARD_WIDTH - PAD - 16 - 70 - 14 - barX;
  model.rows.forEach((row, i) => {
    const y = 162 + i * 62;
    const cy = y + 27;
    ctx.fillStyle = theme.panel;
    roundRect(ctx, PAD, y, INNER, 54, 14);
    ctx.fill();
    const first = row.rank === 1;
    ctx.fillStyle = first ? theme.accent : theme.track;
    ctx.beginPath();
    ctx.arc(PAD + 16 + 17, cy, 17, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = first ? theme.onAccent : theme.fg;
    ctx.font = `800 16px ${DISPLAY}`;
    ctx.textAlign = "center";
    ctx.fillText(String(row.rank), PAD + 16 + 17, cy + 1);
    ctx.textAlign = "left";
    ctx.fillStyle = theme.fg;
    ctx.font = `700 18px ${BODY}`;
    ctx.fillText(fitText(ctx, row.name, 92), PAD + 16 + 34 + 14, cy);
    const tone = row.total >= 0 ? theme.positive : theme.negative;
    ctx.fillStyle = theme.track;
    roundRect(ctx, barX, cy - 4, barW, 8, 4);
    ctx.fill();
    if (row.fraction > 0) {
      ctx.fillStyle = tone;
      roundRect(ctx, barX, cy - 4, Math.max(8, barW * row.fraction), 8, 4);
      ctx.fill();
    }
    ctx.fillStyle = tone;
    ctx.font = `700 22px ${DISPLAY}`;
    ctx.textAlign = "right";
    ctx.fillText(formatScore(row.total), CARD_WIDTH - PAD - 16, cy + 1);
    ctx.textAlign = "left";
  });

  // Öne çıkan üç bilgi.
  const boxW = (INNER - 16) / 3;
  model.facts.forEach((fact, i) => {
    const x = PAD + i * (boxW + 8);
    const y = 420;
    ctx.strokeStyle = theme.line;
    ctx.lineWidth = 1;
    roundRect(ctx, x + 0.5, y + 0.5, boxW - 1, 57, 12);
    ctx.stroke();
    ctx.fillStyle = theme.muted;
    ctx.font = `400 12px ${BODY}`;
    ctx.fillText(fitText(ctx, fact.label, boxW - 24), x + 12, y + 18);
    ctx.fillStyle = theme.fg;
    ctx.font = `700 15px ${BODY}`;
    const max = boxW - 24;
    const sep = fact.detail ? " · " : "";
    const suitW = fact.suit ? 19 : 0;
    const detailW = ctx.measureText(fact.detail).width;
    const name = fitText(ctx, fact.name, Math.max(24, max - ctx.measureText(sep).width - suitW - detailW));
    const head = name + sep;
    ctx.fillText(head, x + 12, y + 39);
    let cx = x + 12 + ctx.measureText(head).width;
    if (fact.suit) {
      suitPath(ctx, fact.suit, cx, y + 39 - 8, 16, theme.fg);
      cx += suitW;
    }
    if (fact.detail) ctx.fillText(fact.detail, cx, y + 39);
  });

  // Alt satır.
  ctx.font = `400 12.5px ${BODY}`;
  ctx.fillStyle = theme.muted;
  ctx.fillText(model.footer, PAD, CARD_HEIGHT - PAD - 8);
  if (model.verified) checkMark(ctx, PAD + ctx.measureText(model.footer).width + 6, CARD_HEIGHT - PAD - 13, 10, theme.muted);
  ctx.textAlign = "right";
  ctx.fillText(model.source, CARD_WIDTH - PAD, CARD_HEIGHT - PAD - 8);
  ctx.textAlign = "left";
}

/** Gömülü fontlar yüklenmeden çizilirse canvas yedek fontu kullanır. */
async function fontsReady(): Promise<void> {
  if (typeof document === "undefined" || !("fonts" in document)) return;
  await Promise.all(
    [`800 46px Fraunces`, `700 22px Fraunces`, `700 18px Inter`, `400 15px Inter`].map((f) =>
      document.fonts.load(f, "Kazandı ığüşöçİ").catch(() => []),
    ),
  );
}

export async function renderSharePng(model: ShareCardModel, theme: ShareThemeName): Promise<Blob> {
  await fontsReady();
  const canvas = document.createElement("canvas");
  canvas.width = CARD_WIDTH * PNG_SCALE;
  canvas.height = CARD_HEIGHT * PNG_SCALE;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("canvas");
  ctx.scale(PNG_SCALE, PNG_SCALE);
  drawShareCard(ctx, model, shareThemes[theme]);
  return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("png"))), "image/png"));
}

export type ShareOutcome = "shared" | "downloaded" | "cancelled";

/** Dosya adı: "king-cuma-king-gecesi-2026-12-14.png". */
export function shareFileName(sessionName: string, date: number): string {
  const d = new Date(date);
  const slug = sessionName
    .toLocaleLowerCase("tr")
    .replace(/[çğıöşü]/g, (c) => ({ ç: "c", ğ: "g", ı: "i", ö: "o", ş: "s", ü: "u" })[c] ?? c)
    .normalize("NFD")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
  const pad = (n: number) => String(n).padStart(2, "0");
  return `king-${slug || "hesap"}-${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}.png`;
}

export function canShareFiles(): boolean {
  if (typeof navigator === "undefined" || typeof navigator.canShare !== "function" || typeof File === "undefined") return false;
  try {
    return navigator.canShare({ files: [new File([new Uint8Array(1)], "x.png", { type: "image/png" })] });
  } catch {
    return false;
  }
}

/**
 * Paylaş menüsü (Web Share API, dosyayla): WhatsApp vb. seçilir, görsel doğrudan gider.
 * Tarayıcı dosya paylaşamıyorsa (ör. HTTPS olmayan bağlantı) PNG indirilir.
 */
export async function shareOrDownload(blob: Blob, fileName: string, title: string): Promise<ShareOutcome> {
  const file = new File([blob], fileName, { type: "image/png" });
  if (canShareFiles()) {
    try {
      await navigator.share({ files: [file], title });
      return "shared";
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") return "cancelled";
      // Paylaşım reddedilirse (izin, boyut) indirmeye düş.
    }
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = fileName;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
  return "downloaded";
}
