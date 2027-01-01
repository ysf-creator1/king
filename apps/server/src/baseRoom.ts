/**
 * Bir odanın oyundan bağımsız kısmı: koltuklar, giriş-çıkış, kopma ve dönme, lobi → oyun → bitiş,
 * zamanlayıcılar. Oyun durumu alt sınıftadır (`room.ts` King, `moduleRoom.ts` diğer oyunlar).
 *
 * - Bağlantısı kopan oyuncu `graceMs` sonra "uzakta" sayılır: dönene kadar yerine yapay zekâ oynar.
 * - Lobide kopan oyuncunun koltuğu `lobbyGraceMs` bekler (telefonda uygulamadan çıkınca oda kapanmasın).
 * - Bağlı oyuncu kalmayınca oyun durur; oda `idleMs` sonra kapanır.
 * - Oyuncu ara verebilir (`pause`): ya oyun herkes için durur (sıra süresi de) ya da yerine yapay zekâ oynar.
 */
import { PAUSE_MAX_SEATS, VOICE_MAX_SEATS } from "@king/protocol";
import type { BotLevel, GameClientMessage as ClientMessage, ErrorCode, GameKind, PauseKind, RatingChange, RoomInfo, RoomPause, RoomPhase, SeatStatus, ServerMessage, TurnSeconds } from "@king/protocol";
import type { BotDecider } from "./bots.js";
import type { Ratings, SeatResult } from "./ratings.js";

/** Bir istemci bağlantısı (WebSocket ya da testte sahte). */
export interface Conn {
  send(message: ServerMessage): void;
  close(): void;
  /** İstemcinin adresi (Caddy'nin `X-Forwarded-For` başlığından); kurucunun çıkardığı oyuncu geri giremesin. */
  readonly ip?: string;
}

export interface RoomTiming {
  /** Bot hamlesinden önceki gecikme aralığı. */
  readonly botMinMs: number;
  readonly botMaxMs: number;
  /** Tamamlanan el yerde bu kadar kalır (bir sonraki hamle en erken o zaman). */
  readonly trickHoldMs: number;
  /** Bağlantısı kopan oyuncunun yerine yapay zekâ bu süreden sonra geçer. */
  readonly graceMs: number;
  /** Lobide (oyun başlamadan) bağlantısı kopan oyuncunun koltuğu bu kadar bekler. */
  readonly lobbyGraceMs: number;
  /** El özetinde "hazır" beklemesi (sıra süresi açıksa); dolunca sonraki el başlar. */
  readonly readyMs: number;
  /** Bağlı oyuncu kalmayan oda bu süreden sonra kapanır. */
  readonly idleMs: number;
  /** Oyun durdurulmuşken bağlı oyuncu kalmazsa oda bu kadar bekler (herkes telefonu cebine koymuş olabilir). */
  readonly pausedIdleMs: number;
  /** Bir oyuncu bir partide toplam bu kadar beklettikten sonra öbürleri beklemeden sürdürebilir. */
  readonly pauseSkipMs: number;
  /** Rövanşı herkes kabul edince yeni parti bu kadar sonra başlar (ekranda "2. maç başlıyor"). */
  readonly rematchStartMs: number;
  /** Üç-dört kişide: iki oyuncu "bir maç daha" deyince öbürleri bu kadar beklenir. */
  readonly rematchJoinMs: number;
  /** King: kontrat seçilince ortadaki duyuru süresi; ilk kart ondan önce atılmaz (bot). */
  readonly announceMs: number;
}

/** Sesli mesaj sınırı: koltuk başına iki mesaj arası en az, ve bir dakikada en çok. */
export const VOICE_MIN_GAP_MS = 1_500;
export const VOICE_PER_MINUTE = 15;
/** Tepki sınırı (koltuk başına): istemci kendisi 3 sn bekletir; sunucu gecikmeye pay bırakır. */
export const REACT_MIN_GAP_MS = 1_000;
export const REACT_PER_MINUTE = 20;
/** Sıra süresi "Yok" seçiliyken bile en çok bu kadar beklenir (saniye); sonra yerine yapay zekâ oynar. */
export const NO_LIMIT_CAP_SECONDS = 120;
/** Üst üste bu kadar süre aşımında oyuncu "uzakta" sayılır: dönene dek yerine yapay zekâ oynar. */
export const IDLE_STRIKES = 2;
/** Sırası süren oyuncunun ikinci adımı (taş çekip atmak gibi) için kalan en az süre. */
const MIN_TURN_REST_MS = 10_000;

export const DEFAULT_TIMING: RoomTiming = {
  botMinMs: 850,
  botMaxMs: 1150,
  trickHoldMs: 1300,
  graceMs: 15_000,
  lobbyGraceMs: 10 * 60_000,
  readyMs: 30_000,
  idleMs: 10 * 60_000,
  pausedIdleMs: 30 * 60_000,
  pauseSkipMs: 2 * 60_000,
  rematchStartMs: 2_200,
  rematchJoinMs: 20_000,
  announceMs: 1_600,
};

export interface BaseRoomOptions {
  readonly code: string;
  readonly botLevel: BotLevel;
  readonly turnSeconds: TurnSeconds;
  readonly timing?: Partial<RoomTiming>;
  readonly decide: BotDecider;
  /** [0, 1); tohumlar ve gecikmeler için. */
  readonly random: () => number;
  readonly now?: () => number;
  /** Jeton üretici (128 bit onaltılık). */
  readonly token: () => string;
  readonly onClose?: (room: BaseRoom) => void;
  /** Oyun başladı: artık yeni oyuncu katılamaz. */
  readonly onStart?: (room: BaseRoom) => void;
  /** Güç puanları; yoksa partiler puana sayılmaz. */
  readonly ratings?: Ratings;
}

export interface HumanSeat {
  readonly kind: "human";
  readonly name: string;
  token: string | null;
  conn: Conn | null;
  /** Bağlantı kopukken: yapay zekânın devralacağı zamanlayıcı. */
  graceTimer: ReturnType<typeof setTimeout> | null;
  /** Yerine yapay zekâ oynuyor (bağlantı uzun süre koptu ya da odadan çıktı). */
  away: boolean;
  /** Uzakta olmayı kendisi seçti ("bot devam etsin"): yeniden bağlanınca da kendisi dönene dek yapay zekâ oynar. */
  resting: boolean;
  left: boolean;
  /** Bu oyuncuya yakın saatlerde sorulanlar (kendi cihazından), eskiden yeniye. */
  readonly seen: readonly string[];
  /** Oyuncu kimliği (cihaz anahtarından); eski uygulamada null, partisi puana sayılmaz. */
  readonly player: string | null;
}

export type SeatSlot = { readonly kind: "empty" } | { readonly kind: "bot" } | HumanSeat;

const EMPTY: SeatSlot = { kind: "empty" };

/** Bundan kalabalık odada oda bilgisi değişiklik başına değil, en çok bu aralıkla gönderilir. */
export const CROWD = 8;
export const CROWD_SEND_MS = 1_000;

/** Oyuncunun kendi yaptığı eylemler: süre aşımı sayacını sıfırlar, "uzakta"dan döndürür. */
const PLAYER_ACTIONS: ReadonlySet<string> = new Set(["move", "playCard", "selectContract", "ready", "requestRedeal", "keepHand", "back", "rematch"]);

export abstract class BaseRoom {
  readonly code: string;
  readonly botLevel: BotLevel;
  readonly turnSeconds: TurnSeconds;
  protected readonly timing: RoomTiming;
  protected readonly decide: BotDecider;
  protected readonly random: () => number;
  protected readonly now: () => number;
  private readonly token: () => string;
  private readonly onClose: (room: BaseRoom) => void;
  private readonly onStart: (room: BaseRoom) => void;

  protected seats: SeatSlot[];
  protected host = 0;
  protected phase: RoomPhase = "lobby";
  /** Durum her değiştiğinde artar; eski zamanlayıcı ve bot sonuçları yok sayılır. */
  protected step = 0;
  private stepTimer: ReturnType<typeof setTimeout> | null = null;
  private idleTimer: ReturnType<typeof setTimeout> | null = null;
  protected closed = false;
  /** Koltuk başına son sesli mesajların zamanı (hız sınırı). */
  private readonly voiceTimes = new Map<number, number[]>();
  /** Koltuk başına son tepkilerin zamanı (hız sınırı). */
  private readonly reactTimes = new Map<number, number[]>();
  /** Koltuk başına üst üste süre aşımı. */
  private readonly strikes = new Map<number, number>();
  /** Süren sıranın sahibi ve bitiş zamanı: sıra birkaç adımsa (çek + at) süre her adımda yeniden başlamaz. */
  private turnOwner: number | null = null;
  private turnEndsAt = 0;
  /** Bu sıranın süre katı: aynı oyuncunun seçimden sonraki ilk kartı yeni süreyle başlar. */
  private turnFactor = 1;
  private turnExpired = false;
  /** Kurucunun çıkardığı oyuncuların adresleri ve jetonları: bu odaya yeniden giremez. */
  private readonly kicked = new Set<string>();
  /** Bu odada biten oyunlarda koltuk başına kazanma (rövanşlar dahil). */
  protected series: number[];
  /** Bu odada biten parti sayısı. */
  private matches = 0;
  private readonly ratings: Ratings | null;
  /** Bu partide masadan kalkanlar, kalkış sırasıyla (güç puanında yenilmiş sayılırlar). */
  private readonly quits: number[] = [];
  /** Bu parti güç puanına işlendi mi ve sonucu. */
  private settledRating = false;
  private changes: readonly (RatingChange | null)[] | null = null;
  /** Durdurulmuş oyun: durduran koltuk ve başladığı an. */
  private pausedBy: { readonly seat: number; readonly at: number } | null = null;
  /** Bu partide koltuk başına bekletilen toplam süre (biten aralar). */
  private readonly pausedMs = new Map<number, number>();
  /** Parti bitince "bir maç daha" diyen koltuklar. */
  private readonly rematchAsks = new Set<number>();
  /** Yeni partinin başlayacağı an ve zamanlayıcısı (herkes kabul etti ya da kalanlar bekleniyor). */
  private rematchAt: number | null = null;
  private rematchTimer: ReturnType<typeof setTimeout> | null = null;
  private roomTimer: ReturnType<typeof setTimeout> | null = null;

  constructor(options: BaseRoomOptions, players: number) {
    this.code = options.code;
    this.botLevel = options.botLevel;
    this.turnSeconds = options.turnSeconds;
    this.timing = { ...DEFAULT_TIMING, ...options.timing };
    this.decide = options.decide;
    this.random = options.random;
    this.now = options.now ?? Date.now;
    this.token = options.token;
    this.onClose = options.onClose ?? (() => {});
    this.onStart = options.onStart ?? (() => {});
    this.ratings = options.ratings ?? null;
    this.seats = Array.from({ length: players }, () => EMPTY);
    this.series = Array.from({ length: players }, () => 0);
  }

  // ------------------------------------------------------------ alt sınıfın oyunu

  /** Odanın oyunu. */
  abstract readonly kind: GameKind;
  /**
   * Açık odada en çok kişi; öbürlerinde null. Açık odada koltuk gelenle eklenir, oyun başlarken boşalanlar
   * ayıklanır (koltuk numarası değişebilir) ve olmayan oyuncunun yerine yapay zekâ oynamaz.
   */
  protected readonly openMax: number | null = null;
  /** Yeni parti: durumu kurar, `phase`i "playing" yapar ve gönderir. */
  protected abstract newGame(): void;
  protected abstract readonly hasGame: boolean;
  /** Karar bekleyen kimse yok mu (oyun duraklamış olabilir). */
  protected abstract readonly paused: boolean;
  /** Oyunla ilgili mesaj (hamle, hazır...). Hata kodu ya da null. */
  protected abstract gameMessage(seat: number, message: ClientMessage): ErrorCode | null;
  /** Bekleyen kararı belirler ve zamanlar. Hiçbir eylemi eşzamanlı uygulamaz. */
  protected abstract schedule(): void;
  /** `seat`teki oyuncu bağlıysa güncel görüşünü gönderir. */
  protected abstract sendGameTo(seat: number): void;
  abstract info(): RoomInfo;
  /** Koltuğun takımı (eşli oyunda); yoksa koltuğun kendisi. */
  protected teamOf(seat: number): number {
    return seat;
  }

  // ------------------------------------------------------------ giriş, çıkış, bağlantı

  /** Bağlantının oturduğu koltuk; oturmuyorsa -1. Koltuk numarası değişebildiği için saklanmaz, sorulur. */
  seatOf(conn: Conn): number {
    return this.seats.findIndex((s) => s.kind === "human" && s.conn === conn);
  }

  /** Lobide ilk boş koltuğa oturur (açık odada gerekirse koltuk eklenir). İlk oturan kurucudur. */
  join(conn: Conn, name: string, seen: readonly string[] = [], player: string | null = null): number | ErrorCode {
    if (this.closed) return "notFound";
    if (this.phase !== "lobby") return "notAllowed";
    if (conn.ip !== undefined && this.kicked.has(conn.ip)) return "kicked";
    let seat = this.seats.findIndex((s) => s.kind === "empty");
    if (seat === -1 && this.openMax !== null && this.seats.length < this.openMax) seat = this.seats.length;
    if (seat === -1) return "full";
    const token = this.token();
    this.seats[seat] = { kind: "human", name, token, conn, graceTimer: null, away: false, resting: false, left: false, seen, player };
    if (this.humans().length === 1) this.host = seat;
    conn.send({ type: "welcome", code: this.code, seat, token });
    this.sendRatings(seat);
    this.connectionsChanged();
    this.sendRoomSoon(conn);
    if (this.hasGame) this.sendGameTo(seat);
    return seat;
  }

  /**
   * Lobide boş bir koltuğa geçiş: jeton aynı kalır, oyuncuya yeni koltukla `welcome` gider.
   * Yeni koltuk numarası ya da hata kodu.
   */
  sit(from: number, to: number): number | ErrorCode {
    if (this.closed) return "notFound";
    const slot = this.seats[from];
    if (slot?.kind !== "human" || slot.left) return "notInRoom";
    if (this.phase !== "lobby" || this.openMax !== null || this.seats[to]?.kind !== "empty") return "notAllowed";
    this.seats[to] = slot;
    this.seats[from] = EMPTY;
    if (this.host === from) this.host = to;
    if (slot.conn !== null && slot.token !== null) slot.conn.send({ type: "welcome", code: this.code, seat: to, token: slot.token });
    this.sendRoom();
    return to;
  }

  /**
   * Kurucu, oyun başlamadan bir oyuncuyu masadan çıkarır. Çıkarılan bağlantı kapanır; adresi bu odaya
   * bir daha giremez. Çıkarılan koltuk ya da hata kodu.
   */
  kick(by: number, seat: number): number | ErrorCode {
    if (this.closed) return "notFound";
    if (by !== this.host) return "notHost";
    const slot = this.seats[seat];
    if (this.phase !== "lobby" || seat === by || slot?.kind !== "human") return "notAllowed";
    if (slot.graceTimer !== null) clearTimeout(slot.graceTimer);
    if (slot.conn?.ip !== undefined) this.kicked.add(slot.conn.ip);
    if (slot.token !== null) this.kicked.add(slot.token);
    this.seats[seat] = EMPTY;
    slot.conn?.send({ type: "closed", reason: "kicked" });
    slot.conn?.close();
    this.connectionsChanged();
    this.sendRoom();
    return seat;
  }

  /** Jetonla koltuğa dönüş. Koltuk başka bağlantıdaysa o bağlantı kapatılır. */
  resume(conn: Conn, token: string): number | ErrorCode {
    if (this.closed) return "notFound";
    const seat = this.seats.findIndex((slot) => {
      return slot.kind === "human" && !slot.left && slot.token === token;
    });
    if (seat === -1) return "badToken";
    const slot = this.seats[seat] as HumanSeat;
    if (slot.conn !== null && slot.conn !== conn) {
      slot.conn.send({ type: "closed", reason: "replaced" });
      slot.conn.close();
    }
    if (slot.graceTimer !== null) clearTimeout(slot.graceTimer);
    slot.graceTimer = null;
    slot.conn = conn;
    const wasAway = slot.away;
    slot.away = slot.resting;
    this.planRematch();
    conn.send({ type: "welcome", code: this.code, seat, token });
    this.connectionsChanged();
    this.sendRoomSoon(conn);
    // Yerine yapay zekâ oynuyorsa ya da oyun duraklamışsa (bağlı kimse yoktu) sıra yeniden planlanır.
    if (this.phase === "playing" && (wasAway || this.paused)) this.update();
    else if (this.hasGame) this.sendGameTo(seat);
    return seat;
  }

  /** Bağlantı koptu (sunucu fark etti). Koltuk `graceMs` boyunca bekler. */
  disconnect(seat: number, conn: Conn): void {
    const slot = this.seats[seat];
    if (this.closed || slot?.kind !== "human" || slot.conn !== conn) return;
    slot.conn = null;
    if (this.phase === "lobby") {
      // Davet edilenler gelene dek oda açık kalsın: telefonda uygulamadan çıkınca bağlantı kopar.
      // Koltuk numarası o zamana dek değişmiş olabilir (açık oda).
      slot.graceTimer = setTimeout(() => this.guard(() => this.leave(this.seats.indexOf(slot))), this.timing.lobbyGraceMs);
    } else {
      slot.graceTimer = setTimeout(
        () =>
          this.guard(() => {
            slot.graceTimer = null;
            slot.away = true;
            this.planRematch();
            this.sendRoomSoon();
            this.schedule();
            this.sendGame();
          }),
        this.timing.graceMs,
      );
    }
    this.connectionsChanged();
    this.sendRoomSoon();
  }

  /** Odadan kesin çıkış. Lobide koltuk boşalır; oyunda yerine yapay zekâ oynar. */
  leave(seat: number): void {
    const slot = this.seats[seat];
    if (this.closed || slot?.kind !== "human") return;
    if (slot.graceTimer !== null) clearTimeout(slot.graceTimer);
    slot.graceTimer = null;
    const conn = slot.conn;
    if (this.phase === "lobby") {
      this.seats[seat] = EMPTY;
    } else {
      if (this.phase === "playing") this.quits.push(seat);
      slot.left = true;
      slot.away = true;
      slot.token = null;
      slot.conn = null;
      this.rematchAsks.delete(seat);
      this.planRematch();
      if (this.pausedBy?.seat === seat) this.endPause();
    }
    conn?.send({ type: "closed", reason: "left" });
    const others = this.humans().filter((s) => !(this.seats[s] as HumanSeat).left);
    if (others.length === 0 && this.phase === "lobby") {
      this.close();
      return;
    }
    if (others.length === 0 && this.phase === "playing") this.settleRating(null);
    if (seat === this.host && others.length > 0) this.host = others[0]!;
    this.connectionsChanged();
    this.sendRoomSoon();
    if (this.phase === "playing") {
      this.schedule();
      this.sendGame();
    }
  }

  /**
   * Beklenmeyen hata: yalnız bu oda kapanır, sunucu ve öbür masalar sürer. Hata günlüğe yazılır.
   */
  protected fail(error: unknown): void {
    console.error(`Oda ${this.code} hata yüzünden kapandı`, error);
    try {
      this.close("error");
    } catch (again) {
      console.error("Oda kapatılamadı", again);
    }
  }

  /** Zamanlayıcıdan ya da bot sonucundan gelen işi korur: hata odayı kapatır, süreci düşürmez. */
  protected guard(fn: () => void): void {
    try {
      fn();
    } catch (error) {
      this.fail(error);
    }
  }

  /** Odayı kapatır: bağlı herkese haber verilir. */
  close(reason: "expired" | "error" = "expired"): void {
    if (this.closed) return;
    // Yarıda kalan parti: yalnız masadan kalkanlar yenilmiş sayılır.
    if (reason === "expired" && this.phase === "playing" && this.quits.length > 0) this.settleRating(null);
    this.closed = true;
    this.clearStep();
    this.clearRematch();
    if (this.roomTimer !== null) clearTimeout(this.roomTimer);
    if (this.idleTimer !== null) clearTimeout(this.idleTimer);
    for (const slot of this.seats) {
      if (slot.kind !== "human") continue;
      if (slot.graceTimer !== null) clearTimeout(slot.graceTimer);
      if (slot.conn) {
        slot.conn.send({ type: "closed", reason });
        slot.conn.close();
      }
    }
    this.onClose(this);
  }

  /** Oyun sürüyor ve en az bir oyuncu bağlı. */
  get isPlaying(): boolean {
    return !this.closed && this.phase === "playing" && this.seats.some((s) => s.kind === "human" && s.conn !== null);
  }

  get isClosed(): boolean {
    return this.closed;
  }

  /** Lobi teklifi için: jeton bu odada oturan birinin mi, oda lobide mi ve boş koltuk var mı. */
  acceptsInviteFrom(token: string): boolean {
    if (this.closed || this.phase !== "lobby") return false;
    const member = this.seats.some((s) => s.kind === "human" && !s.left && s.token === token);
    return member && (this.seats.some((s) => s.kind === "empty") || (this.openMax !== null && this.seats.length < this.openMax));
  }

  // ------------------------------------------------------------ mesajlar

  /** Odadaki oyuncunun mesajı. Hata kodu ya da null (kabul edildi). */
  handle(seat: number, message: ClientMessage): ErrorCode | null {
    if (this.closed) return "notFound";
    const slot = this.seats[seat];
    if (slot?.kind !== "human" || slot.left) return "notInRoom";
    if (PLAYER_ACTIONS.has(message.type)) this.active(seat, message.type === "back");
    switch (message.type) {
      case "back":
        return null;
      case "sync":
        slot.conn?.send({ type: "room", room: this.info() });
        this.sendGameTo(seat);
        return null;
      case "start":
        return this.start(seat);
      case "rematch":
        return this.rematch(seat);
      case "leave":
        this.leave(seat);
        return null;
      case "pause":
        return this.pauseGame(seat, message.how);
      case "unpause":
        return this.unpause(seat);
      case "voice":
        return this.voice(seat, message);
      case "react":
        this.react(seat, message);
        return null;
      default:
        return this.gameMessage(seat, message);
    }
  }

  /** Sesli mesajı odadaki öbür bağlı insanlara iletir (saklanmaz). Yapay zekâ koltuklarına gitmez. */
  private voice(seat: number, message: Extract<ClientMessage, { type: "voice" }>): ErrorCode | null {
    if (this.seats.length > VOICE_MAX_SEATS) return "notAllowed";
    const now = this.now();
    const recent = (this.voiceTimes.get(seat) ?? []).filter((at) => now - at < 60_000);
    const last = recent[recent.length - 1];
    if ((last !== undefined && now - last < VOICE_MIN_GAP_MS) || recent.length >= VOICE_PER_MINUTE) {
      this.voiceTimes.set(seat, recent);
      return "voiceLimited";
    }
    recent.push(now);
    this.voiceTimes.set(seat, recent);
    const out: ServerMessage = { type: "voice", seat, audio: message.audio, mime: message.mime, ms: message.ms };
    this.seats.forEach((slot, other) => {
      if (other !== seat && slot.kind === "human" && !slot.left) slot.conn?.send(out);
    });
    return null;
  }

  /** Tepkiyi öbür bağlı insanlara iletir. Çok sık gönderilen tepki sessizce düşer (hata gösterilmez). */
  private react(seat: number, message: Extract<ClientMessage, { type: "react" }>): void {
    const now = this.now();
    const recent = (this.reactTimes.get(seat) ?? []).filter((at) => now - at < 60_000);
    const last = recent[recent.length - 1];
    if ((last !== undefined && now - last < REACT_MIN_GAP_MS) || recent.length >= REACT_PER_MINUTE) {
      this.reactTimes.set(seat, recent);
      return;
    }
    recent.push(now);
    this.reactTimes.set(seat, recent);
    const out: ServerMessage = { type: "react", seat, r: message.r };
    this.seats.forEach((slot, other) => {
      if (other !== seat && slot.kind === "human" && !slot.left) slot.conn?.send(out);
    });
  }

  private start(seat: number): ErrorCode | null {
    if (seat !== this.host) return "notHost";
    if (this.phase !== "lobby") return "notAllowed";
    if (this.openMax !== null) this.compact();
    else this.seats = this.seats.map((s) => (s.kind === "empty" ? { kind: "bot" } : s));
    this.beginMatch();
    this.onStart(this);
    return null;
  }

  /**
   * Açık oda, oyun başlarken: yalnız masadaki insanlar kalır (boşalan koltuklar, çıkanlar ve yapay zekâ ayıklanır),
   * tek başına kalana bir yapay zekâ rakip oturur. Koltuğu değişene yeni numarası `welcome` ile gider.
   */
  private compact(): void {
    const kept = this.seats.flatMap((slot, seat) => (slot.kind === "human" && !slot.left ? [{ slot, seat }] : []));
    this.host = Math.max(0, kept.findIndex((k) => k.seat === this.host));
    this.series = kept.map((k) => this.series[k.seat] ?? 0);
    this.seats = kept.map((k) => k.slot);
    this.voiceTimes.clear();
    this.reactTimes.clear();
    this.strikes.clear();
    kept.forEach(({ slot, seat }, to) => {
      // Bağlı olmayan yarışı bekletmesin: dönene dek pas geçilir.
      if (slot.conn === null) slot.away = true;
      else if (seat !== to && slot.token !== null) slot.conn.send({ type: "welcome", code: this.code, seat: to, token: slot.token });
    });
    if (kept.filter((k) => k.slot.conn !== null).length <= 1) {
      this.seats.push({ kind: "bot" });
      this.series.push(0);
    }
  }

  /**
   * "Bir maç daha": kurucu ayrıcalığı yoktur, masadaki insanların hepsi kabul edince yeni parti başlar.
   * Masada başka insan kalmadıysa hemen başlar (kalkanların yerine yapay zekâ oturur).
   */
  private rematch(seat: number): ErrorCode | null {
    if (this.phase !== "over") return "notAllowed";
    this.rematchAsks.add(seat);
    if (this.present().length <= 1) {
      this.startRematch();
      return null;
    }
    this.planRematch();
    this.sendRoomSoon(this.connOf(seat));
    return null;
  }

  /** Rövanş için cevabı beklenen insanlar: masadan kalkanlar ve uzun süredir bağlı olmayanlar sayılmaz. */
  private present(): number[] {
    return this.humans().filter((s) => {
      const slot = this.seats[s] as HumanSeat;
      return !slot.left && !(slot.away && slot.conn === null);
    });
  }

  /**
   * İstekler ya da masadakiler değişti: başlama zamanı yeniden belirlenir. Herkes kabul ettiyse kısa
   * duyurudan sonra; en az iki kişi kabul ettiyse öbürleri `rematchJoinMs` beklenir. Tek istekle başlamaz.
   */
  private planRematch(): void {
    if (this.phase !== "over") return;
    const present = this.present();
    const asked = present.filter((s) => this.rematchAsks.has(s));
    if (asked.length < 2) {
      this.clearRematch();
      return;
    }
    const ms = asked.length === present.length ? this.timing.rematchStartMs : this.timing.rematchJoinMs;
    const at = Math.min(this.rematchAt ?? Infinity, this.now() + ms);
    this.clearRematch();
    this.rematchAt = at;
    this.rematchTimer = setTimeout(() => this.guard(() => this.startRematch()), Math.max(0, at - this.now()));
  }

  private clearRematch(): void {
    if (this.rematchTimer !== null) clearTimeout(this.rematchTimer);
    this.rematchTimer = null;
    this.rematchAt = null;
  }

  private startRematch(): void {
    this.clearRematch();
    // Odadan çıkanların koltuğuna yapay zekâ oturur; cevap vermeyenin yerine dönene dek yapay zekâ oynar.
    this.seats = this.seats.map((slot, seat) => {
      if (slot.kind !== "human") return slot;
      if (slot.left) return this.openMax === null ? { kind: "bot" } : slot;
      if (!this.rematchAsks.has(seat)) slot.away = true;
      return slot;
    });
    if (this.openMax !== null) this.compact();
    this.rematchAsks.clear();
    this.strikes.clear();
    this.beginMatch();
  }

  // ------------------------------------------------------------ ara verme

  /** Oyun durduruldu: hiçbir hamle ve süre işlemez. */
  protected get halted(): boolean {
    return this.pausedBy !== null;
  }

  private pauseGame(seat: number, how: PauseKind): ErrorCode | null {
    if (this.phase !== "playing") return "notAllowed";
    // İki oyuncu aynı anda bastıysa ilki geçerli: ikincisine hata göstermeye gerek yok.
    if (this.halted) return null;
    if (how === "bot") {
      this.rest(seat);
      this.sendRoomSoon(this.connOf(seat));
    } else {
      if (this.openMax !== null && this.seats.length > PAUSE_MAX_SEATS) return "notAllowed";
      // Yerine yapay zekâ oynarken durduran oyuncu masaya dönmüştür.
      this.strikes.delete(seat);
      const slot = this.seats[seat] as HumanSeat;
      slot.away = slot.resting = false;
      this.pausedBy = { seat, at: this.now() };
      this.sendRoom();
    }
    this.update();
    return null;
  }

  private rest(seat: number): void {
    const slot = this.seats[seat];
    if (slot?.kind === "human") slot.away = slot.resting = true;
  }

  private unpause(seat: number): ErrorCode | null {
    const pause = this.pausedBy;
    if (pause === null) return null;
    if (seat !== pause.seat) {
      if (this.pauseInfo()!.skipMs > 0) return "notAllowed";
      // Beklemekten vazgeçildi: durduran dönene dek yerine yapay zekâ oynar.
      this.rest(pause.seat);
    }
    this.endPause();
    this.sendRoom();
    this.update();
    return null;
  }

  /** Arayı bitirir; süren sıranın kalan süresi aradan önceki kadardır. */
  private endPause(): void {
    if (this.pausedBy === null) return;
    const { seat, at } = this.pausedBy;
    const ms = this.now() - at;
    this.pausedBy = null;
    this.pausedMs.set(seat, (this.pausedMs.get(seat) ?? 0) + ms);
    this.turnEndsAt += ms;
  }

  private pauseInfo(): RoomPause | null {
    if (this.pausedBy === null) return null;
    const { seat, at } = this.pausedBy;
    const ms = this.now() - at;
    return { seat, ms, skipMs: Math.max(0, this.timing.pauseSkipMs - (this.pausedMs.get(seat) ?? 0) - ms) };
  }

  private beginMatch(): void {
    this.pausedBy = null;
    this.pausedMs.clear();
    this.quits.length = 0;
    this.settledRating = false;
    this.changes = null;
    this.newGame();
  }

  // ------------------------------------------------------------ oyun akışı

  /** Durum değişti: sıradakini planla, herkese güncel görüşü gönder. */
  protected update(): void {
    this.schedule();
    this.sendGame();
  }

  protected clearStep(): void {
    if (this.stepTimer !== null) clearTimeout(this.stepTimer);
    this.stepTimer = null;
    this.step++;
  }

  protected later(ms: number, fn: () => void): void {
    const step = this.step;
    this.stepTimer = setTimeout(() => {
      this.stepTimer = null;
      if (step === this.step && !this.closed) this.guard(fn);
    }, Math.max(0, ms));
  }

  // ------------------------------------------------------------ sıra süresi ve oyalayan oyuncu

  /**
   * İnsanın sıra süresini belirler. Sıra aynı oyuncuda sürüyorsa (taş çekti, şimdi atacak) süre baştan
   * başlamaz. "Yok" seçiliyse ekranda süre görünmez ama `NO_LIMIT_CAP_SECONDS` sonra yapay zekâ oynar.
   * `factor`: uzun düşünülen karar (King'de kontrat seçimi) sürenin katını alır.
   * `expired`: bu sıranın süresi zaten doldu, kalan adımları da yapay zekâ hemen oynar.
   */
  protected turnWindow(actor: number, hold: number, factor = 1): { ms: number; shown: boolean; expired: boolean } {
    const now = this.now();
    const sameTurn = hold === 0 && this.turnOwner === actor && this.turnFactor === factor;
    if (sameTurn && this.turnExpired) return { ms: this.botDelay(), shown: false, expired: true };
    const seconds = (this.turnSeconds > 0 ? this.turnSeconds : NO_LIMIT_CAP_SECONDS) * factor;
    const ms = sameTurn && this.turnEndsAt > now ? Math.max(this.turnEndsAt - now, MIN_TURN_REST_MS) : hold + seconds * 1000;
    this.turnOwner = actor;
    this.turnFactor = factor;
    this.turnEndsAt = now + ms;
    this.turnExpired = false;
    return { ms, shown: this.turnSeconds > 0, expired: false };
  }

  /** Sıra bir yapay zekâya ya da ele geçti. */
  protected endTurnWindow(): void {
    this.turnOwner = null;
    this.turnExpired = false;
  }

  /** El özetinde "hazır" beklemesi: süre "Yok" olsa da sınırlı. */
  protected readyWindowMs(): number {
    return this.turnSeconds > 0 ? this.timing.readyMs : NO_LIMIT_CAP_SECONDS * 1000;
  }

  /** İnsanın süresi doldu (yerine yapay zekâ oynayacak). Üst üste `IDLE_STRIKES` kez olursa uzakta sayılır. */
  protected timedOut(seat: number): void {
    const count = (this.strikes.get(seat) ?? 0) + 1;
    this.strikes.set(seat, count);
    this.turnExpired = this.turnOwner === seat;
    const slot = this.seats[seat];
    if (count >= IDLE_STRIKES && slot?.kind === "human" && !slot.away) {
      slot.away = true;
      this.sendRoom();
    }
  }

  /** Oyuncu kendisi bir şey yaptı: süre aşımı sayacı sıfırlanır; süre aşımıyla uzaktaysa masaya döner. */
  private active(seat: number, back: boolean): void {
    this.strikes.delete(seat);
    const slot = this.seats[seat];
    if (slot?.kind === "human" && slot.away && !slot.left && slot.conn !== null && slot.graceTimer === null) {
      slot.away = slot.resting = false;
      this.sendRoomSoon(slot.conn);
      if (this.phase === "playing") this.update();
    } else if (back && this.hasGame) {
      this.sendGameTo(seat);
    }
  }

  /**
   * Partiyi güç puanına işler (bir kez). `places`: koltuk başına sıralama; parti yarıda kaldıysa null, o zaman
   * yalnız masadan kalkanlar kalanlara yenilmiş sayılır.
   */
  private settleRating(places: readonly number[] | null): void {
    if (this.settledRating || this.ratings === null) return;
    this.settledRating = true;
    const results = this.seats.map((slot, seat): SeatResult => {
      const human = slot.kind === "human";
      const quit = this.quits.indexOf(seat);
      return { id: human ? slot.player : null, bot: human ? null : this.botLevel, team: this.teamOf(seat), place: places?.[seat] ?? null, quit: quit === -1 ? null : quit, away: human && slot.away };
    });
    this.changes = this.ratings.settle(this.kind, results);
    this.changes?.forEach((change, seat) => {
      if (change !== null) this.sendRatings(seat);
    });
  }

  /** Oyuncunun kendi puanlarını kendisine gönderir. */
  private sendRatings(seat: number): void {
    const slot = this.seats[seat];
    if (this.ratings !== null && slot?.kind === "human" && slot.player !== null) slot.conn?.send({ type: "ratings", ratings: this.ratings.of(slot.player) });
  }

  /** Parti bitti: kazananları seriye (rövanş skoru) ve sıralamayı güç puanına yazar. */
  protected recordResult(winners: readonly number[], places: readonly number[]): void {
    this.settleRating(places);
    this.matches++;
    for (const seat of winners) if (seat >= 0 && seat < this.series.length) this.series[seat]!++;
  }

  /** Oda bilgisinin oyundan bağımsız ek alanları. */
  protected extraInfo(): { series: readonly number[]; matches: number; rematchAsks: readonly number[]; rematchMs: number | null; pause?: RoomPause; changes?: readonly (RatingChange | null)[] } {
    const pause = this.pauseInfo();
    return {
      series: [...this.series],
      matches: this.matches,
      rematchAsks: [...this.rematchAsks],
      rematchMs: this.rematchAt === null ? null : Math.max(0, this.rematchAt - this.now()),
      ...(pause !== null ? { pause } : {}),
      ...(this.changes !== null ? { changes: this.changes } : {}),
    };
  }

  /** Yerine yapay zekâ oynayan koltuk mu. */
  protected automated(seat: number): boolean {
    const slot = this.seats[seat]!;
    return slot.kind !== "human" || slot.away;
  }

  /** Kararı beklenen insanlar: bağlı ya da bağlantısı yeni kopmuş, uzakta değil. */
  protected activeHumans(): number[] {
    return this.indices().filter((s) => !this.automated(s));
  }

  private indices(): number[] {
    return this.seats.map((_, i) => i);
  }

  private humans(): number[] {
    return this.indices().filter((s) => this.seats[s]!.kind === "human");
  }

  protected botDelay(): number {
    const { botMinMs, botMaxMs } = this.timing;
    return botMinMs + this.random() * (botMaxMs - botMinMs);
  }

  protected seed(): number {
    return Math.floor(this.random() * 2 ** 32) >>> 0;
  }

  /** Bağlı oyuncu sayısı değişti: kimse kalmadıysa kapanma süresi başlar. */
  private connectionsChanged(): void {
    const connected = this.seats.some((s) => s.kind === "human" && s.conn !== null);
    if (connected && this.idleTimer !== null) {
      clearTimeout(this.idleTimer);
      this.idleTimer = null;
    } else if (!connected && this.idleTimer === null) {
      this.idleTimer = setTimeout(() => this.close(), this.halted ? this.timing.pausedIdleMs : this.timing.idleMs);
    }
  }

  // ------------------------------------------------------------ gönderim

  protected seatStatuses(): SeatStatus[] {
    return this.seats.map((slot): SeatStatus => {
      if (slot.kind === "human") return { kind: "human", name: slot.name, connected: slot.conn !== null, away: slot.away, ...(slot.resting ? { resting: true } : {}), ...(slot.left ? { left: true } : {}), ...(this.ratings !== null && slot.player !== null ? { rating: this.ratings.seat(slot.player, this.kind) } : {}) };
      if (slot.kind === "bot") return { kind: "bot", level: this.botLevel };
      return { kind: "empty" };
    });
  }

  protected connOf(seat: number): Conn | null {
    const slot = this.seats[seat]!;
    return slot.kind === "human" ? slot.conn : null;
  }

  /**
   * Oda bilgisi değişti. Kalabalık odada herkese her değişiklikte değil, toplu gider; `first` (değişikliği yapan)
   * hemen alır.
   */
  private sendRoomSoon(first: Conn | null = null): void {
    if (this.seats.length <= CROWD) return this.sendRoom();
    first?.send({ type: "room", room: this.info() });
    this.roomTimer ??= setTimeout(() => this.guard(() => this.sendRoom()), CROWD_SEND_MS);
  }

  protected sendRoom(): void {
    if (this.roomTimer !== null) clearTimeout(this.roomTimer);
    this.roomTimer = null;
    const message: ServerMessage = { type: "room", room: this.info() };
    for (const slot of this.seats) if (slot.kind === "human") slot.conn?.send(message);
  }

  protected sendGame(): void {
    this.seats.forEach((_, seat) => this.sendGameTo(seat));
  }
}
