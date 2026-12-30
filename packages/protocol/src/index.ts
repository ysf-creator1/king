/**
 * Çevrimiçi oyun (M7, docs/SPEC.md §11) mesajları. İstemci ve sunucu bu dosyayı ortak kullanır.
 *
 * Sunucu yetkilidir: oyun durumu yalnız sunucuda durur, her istemciye yalnız kendi `PlayerView`'u
 * gider. Bu paket bu yüzden yalnız `@king/engine/view` görür (eslint.config.js); `GameState`'i
 * taşıyan bir mesaj tanımlanamaz.
 *
 * Ağdan gelen her şey güvenilmezdir: `parseClientMessage` bilinmeyen alanları atar, türleri ve
 * sınırları denetler, masa kurallarını motorun `validateRules`'ı ile doğrular.
 */
import {
  CONTRACT_KINDS,
  SUITS,
  isCardId,
  validateRules,
  type CardId,
  type ContractKind,
  type GameEvent,
  type PerSeat,
  type PlayerView,
  type Seat,
  type Suit,
  type TableRules,
} from "@king/engine/view";
import {
  GAME_KINDS,
  LOBBY_SERVER_TYPES,
  PLAYER_STATUSES,
  isLobbyId,
  isLobbySecret,
  type GameKind,
  type LobbyClientMessage,
  type LobbyServerMessage,
  type ModuleGameKind,
} from "./lobby.js";
import { normalizeCarryCode, readRatings, type RatingChange, type SeatRating } from "./rating.js";
import { isReactionId, type ReactionId } from "./reactions.js";

/** İstemci ile sunucu aynı sürümü konuşmazsa sunucu `version` hatası verir (sayfa yenilenmeli). */
export const PROTOCOL_VERSION = 3;
export const ROOM_CODE_LENGTH = 6;
export const NAME_MAX_LENGTH = 16;
/** Tek mesajın en büyük boyu (bayt). En büyük istemci mesajı `create` (≈ 1 KB). */
export const MAX_CLIENT_MESSAGE_BYTES = 16 * 1024;
/** Sesli mesajın en uzun süresi (ms). İstemci kaydı bu sürede keser. */
export const VOICE_MAX_MS = 10_000;
/** Sesli mesajın base64 sesi en çok bu kadar karakter (≈ 190 KB ses; 10 sn, 32–128 kbps). */
export const VOICE_MAX_AUDIO_CHARS = 256 * 1024;
/** Sesli mesaj dahil en büyük istemci mesajı (WebSocket `maxPayload`). */
export const MAX_VOICE_MESSAGE_BYTES = VOICE_MAX_AUDIO_CHARS + 1024;
/** Kabul edilen ses biçimleri (MediaRecorder: Safari mp4/AAC, Chrome/Firefox webm ya da ogg/Opus). */
const VOICE_MIME = /^audio\/(mp4|webm|ogg|aac|mpeg)(;\s?codecs="?[a-z0-9.]{1,16}"?)?$/;
/** Bir odada en çok kişi (açık oda: Kelime Yarışı). Oyunun kendi sınırını sunucudaki modül koyar. */
export const MAX_SEATS = 100;
/** Bundan kalabalık odada sesli mesaj kapalı: her mesaj herkese iletilir. */
export const VOICE_MAX_SEATS = 8;
/** `create` ve `join` ile giden "yakında gördüğüm sorular" listesinin en uzunu (`MAX_CLIENT_MESSAGE_BYTES` sınırına sığar). */
export const MAX_SEEN = 1000;
/** Sıra süresi seçenekleri (saniye); 0: süre yok. */
export const TURN_SECONDS = [0, 15, 30, 60] as const;
export type TurnSeconds = (typeof TURN_SECONDS)[number];
export const DEFAULT_TURN_SECONDS: TurnSeconds = 30;

/** Boş koltuklara oturan yapay zekânın seviyesi (`@king/ai` Difficulty ile aynı). */
export const BOT_LEVELS = ["easy", "medium", "hard", "expert"] as const;
export type BotLevel = (typeof BOT_LEVELS)[number];

// ---------------------------------------------------------------- istemci → sunucu

export type ClientMessage = GameClientMessage | LobbyClientMessage;

/** Oyun kimliği → kural sürümü (8 onaltılık hane). */
export type GameVersionMap = Readonly<Record<string, string>>;

interface CreateCommon {
  readonly type: "create";
  readonly v: number;
  /** Uygulamanın oyun sürümleri (`GAME_VERSIONS`); odanın oyununda sunucununkiyle aynı değilse `gameVersion` hatası. */
  readonly gv?: GameVersionMap;
  readonly name: string;
  readonly botLevel: BotLevel;
  readonly turnSeconds: TurnSeconds;
  /** Bu oyuncuya yakın saatlerde sorulanlar, eskiden yeniye (kelime yarışı): oda bunları yeniden sormaz. */
  readonly seen?: readonly string[];
  /** Cihaz anahtarı (lobidekiyle aynı): güç puanı bu kimliğe yazılır. Başka oyuncuya hiç gitmez. */
  readonly player?: string;
}

/** Yeni oyunların masa ayarları: ilkel değerler. Geçerliliğini oyunun modülü denetler (sunucu). */
export type ModuleRules = Readonly<Record<string, string | number | boolean>>;

export type GameClientMessage =
  | (CreateCommon & { readonly game: "king"; readonly rules: TableRules })
  | (CreateCommon & { readonly game: ModuleGameKind; readonly rules: ModuleRules; readonly players: number })
  | { readonly type: "join"; readonly v: number; readonly gv?: GameVersionMap; readonly code: string; readonly name: string; readonly seen?: readonly string[]; readonly player?: string }
  /** Kopan bağlantıdan sonra aynı koltuğa dönüş (jeton cihazda saklanır). */
  | { readonly type: "resume"; readonly v: number; readonly gv?: GameVersionMap; readonly code: string; readonly token: string }
  /** Kurucu, oyun başlamadan bir oyuncuyu masadan çıkarır; çıkarılan bu odaya yeniden giremez. */
  | { readonly type: "kick"; readonly seat: number }
  /** Süre aşımı yüzünden yerine yapay zekâ oynayan oyuncu masaya döner. */
  | { readonly type: "back" }
  /**
   * Oyuna ara verir. `stop`: oyun herkes için durur (`RoomInfo.pause`); `bot`: oyun sürer, dönene dek
   * (`back`) yerine yapay zekâ oynar.
   */
  | { readonly type: "pause"; readonly how: PauseKind }
  /** Durdurulan oyunu sürdürür: durduran her zaman, öbürleri `RoomPause.skipMs` dolunca. */
  | { readonly type: "unpause" }
  /** Güncel oda ve masa görüşünü yeniden ister (hamlesi reddedilen istemci). */
  | { readonly type: "sync" }
  /** Kurucu oyunu başlatır; boş koltuklara yapay zekâ oturur. */
  | { readonly type: "start" }
  /** Oyun başlamadan boş bir koltuğa geçer (eşli oyunlarda eşini seçmek için). Yanıt yeni koltukla `welcome`. */
  | { readonly type: "sit"; readonly seat: number }
  | { readonly type: "selectContract"; readonly contract: ContractKind; readonly trump: Suit | null }
  | { readonly type: "playCard"; readonly card: CardId }
  /** King dışındaki oyunların hamlesi; biçimini oyunun modülü okur (`parseMove`). */
  | { readonly type: "move"; readonly move: Readonly<Record<string, unknown>> }
  | { readonly type: "requestRedeal" }
  /** Yeniden dağıtım hakkı varken eli tutma kararı. */
  | { readonly type: "keepHand" }
  /** El özeti görüldü, sonraki ele hazır. */
  | { readonly type: "ready" }
  /** Parti bitti, aynı masayla bir maç daha: masadaki insanların hepsi isteyince yeni parti başlar. */
  | { readonly type: "rematch" }
  /** Odadan kesin çıkış: koltuk yapay zekâya kalır, jeton geçersizleşir. */
  | { readonly type: "leave" }
  /**
   * Bas-konuş sesli mesajı: sunucu odadaki öbür bağlı oyunculara iletir, saklamaz.
   * `audio` base64 (en çok `VOICE_MAX_AUDIO_CHARS`), `ms` kaydın süresi.
   */
  | { readonly type: "voice"; readonly audio: string; readonly mime: string; readonly ms: number }
  /** Masada tepki (çıkartma, emoji ya da hazır laf): sunucu öbür bağlı oyunculara iletir. */
  | { readonly type: "react"; readonly r: ReactionId };

// ---------------------------------------------------------------- sunucu → istemci

export type SeatStatus =
  | { readonly kind: "empty" }
  | {
      readonly kind: "human";
      readonly name: string;
      readonly connected: boolean;
      /** Bağlantı uzun süre koptu ya da oyuncu çıktı: yerine yapay zekâ oynuyor. */
      readonly away: boolean;
      /** Uzakta olmayı kendisi seçti (`pause`, "bot"). */
      readonly resting?: boolean;
      /** Oyuncu odadan kesin çıktı (dönmeyecek). */
      readonly left?: boolean;
      /** Güç puanı (kimliği bilinen oyuncuda). */
      readonly rating?: SeatRating;
    }
  | { readonly kind: "bot"; readonly level: BotLevel };

export type RoomPhase = "lobby" | "playing" | "over";

export const PAUSE_KINDS = ["stop", "bot"] as const;
export type PauseKind = (typeof PAUSE_KINDS)[number];

/** Durdurulmuş oyun: kim durdurdu, ne kadardır bekleniyor. */
export interface RoomPause {
  readonly seat: number;
  /** Mesaj gönderilirken geçmiş olan süre (ms). */
  readonly ms: number;
  /** Öbür oyuncular bu kadar sonra beklemeden sürdürebilir (ms); 0: şimdi. */
  readonly skipMs: number;
}
/** Açık odada (yarış) bundan kalabalıksa oyun durdurulamaz: bir kişi herkesi bekletmesin. */
export const PAUSE_MAX_SEATS = 4;

interface RoomCommon {
  readonly code: string;
  readonly phase: RoomPhase;
  readonly host: number;
  readonly botLevel: BotLevel;
  readonly turnSeconds: TurnSeconds;
  /** Bu odada biten partilerde koltuk başına kazanma (rövanş skoru). Eski sunucuda yok. */
  readonly series?: readonly number[];
  /** Bu odada biten parti sayısı (berabere bitenler dahil). */
  readonly matches?: number;
  /** Parti bittikten sonra "bir maç daha" diyen koltuklar; insanların hepsi deyince parti başlar. */
  readonly rematchAsks?: readonly number[];
  /** Yeni partinin başlamasına kalan süre (ms); henüz belli değilse null. */
  readonly rematchMs?: number | null;
  /** Oyun durdurulduysa; yoksa alan yok. */
  readonly pause?: RoomPause;
  /** Biten partide koltuk başına güç puanı değişimi; sayılmayan koltukta null, sayılmayan partide alan yok. */
  readonly changes?: readonly (RatingChange | null)[];
}

export interface KingRoomInfo extends RoomCommon {
  readonly game: "king";
  readonly seats: PerSeat<SeatStatus>;
  readonly rules: TableRules;
}

export interface ModuleRoomInfo extends RoomCommon {
  readonly game: ModuleGameKind;
  /** 2–4 koltuk; açık odada gelenler kadar (en çok `MAX_SEATS`). Açık odada `empty` koltuk gösterilmez. */
  readonly seats: readonly SeatStatus[];
  readonly rules: ModuleRules;
}

export type RoomInfo = KingRoomInfo | ModuleRoomInfo;

export type WaitKind = "turn" | "redeal" | "ready";

export type ErrorCode =
  /** Mesaj okunamadı ya da şemaya uymuyor. */
  | "badMessage"
  /** İstemci başka protokol sürümünde: sayfayı yenile. */
  | "version"
  | "notFound"
  | "full"
  /** Koltuk jetonu geçersiz (oyuncu çıkmış ya da oda kapanmış). */
  | "badToken"
  | "notHost"
  /** Bu bağlantı henüz bir odada değil. */
  | "notInRoom"
  /** Eylem şu an yapılamaz (sıra başkasında, oyun başlamadı, kart yasal değil...). */
  | "notAllowed"
  | "rateLimited"
  /** Sunucudaki oda sınırı doldu. */
  | "serverFull"
  /** Lobi: teklif edilen oyuncu şu an teklif alamaz (oyunda ya da zaten teklifin var). */
  | "busy"
  /** Sesli mesaj çok sık gönderildi (koltuk başına sınır); mesaj iletilmedi. */
  | "voiceLimited"
  /** Uygulama ile sunucu bu oyunun farklı kural sürümünde (biri henüz güncellenmedi). */
  | "gameVersion"
  /** Kurucu bu oyuncuyu masadan çıkardı: bu odaya giremez. */
  | "kicked"
  /** Bu bağlantıdan çok fazla yanlış oda kodu denendi ya da bu adresten çok fazla oda/bağlantı var. */
  | "tooMany";

export type ServerMessage = GameServerMessage | LobbyServerMessage;

export type GameServerMessage =
  /** Odaya girildi: koltuk ve jeton (cihazda saklanır, `resume` için). */
  | { readonly type: "welcome"; readonly code: string; readonly seat: number; readonly token: string }
  | { readonly type: "room"; readonly room: RoomInfo }
  | {
      readonly type: "game";
      /** Bu oyuncunun gördüğü masa. Başka oyuncunun eli ASLA burada değildir. */
      readonly view: PlayerView;
      /** Son güncellemeden beri olanlar (animasyon için). Olaylar dağıtım içermez. */
      readonly events: readonly GameEvent[];
      /** Beklenen karar(lar) için kalan süre (ms); süre yoksa null. Süre dolunca yapay zekâ karar verir. */
      readonly timerMs: number | null;
      /** Kararı beklenen koltuklar; ne beklendiği `wait` alanında. */
      readonly pending: readonly Seat[];
      /**
       * `turn`: sıradaki oyuncunun kontratı ya da kartı; `redeal`: zayıf koz eli olanların yeniden
       * dağıtım kararı (bu sürede kart oynanmaz); `ready`: el özetinde "hazır" bekleniyor.
       */
      readonly wait: WaitKind | null;
    }
  /**
   * King dışındaki oyunlarda bu oyuncunun gördüğü masa (`GameModule.viewFor`). Koltuklar mutlak,
   * görüşün `me` alanı oyuncudur. Başka oyuncunun eli ASLA burada değildir.
   */
  | {
      readonly type: "table";
      readonly view: Readonly<Record<string, unknown>>;
      readonly timerMs: number | null;
      readonly pending: readonly number[];
      readonly wait: "turn" | "ready" | null;
    }
  | { readonly type: "error"; readonly code: ErrorCode }
  /** Odadaki başka bir oyuncunun sesli mesajı (`seat` mutlak koltuk). */
  | { readonly type: "voice"; readonly seat: number; readonly audio: string; readonly mime: string; readonly ms: number }
  /** Odadaki başka bir oyuncunun tepkisi (`seat` mutlak koltuk). */
  | { readonly type: "react"; readonly seat: number; readonly r: ReactionId }
  /**
   * Sunucu bu bağlantıyı kapatıyor. `replaced`: aynı koltuk başka bir bağlantıdan alındı;
   * `kicked`: kurucu masadan çıkardı; `error`: masada beklenmeyen bir sorun çıktı, oda kapandı.
   */
  | { readonly type: "closed"; readonly reason: "left" | "expired" | "replaced" | "kicked" | "error" };

// ---------------------------------------------------------------- doğrulama

type Json = Record<string, unknown>;

const isObject = (v: unknown): v is Json => typeof v === "object" && v !== null && !Array.isArray(v);
const oneOf = <T>(value: unknown, options: readonly T[]): value is T => options.includes(value as T);

/** Ayarlardaki bilinen alanları kopyalar ve doğrular; geçersizse null. */
export function sanitizeRules(raw: unknown): TableRules | null {
  if (!isObject(raw) || !isObject(raw.scores) || !Array.isArray(raw.naturelOrder)) return null;
  const scores = Object.fromEntries(CONTRACT_KINDS.map((k) => [k, (raw.scores as Json)[k]]));
  const rules = {
    direction: raw.direction,
    selectionMode: raw.selectionMode,
    naturelOrder: [...raw.naturelOrder],
    maxPerPenalty: raw.maxPerPenalty,
    firstSelector: raw.firstSelector,
    firstHandsPenaltyOnly: raw.firstHandsPenaltyOnly,
    trumpMustRuff: raw.trumpMustRuff,
    trumpMustOvertake: raw.trumpMustOvertake,
    overtakeScope: raw.overtakeScope,
    noTrumpLeadUntilBroken: raw.noTrumpLeadUntilBroken,
    kingEndsGame: raw.kingEndsGame,
    misdealIfWeakTrumpHand: raw.misdealIfWeakTrumpHand,
    penaltyMustOvertake: raw.penaltyMustOvertake,
    noHeartLeadUntilBroken: raw.noHeartLeadUntilBroken,
    mustDiscardPenaltyWhenVoid: raw.mustDiscardPenaltyWhenVoid,
    mustDropPenaltyWhenBeaten: raw.mustDropPenaltyWhenBeaten,
    endWhenPenaltiesGone: raw.endWhenPenaltiesGone,
    scores,
  } as unknown as TableRules;
  if (validateRules(rules).length > 0) return null;
  // Puanlar sonlu olmalı (validateRules) ve makul büyüklükte: toplamlar ekranda okunur kalsın.
  if (Object.values(rules.scores).some((s) => Math.abs(s) > 10_000)) return null;
  return rules;
}

/** Metin ayarın en uzunu: çoklu seçim virgülle birleşir (Kelime Yarışı'nda 15 kategori ≈ 90 karakter). */
const MAX_RULE_TEXT = 256;

/** Yeni oyunların ayarları: yalnız ilkel değerli, az sayıda alan. Anlamını sunucuda modül denetler. */
function moduleRules(raw: unknown): ModuleRules | null {
  if (!isObject(raw)) return null;
  const entries = Object.entries(raw);
  const primitive = (v: unknown) => typeof v === "boolean" || (typeof v === "number" && Number.isFinite(v)) || (typeof v === "string" && v.length <= MAX_RULE_TEXT);
  return entries.length <= 24 && entries.every(([, v]) => primitive(v)) ? (Object.fromEntries(entries) as ModuleRules) : null;
}

/**
 * Takma adı temizler: denetim karakterleri atılır, boşluklar teke iner, en çok 16 karakter.
 * Boş kalırsa null.
 */
export function cleanName(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const text = raw
    .normalize("NFC")
    .replace(/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/gu, "")
    .replace(/\s+/gu, " ")
    .trim();
  const chars = Array.from(text).slice(0, NAME_MAX_LENGTH).join("").trim();
  return chars.length > 0 ? chars : null;
}

/** "123 456", "123-456" gibi yazımlardan 6 haneli oda kodu; geçersizse null. */
export function normalizeCode(raw: unknown): string | null {
  if (typeof raw !== "string" || raw.length > 32) return null;
  const digits = raw.replace(/[\s-]/g, "");
  return new RegExp(`^\\d{${ROOM_CODE_LENGTH}}$`).test(digits) ? digits : null;
}

const isBase64 = (v: string) => /^[A-Za-z0-9+/]+={0,2}$/.test(v) && v.length % 4 === 0;

/** Oyun sürümleri: oyun → 8 onaltılık hane (bkz. `GAME_VERSIONS`). Bozuksa yok sayılır. */
const gvOf = (v: unknown): { gv?: GameVersionMap } => {
  if (!isObject(v)) return {};
  const entries = Object.entries(v);
  if (entries.length > 24 || !entries.every(([k, x]) => k.length <= 24 && typeof x === "string" && /^[0-9a-f]{8}$/.test(x))) return {};
  return { gv: Object.fromEntries(entries) as GameVersionMap };
};

const seenOf = (v: unknown): { seen?: readonly string[] } =>
  Array.isArray(v) && v.length > 0 && v.length <= MAX_SEEN && v.every((x) => typeof x === "string" && x.length <= 12) ? { seen: v as string[] } : {};

const playerOf = (v: unknown): { player?: string } => (isLobbySecret(v) ? { player: v } : {});

const isSeat = (v: unknown): v is number => typeof v === "number" && Number.isInteger(v) && v >= 0 && v < MAX_SEATS;

const isToken = (v: unknown): v is string => typeof v === "string" && /^[0-9a-f]{32}$/.test(v);

/** Sunucunun ürettiği koltuk jetonu biçimi (128 bit, onaltılık). */
export function isSeatToken(v: unknown): v is string {
  return isToken(v);
}

/**
 * Ağdan gelen istemci mesajını okur. Geçersizse null. Dönen nesne yalnız bilinen alanları taşır.
 * Sürüm denetimi (`v`) çağırana kalır: yanlış sürüm geçerli bir mesajdır, `version` hatası alır.
 */
export function parseClientMessage(data: string): ClientMessage | null {
  if (data.length > MAX_VOICE_MESSAGE_BYTES) return null;
  // Büyük mesaj yalnız sesli mesaj olabilir: ayrıştırmadan önce ucuz denetim (istemci `type`'ı başa yazar).
  if (data.length > MAX_CLIENT_MESSAGE_BYTES && !data.startsWith('{"type":"voice"')) return null;
  let raw: unknown;
  try {
    raw = JSON.parse(data);
  } catch {
    return null;
  }
  if (!isObject(raw)) return null;
  // Yalnız sesli mesaj büyük olabilir.
  if (raw.type !== "voice" && data.length > MAX_CLIENT_MESSAGE_BYTES) return null;
  const v = raw.v;
  const versioned = typeof v === "number" && Number.isInteger(v);
  switch (raw.type) {
    case "create": {
      const name = cleanName(raw.name);
      // İlk sürümün `create` mesajında oyun alanı yoktu: King sayılır (ardından `version` hatası alır).
      const game: unknown = raw.game ?? "king";
      if (!versioned || name === null || !oneOf<GameKind>(game, GAME_KINDS)) return null;
      if (!oneOf(raw.botLevel, BOT_LEVELS) || !oneOf(raw.turnSeconds, TURN_SECONDS)) return null;
      const common = { type: "create", v, ...gvOf(raw.gv), name, botLevel: raw.botLevel, turnSeconds: raw.turnSeconds, ...seenOf(raw.seen), ...playerOf(raw.player) } as const;
      if (game === "king") {
        const rules = sanitizeRules(raw.rules);
        return rules === null ? null : { ...common, game, rules };
      }
      const rules = moduleRules(raw.rules);
      if (rules === null || !oneOf(raw.players, [2, 3, 4])) return null;
      return { ...common, game, rules, players: raw.players };
    }
    case "move":
      return isObject(raw.move) ? { type: "move", move: raw.move } : null;
    case "join": {
      const name = cleanName(raw.name);
      const code = normalizeCode(raw.code);
      if (!versioned || name === null || code === null) return null;
      return { type: "join", v, ...gvOf(raw.gv), code, name, ...seenOf(raw.seen), ...playerOf(raw.player) };
    }
    case "resume": {
      const code = normalizeCode(raw.code);
      if (!versioned || code === null || !isToken(raw.token)) return null;
      return { type: "resume", v, ...gvOf(raw.gv), code, token: raw.token };
    }
    case "selectContract": {
      if (!oneOf(raw.contract, CONTRACT_KINDS)) return null;
      const trump = raw.trump ?? null;
      if (trump !== null && !oneOf(trump, SUITS)) return null;
      return { type: "selectContract", contract: raw.contract, trump };
    }
    case "playCard":
      return isCardId(raw.card) ? { type: "playCard", card: raw.card } : null;
    case "sit":
      return isSeat(raw.seat) ? { type: "sit", seat: raw.seat } : null;
    case "kick":
      return isSeat(raw.seat) ? { type: "kick", seat: raw.seat } : null;
    case "hello": {
      if (!versioned || !isLobbySecret(raw.secret) || !oneOf(raw.status, PLAYER_STATUSES)) return null;
      const name = raw.name === null || raw.name === undefined ? null : cleanName(raw.name);
      return { type: "hello", v, secret: raw.secret, name, status: raw.status };
    }
    case "profile": {
      if (!oneOf(raw.status, PLAYER_STATUSES)) return null;
      const name = raw.name === null || raw.name === undefined ? null : cleanName(raw.name);
      return { type: "profile", name, status: raw.status };
    }
    case "watch":
      return typeof raw.on === "boolean" ? { type: "watch", on: raw.on } : null;
    case "invite": {
      const room = normalizeCode(raw.room);
      if (!isLobbyId(raw.to) || !oneOf(raw.game, GAME_KINDS) || room === null || !isToken(raw.token)) return null;
      return { type: "invite", to: raw.to, game: raw.game, room, token: raw.token };
    }
    case "inviteReply":
      return isLobbyId(raw.invite) && typeof raw.accept === "boolean" ? { type: "inviteReply", invite: raw.invite, accept: raw.accept } : null;
    case "inviteCancel":
      return isLobbyId(raw.invite) ? { type: "inviteCancel", invite: raw.invite } : null;
    case "carry":
      return isLobbySecret(raw.secret) ? { type: "carry", secret: raw.secret } : null;
    case "claim": {
      const code = normalizeCarryCode(raw.code);
      return code === null ? null : { type: "claim", code };
    }
    case "voice": {
      const { audio, mime, ms } = raw;
      if (typeof audio !== "string" || audio.length === 0 || audio.length > VOICE_MAX_AUDIO_CHARS || !isBase64(audio)) return null;
      if (typeof mime !== "string" || mime.length > 48 || !VOICE_MIME.test(mime)) return null;
      if (typeof ms !== "number" || !Number.isFinite(ms) || ms <= 0 || ms > VOICE_MAX_MS + 500) return null;
      return { type: "voice", audio, mime, ms: Math.round(ms) };
    }
    case "react":
      return isReactionId(raw.r) ? { type: "react", r: raw.r } : null;
    case "pause":
      return oneOf(raw.how, PAUSE_KINDS) ? { type: "pause", how: raw.how } : null;
    case "unpause":
    case "start":
    case "requestRedeal":
    case "keepHand":
    case "ready":
    case "rematch":
    case "leave":
    case "back":
    case "sync":
      return { type: raw.type };
    default:
      return null;
  }
}

const SERVER_TYPES = ["welcome", "room", "game", "table", "error", "closed", "voice", "react", ...LOBBY_SERVER_TYPES] as const;

/**
 * Sunucudan gelen mesajı okur (istemci tarafı). Sunucu kendi kodumuz olduğu için yalnız kaba
 * biçim denetlenir: bozuk ya da bilinmeyen mesaj null döner ve yok sayılır.
 */
export function parseServerMessage(data: unknown): ServerMessage | null {
  if (typeof data !== "string") return null;
  let raw: unknown;
  try {
    raw = JSON.parse(data);
  } catch {
    return null;
  }
  if (!isObject(raw) || !oneOf(raw.type, SERVER_TYPES)) return null;
  switch (raw.type) {
    case "welcome":
      return typeof raw.code === "string" && isSeat(raw.seat) && isToken(raw.token) ? (raw as ServerMessage) : null;
    case "room":
      return isObject(raw.room) && Array.isArray(raw.room.seats) && raw.room.seats.length >= 1 && raw.room.seats.length <= MAX_SEATS ? (raw as ServerMessage) : null;
    case "game":
      return isObject(raw.view) && Array.isArray(raw.events) && Array.isArray(raw.pending) ? (raw as ServerMessage) : null;
    case "table":
      return isObject(raw.view) && Array.isArray(raw.pending) ? (raw as ServerMessage) : null;
    case "error":
      return typeof raw.code === "string" ? (raw as ServerMessage) : null;
    case "closed":
      return typeof raw.reason === "string" ? (raw as ServerMessage) : null;
    case "voice":
      return typeof raw.seat === "number" && typeof raw.audio === "string" && typeof raw.mime === "string" && typeof raw.ms === "number" ? (raw as ServerMessage) : null;
    case "react":
      return typeof raw.seat === "number" && isReactionId(raw.r) ? (raw as ServerMessage) : null;
    case "lobbyWelcome":
      return isObject(raw.me) ? (raw as ServerMessage) : null;
    case "lobbyCount":
      return typeof raw.count === "number" ? (raw as ServerMessage) : null;
    case "lobbyPlayers":
      return typeof raw.count === "number" && Array.isArray(raw.players) ? (raw as ServerMessage) : null;
    case "invited":
      return isObject(raw.invite) && isObject(raw.invite.from) ? (raw as ServerMessage) : null;
    case "inviteGone":
    case "inviteSent":
    case "inviteResult":
      return typeof raw.invite === "string" ? (raw as ServerMessage) : null;
    case "ratings": {
      const ratings = readRatings(raw.ratings);
      return ratings === null ? null : { type: "ratings", ratings };
    }
    case "carryCode":
      return normalizeCarryCode(raw.code) !== null && typeof raw.ttlMs === "number" ? (raw as ServerMessage) : null;
    case "claimed":
      return isLobbySecret(raw.secret) ? { type: "claimed", secret: raw.secret } : null;
    case "claimFailed":
      return raw.reason === "tooMany" || raw.reason === "notFound" ? { type: "claimFailed", reason: raw.reason } : null;
  }
}
export * from "./rotate.js";
export * from "./reactions.js";
export * from "./gameVersions.js";
export * from "./lobby.js";
export * from "./rating.js";
