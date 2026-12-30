/**
 * Lobi: kimler çevrimiçi ve oyun teklifleri (docs/SPEC.md §11 "Lobi").
 *
 * Oyun türünden bağımsızdır: teklif `game` alanını taşır; bütün oyunlar aynı lobiyi kullanır.
 *
 * Kimlik: cihaz kendine 128 bitlik gizli bir anahtar üretir ve saklar. Sunucu bundan herkese
 * görünen oyuncu kodunu türetir (örn. "48213"). Kod sunucu yeniden başlasa da aynı kalır ve
 * anahtarı bilmeyen başkası o kodla görünemez. Hesap, e-posta ya da konum yoktur.
 */

import type { Ratings, TitleIndex } from "./rating.js";

/** Çevrimiçi oynanabilen oyunlar. "king" dışındakiler `@king/games` modülleridir (kimlikler aynı). */
export const GAME_KINDS = ["king", "okey", "yuzBir", "batak", "tavla", "pisti", "pisYedili", "papazKimde", "ucBesSekiz", "turnuvaTavla", "kizTavlasi", "perisan", "dama", "satranc", "domino", "kastet", "kelimeDizme", "kelimeYarisi", "ucluBatak", "wordRace"] as const;
export type GameKind = (typeof GAME_KINDS)[number];
export type ModuleGameKind = Exclude<GameKind, "king">;

/** Oyuncu kodunun hane sayısı. */
export const PLAYER_CODE_LENGTH = 5;
/** Bir teklif bu kadar sürede yanıtlanmazsa düşer. Meşgul oyuncu elini bitirip bakabilsin diye uzun. */
export const INVITE_TTL_MS = 10 * 60_000;
/** Bir oyuncunun aynı anda bekleyen en çok teklifi. Koltuktan çok kişi çağrılabilir: ilk gelen oturur. */
export const MAX_OUTGOING_INVITES = 8;
/** Açık odaya (100 kişilik yarış) daha çok kişi çağrılabilir. */
export const outgoingInvitesFor = (game: GameKind): number => (game === "kelimeYarisi" || game === "wordRace" ? 99 : MAX_OUTGOING_INVITES);
/** Listede en çok bu kadar oyuncu gönderilir. */
export const MAX_LISTED_PLAYERS = 200;

/** `idle`: menüde; `lobby`: çevrimiçi odanın lobisinde; `playing`: meşgul (çevrimiçi ya da bilgisayara karşı oyunda). */
export const PLAYER_STATUSES = ["idle", "lobby", "playing"] as const;
export type PlayerStatus = (typeof PLAYER_STATUSES)[number];

export interface LobbyPlayer {
  /** Teklif hedefi. Cihaz anahtarından türetilir: bağlantı yenilense de aynı kalır. */
  readonly id: string;
  /** Herkese görünen oyuncu kodu, anahtardan türetilir. */
  readonly code: string;
  /** Takma ad; yoksa ekranda "Oyuncu #kod" gösterilir. */
  readonly name: string | null;
  readonly status: PlayerStatus;
  /** Toplam güç puanı ve unvanı (rating.ts). Eski sunucuda yok. */
  readonly total?: number;
  readonly title?: TitleIndex;
}

export interface InviteInfo {
  readonly id: string;
  readonly from: LobbyPlayer;
  readonly game: GameKind;
  /** Katılınacak odanın kodu. */
  readonly room: string;
  /** Teklifin düşmesine kalan süre (ms). */
  readonly ttlMs: number;
}

/**
 * Teklifin sonucu. `gone`: karşı taraf çevrimdışı oldu; `cancelled`: gönderen vazgeçti, oda
 * kapandı ya da oyun başladı.
 */
export type InviteResult = "accepted" | "declined" | "expired" | "gone" | "cancelled";

export type LobbyClientMessage =
  /** Lobiye gir. Bağlantı başına bir kez; ardından `lobbyWelcome` ve bekleyen teklifler gelir. */
  | { readonly type: "hello"; readonly v: number; readonly secret: string; readonly name: string | null; readonly status: PlayerStatus }
  /** Ad ya da durum değişti. */
  | { readonly type: "profile"; readonly name: string | null; readonly status: PlayerStatus }
  /** Oyuncu listesini izle (liste açıkken). Kapalıyken yalnız sayı gelir. */
  | { readonly type: "watch"; readonly on: boolean }
  /** Teklif: gönderenin oturduğu odaya çağrı. Koltuk jetonu, gönderenin gerçekten o odada olduğunu kanıtlar. */
  | { readonly type: "invite"; readonly to: string; readonly game: GameKind; readonly room: string; readonly token: string }
  | { readonly type: "inviteReply"; readonly invite: string; readonly accept: boolean }
  | { readonly type: "inviteCancel"; readonly invite: string }
  /** Puanı başka telefona taşımak için tek kullanımlık kod ister. */
  | { readonly type: "carry"; readonly secret: string }
  /** Başka telefonun taşıma kodunu girer: yanıt `claimed` ya da hata. */
  | { readonly type: "claim"; readonly code: string };

export type LobbyServerMessage =
  | { readonly type: "lobbyWelcome"; readonly me: LobbyPlayer }
  /** Çevrimiçi oyuncu sayısı (kendin dahil). */
  | { readonly type: "lobbyCount"; readonly count: number }
  /** İzleyenlere: oyuncu listesi (kendin hariç). */
  | { readonly type: "lobbyPlayers"; readonly count: number; readonly players: readonly LobbyPlayer[] }
  /** Sana bir teklif geldi. */
  | { readonly type: "invited"; readonly invite: InviteInfo }
  /** Gelen teklif artık geçerli değil (süresi doldu, gönderen vazgeçti ya da çıktı). */
  | { readonly type: "inviteGone"; readonly invite: string }
  /** Gönderdiğin teklif iletildi. */
  | { readonly type: "inviteSent"; readonly invite: string; readonly to: LobbyPlayer }
  /** Gönderdiğin teklifin sonucu. */
  | { readonly type: "inviteResult"; readonly invite: string; readonly to: string; readonly result: InviteResult }
  /** Kendi güç puanların: lobiye ve odaya girince, bir de değişince. */
  | { readonly type: "ratings"; readonly ratings: Ratings }
  | { readonly type: "carryCode"; readonly code: string; readonly ttlMs: number }
  /** Taşıma kodu doğru: bu cihaz artık o anahtarı kullanır. */
  | { readonly type: "claimed"; readonly secret: string }
  /** Taşıma kodu yanlış ya da süresi dolmuş; `tooMany`: çok denendi. */
  | { readonly type: "claimFailed"; readonly reason: "notFound" | "tooMany" };

export const LOBBY_CLIENT_TYPES = ["hello", "profile", "watch", "invite", "inviteReply", "inviteCancel", "carry", "claim"] as const;
export const LOBBY_SERVER_TYPES = ["lobbyWelcome", "lobbyCount", "lobbyPlayers", "invited", "inviteGone", "inviteSent", "inviteResult", "ratings", "carryCode", "claimed", "claimFailed"] as const;

/** Bağlantı ve teklif kimlikleri: sunucunun ürettiği 16 onaltılık karakter. */
export function isLobbyId(v: unknown): v is string {
  return typeof v === "string" && /^[0-9a-f]{16}$/.test(v);
}

/** Cihaz anahtarı: 32 onaltılık karakter (128 bit). */
export function isLobbySecret(v: unknown): v is string {
  return typeof v === "string" && /^[0-9a-f]{32}$/.test(v);
}

/** Takma adı olmayan oyuncunun gösterimi için. */
export function isPlayerCode(v: unknown): v is string {
  return typeof v === "string" && new RegExp(`^\\d{${PLAYER_CODE_LENGTH}}$`).test(v);
}
