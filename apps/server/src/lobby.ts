/**
 * Lobi: çevrimiçi oyuncular ve oyun teklifleri (docs/SPEC.md §11 "Lobi"). Oyun türünden
 * bağımsızdır; teklifin gerçekten bir odaya çağrı olduğunu `acceptsInvite` doğrular.
 *
 * Her şey bellekte. Oyuncu kodu cihaz anahtarından türetildiği için kalıcı kayıt gerekmez.
 */
import { createHash, randomInt } from "node:crypto";
import {
  CARRY_CODE_LENGTH,
  CARRY_TTL_MS,
  INVITE_TTL_MS,
  MAX_LISTED_PLAYERS,
  PLAYER_CODE_LENGTH,
  PROTOCOL_VERSION,
  outgoingInvitesFor,
  type ErrorCode,
  type GameKind,
  type InviteResult,
  type LobbyClientMessage,
  type LobbyPlayer,
  type PlayerStatus,
} from "@king/protocol";
import type { Ratings } from "./ratings.js";
import type { Conn } from "./room.js";

export interface LobbyOptions {
  /** 16 onaltılık karakterlik teklif kimliği üretici. */
  readonly id: () => string;
  /** Teklif edilen oda gerçekten gönderenin mi ve hâlâ boş koltuğu var mı. */
  readonly acceptsInvite: (room: string, token: string) => boolean;
  readonly inviteTtlMs?: number;
  /** Bağlantısı kopan oyuncuya gelen teklifler bu kadar bekler (telefonda uygulama değiştirmek koparır). */
  readonly goneGraceMs?: number;
  readonly now?: () => number;
  /** Sayı ve liste yayınları en çok bu sıklıkta (ms). */
  readonly broadcastMs?: number;
  /** Güç puanları: listede unvan, oyuncuya kendi puanları. */
  readonly ratings?: Ratings;
}

/** Bir adresten bir saatte en çok bu kadar yanlış taşıma kodu denenir. */
export const MAX_WRONG_CARRY = 10;

interface Member {
  readonly conn: Conn;
  readonly id: string;
  readonly code: string;
  name: string | null;
  status: PlayerStatus;
  watching: boolean;
}

/** Taraflar kimlikle tutulur: bağlantı kopup yenilense de teklif yaşar. */
interface Invite {
  readonly id: string;
  from: LobbyPlayer;
  to: LobbyPlayer;
  readonly expiresAt: number;
  readonly game: GameKind;
  readonly room: string;
  readonly timer: ReturnType<typeof setTimeout>;
}

/** Cihaz anahtarından herkese görünen oyuncu kodu ("48213"). */
export function playerCode(secret: string): string {
  const digest = createHash("sha256").update(`king-player:${secret}`).digest();
  return String(digest.readUInt32BE(0) % 10 ** PLAYER_CODE_LENGTH).padStart(PLAYER_CODE_LENGTH, "0");
}

/** Cihaz anahtarından değişmeyen oyuncu kimliği. Anahtara geri dönülemez. */
export function playerId(secret: string): string {
  return createHash("sha256").update(`king-lobby-id:${secret}`).digest("hex").slice(0, 16);
}

export class Lobby {
  private readonly members = new Map<Conn, Member>();
  private readonly byId = new Map<string, Member>();
  private readonly invites = new Map<string, Invite>();
  private readonly options: LobbyOptions;
  private readonly goneTimers = new Map<string, ReturnType<typeof setTimeout>>();
  /** Taşıma kodu → anahtar (tek kullanımlık, kısa ömürlü). */
  private readonly carries = new Map<string, { readonly secret: string; readonly expiresAt: number }>();
  /** Adres → yanlış kod denemeleri. */
  private readonly wrongCarry = new Map<string, { count: number; readonly until: number }>();
  private broadcastTimer: ReturnType<typeof setTimeout> | null = null;

  constructor(options: LobbyOptions) {
    this.options = options;
    if (options.ratings) options.ratings.onChange = (id) => this.ratingChanged(id);
  }

  get count(): number {
    return this.members.size;
  }

  /** Doğrulanmış lobi mesajı; hata olursa bağlantıya `error` gider. */
  message(conn: Conn, message: LobbyClientMessage): void {
    const error = this.route(conn, message);
    if (error !== null) conn.send({ type: "error", code: error });
  }

  disconnect(conn: Conn): void {
    const member = this.members.get(conn);
    if (!member) return;
    this.members.delete(conn);
    this.byId.delete(member.id);
    // Gönderdikleri odasıyla birlikte yaşar (`dropRoom`); aldıkları kısa süre dönmesini bekler.
    if ([...this.invites.values()].some((i) => i.to.id === member.id)) {
      this.clearGone(member.id);
      this.goneTimers.set(
        member.id,
        setTimeout(() => {
          this.goneTimers.delete(member.id);
          this.closeInvites((i) => i.to.id === member.id, "gone");
        }, this.options.goneGraceMs ?? 60_000),
      );
    }
    this.scheduleBroadcast();
  }

  /** Oda kapandı ya da oyun başladı: o odaya çağrılar düşer. */
  dropRoom(room: string): void {
    this.closeInvites((i) => i.room === room, "cancelled");
  }

  close(): void {
    if (this.broadcastTimer !== null) clearTimeout(this.broadcastTimer);
    this.broadcastTimer = null;
    for (const invite of this.invites.values()) clearTimeout(invite.timer);
    for (const timer of this.goneTimers.values()) clearTimeout(timer);
    this.goneTimers.clear();
    this.invites.clear();
  }

  private route(conn: Conn, message: LobbyClientMessage): ErrorCode | null {
    if (message.type === "hello") return this.hello(conn, message);
    const me = this.members.get(conn);
    if (!me) return "notInRoom";
    switch (message.type) {
      case "profile":
        me.name = message.name;
        me.status = message.status;
        this.scheduleBroadcast();
        return null;
      case "watch":
        me.watching = message.on;
        if (me.watching) this.sendPlayers(me);
        return null;
      case "invite":
        return this.invite(me, message);
      case "inviteReply": {
        const invite = this.invites.get(message.invite);
        if (!invite || invite.to.id !== me.id) return "notFound";
        this.closeInvite(invite, message.accept ? "accepted" : "declined");
        return null;
      }
      case "inviteCancel": {
        const invite = this.invites.get(message.invite);
        if (!invite || invite.from.id !== me.id) return "notFound";
        this.closeInvite(invite, "cancelled");
        return null;
      }
      case "carry": {
        if (playerId(message.secret) !== me.id) return "notAllowed";
        const now = this.now();
        // Önceki kod ve süresi dolanlar düşer: oyuncu başına tek geçerli kod.
        for (const [code, c] of this.carries) if (c.secret === message.secret || c.expiresAt <= now) this.carries.delete(code);
        let code: string;
        do code = String(randomInt(10 ** CARRY_CODE_LENGTH)).padStart(CARRY_CODE_LENGTH, "0");
        while (this.carries.has(code));
        this.carries.set(code, { secret: message.secret, expiresAt: now + CARRY_TTL_MS });
        conn.send({ type: "carryCode", code, ttlMs: CARRY_TTL_MS });
        return null;
      }
      case "claim":
        this.claim(conn, message.code);
        return null;
    }
  }

  /** Taşıma kodu girildi: doğruysa anahtar bir kez verilir. Tahmin denemesi adres başına sınırlı. */
  private claim(conn: Conn, code: string): void {
    const now = this.now();
    const ip = conn.ip ?? "?";
    for (const [key, w] of this.wrongCarry) if (w.until <= now) this.wrongCarry.delete(key);
    const wrong = this.wrongCarry.get(ip);
    if (wrong !== undefined && wrong.count >= MAX_WRONG_CARRY) return conn.send({ type: "claimFailed", reason: "tooMany" });
    const carry = this.carries.get(code);
    if (carry === undefined || carry.expiresAt <= now) {
      if (wrong) wrong.count++;
      else this.wrongCarry.set(ip, { count: 1, until: now + 60 * 60_000 });
      return conn.send({ type: "claimFailed", reason: "notFound" });
    }
    this.carries.delete(code);
    conn.send({ type: "claimed", secret: carry.secret });
  }

  /** Oyuncunun puanı değişti: kendisine yeni puanları, izleyenlere yeni liste. */
  private ratingChanged(id: string): void {
    const member = this.byId.get(id);
    if (!member) return;
    this.sendRatings(member);
    this.scheduleBroadcast();
  }

  private sendRatings(member: Member): void {
    if (this.options.ratings) member.conn.send({ type: "ratings", ratings: this.options.ratings.of(member.id) });
  }

  private hello(conn: Conn, message: Extract<LobbyClientMessage, { type: "hello" }>): ErrorCode | null {
    if (message.v !== PROTOCOL_VERSION) return "version";
    if (this.members.has(conn)) return "notAllowed";
    const id = playerId(message.secret);
    // Aynı cihaz (anahtar) ikinci kez bağlandıysa eskisi düşer: listede bir kez görünsün.
    const other = this.byId.get(id);
    if (other) {
      other.conn.send({ type: "closed", reason: "replaced" });
      other.conn.close();
      this.disconnect(other.conn);
    }
    this.clearGone(id);
    const member: Member = {
      conn,
      id,
      code: playerCode(message.secret),
      name: message.name,
      status: message.status,
      watching: false,
    };
    this.members.set(conn, member);
    this.byId.set(member.id, member);
    conn.send({ type: "lobbyWelcome", me: this.publicOf(member) });
    this.sendRatings(member);
    conn.send({ type: "lobbyCount", count: this.members.size });
    // Bağlantı koptuysa bekleyen teklifler yeniden bildirilir.
    for (const invite of this.invites.values()) {
      if (invite.to.id === id) this.sendInvited(invite);
      else if (invite.from.id === id) conn.send({ type: "inviteSent", invite: invite.id, to: invite.to });
    }
    this.scheduleBroadcast();
    return null;
  }

  private invite(me: Member, message: Extract<LobbyClientMessage, { type: "invite" }>): ErrorCode | null {
    const to = this.byId.get(message.to);
    if (!to || to === me) return "notFound";
    if (!this.options.acceptsInvite(message.room, message.token)) return "notAllowed";
    const mine = [...this.invites.values()].filter((i) => i.from.id === me.id);
    // Meşgul oyuncuya da gider: davet kutusunda bekler, oyununu bölmez.
    if (mine.some((i) => i.to.id === to.id)) return "busy";
    if (mine.length >= outgoingInvitesFor(message.game)) return "notAllowed";
    const ttl = this.options.inviteTtlMs ?? INVITE_TTL_MS;
    const id = this.uniqueId();
    const invite: Invite = {
      id,
      from: this.publicOf(me),
      to: this.publicOf(to),
      expiresAt: this.now() + ttl,
      game: message.game,
      room: message.room,
      timer: setTimeout(() => this.closeInvite(invite, "expired"), ttl),
    };
    this.invites.set(id, invite);
    me.conn.send({ type: "inviteSent", invite: id, to: invite.to });
    this.sendInvited(invite);
    return null;
  }

  private now(): number {
    return (this.options.now ?? Date.now)();
  }

  private sendInvited({ id, from, to, game, room, expiresAt }: Invite): void {
    this.byId.get(to.id)?.conn.send({ type: "invited", invite: { id, from, game, room, ttlMs: Math.max(1, expiresAt - this.now()) } });
  }

  private clearGone(playerId: string): void {
    const timer = this.goneTimers.get(playerId);
    if (timer !== undefined) clearTimeout(timer);
    this.goneTimers.delete(playerId);
  }

  private closeInvites(match: (invite: Invite) => boolean, result: InviteResult): void {
    for (const invite of [...this.invites.values()]) if (match(invite)) this.closeInvite(invite, result);
  }

  private closeInvite(invite: Invite, result: InviteResult): void {
    if (!this.invites.delete(invite.id)) return;
    clearTimeout(invite.timer);
    this.byId.get(invite.from.id)?.conn.send({ type: "inviteResult", invite: invite.id, to: invite.to.id, result });
    // Kabul/ret davet edilenin kendi kararı; öteki durumlarda onun ekranındaki teklif kaldırılır.
    if (result !== "accepted" && result !== "declined") this.byId.get(invite.to.id)?.conn.send({ type: "inviteGone", invite: invite.id });
  }

  private publicOf(m: Member): LobbyPlayer {
    const rating = this.options.ratings?.of(m.id);
    return { id: m.id, code: m.code, name: m.name, status: m.status, ...(rating ? { total: rating.total, title: rating.title } : {}) };
  }

  private uniqueId(): string {
    for (;;) {
      const id = this.options.id();
      if (!this.invites.has(id)) return id;
    }
  }

  /** Sayı herkese, liste izleyenlere; sık değişimler tek yayında birleşir. */
  private scheduleBroadcast(): void {
    if (this.broadcastTimer !== null) return;
    this.broadcastTimer = setTimeout(() => {
      this.broadcastTimer = null;
      const count = this.members.size;
      for (const m of this.members.values()) {
        if (m.watching) this.sendPlayers(m);
        else m.conn.send({ type: "lobbyCount", count });
      }
    }, this.options.broadcastMs ?? 500);
  }

  private sendPlayers(to: Member): void {
    const order: Record<PlayerStatus, number> = { idle: 0, lobby: 1, playing: 2 };
    const players = [...this.members.values()]
      .filter((m) => m !== to)
      .sort((a, b) => order[a.status] - order[b.status] || (a.name ?? "~").localeCompare(b.name ?? "~", "tr") || a.code.localeCompare(b.code))
      .slice(0, MAX_LISTED_PLAYERS)
      .map((m) => this.publicOf(m));
    to.conn.send({ type: "lobbyPlayers", count: this.members.size, players });
  }
}
