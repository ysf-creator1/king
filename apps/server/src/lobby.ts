/**
 * Lobi: çevrimiçi oyuncular ve oyun teklifleri (docs/SPEC.md §11 "Lobi"). Oyun türünden
 * bağımsızdır; teklifin gerçekten bir odaya çağrı olduğunu `acceptsInvite` doğrular.
 *
 * Her şey bellekte. Oyuncu kodu cihaz anahtarından türetildiği için kalıcı kayıt gerekmez.
 */
import { createHash } from "node:crypto";
import {
  INVITE_TTL_MS,
  MAX_LISTED_PLAYERS,
  MAX_OUTGOING_INVITES,
  PLAYER_CODE_LENGTH,
  PROTOCOL_VERSION,
  type ErrorCode,
  type GameKind,
  type InviteResult,
  type LobbyClientMessage,
  type LobbyPlayer,
  type PlayerStatus,
} from "@king/protocol";
import type { Conn } from "./room.js";

export interface LobbyOptions {
  /** 16 onaltılık karakterlik kimlik üretici (bağlantı ve teklif kimlikleri). */
  readonly id: () => string;
  /** Teklif edilen oda gerçekten gönderenin mi ve hâlâ boş koltuğu var mı. */
  readonly acceptsInvite: (room: string, token: string) => boolean;
  readonly inviteTtlMs?: number;
  /** Sayı ve liste yayınları en çok bu sıklıkta (ms). */
  readonly broadcastMs?: number;
}

interface Member {
  readonly conn: Conn;
  readonly id: string;
  readonly code: string;
  readonly secretHash: string;
  name: string | null;
  status: PlayerStatus;
  watching: boolean;
}

interface Invite {
  readonly id: string;
  readonly from: Member;
  readonly to: Member;
  readonly game: GameKind;
  readonly room: string;
  readonly timer: ReturnType<typeof setTimeout>;
}

/** Cihaz anahtarından herkese görünen oyuncu kodu ("48213"). */
export function playerCode(secret: string): string {
  const digest = createHash("sha256").update(`king-player:${secret}`).digest();
  return String(digest.readUInt32BE(0) % 10 ** PLAYER_CODE_LENGTH).padStart(PLAYER_CODE_LENGTH, "0");
}

export class Lobby {
  private readonly members = new Map<Conn, Member>();
  private readonly byId = new Map<string, Member>();
  private readonly invites = new Map<string, Invite>();
  private readonly options: LobbyOptions;
  private broadcastTimer: ReturnType<typeof setTimeout> | null = null;

  constructor(options: LobbyOptions) {
    this.options = options;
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
    for (const invite of [...this.invites.values()]) {
      if (invite.from === member) this.closeInvite(invite, "cancelled");
      else if (invite.to === member) this.closeInvite(invite, "gone");
    }
    this.scheduleBroadcast();
  }

  close(): void {
    if (this.broadcastTimer !== null) clearTimeout(this.broadcastTimer);
    this.broadcastTimer = null;
    for (const invite of this.invites.values()) clearTimeout(invite.timer);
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
        // Oyuna oturan oyuncuya gelen teklifler düşer.
        if (me.status === "playing") for (const invite of [...this.invites.values()]) if (invite.to === me) this.closeInvite(invite, "busy");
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
        if (!invite || invite.to !== me) return "notFound";
        this.closeInvite(invite, message.accept ? "accepted" : "declined");
        return null;
      }
      case "inviteCancel": {
        const invite = this.invites.get(message.invite);
        if (!invite || invite.from !== me) return "notFound";
        this.closeInvite(invite, "cancelled");
        return null;
      }
    }
  }

  private hello(conn: Conn, message: Extract<LobbyClientMessage, { type: "hello" }>): ErrorCode | null {
    if (message.v !== PROTOCOL_VERSION) return "version";
    if (this.members.has(conn)) return "notAllowed";
    const secretHash = createHash("sha256").update(message.secret).digest("hex");
    // Aynı cihaz (anahtar) ikinci kez bağlandıysa eskisi düşer: listede bir kez görünsün.
    for (const other of [...this.members.values()]) {
      if (other.secretHash === secretHash) {
        other.conn.send({ type: "closed", reason: "replaced" });
        other.conn.close();
        this.disconnect(other.conn);
      }
    }
    const member: Member = {
      conn,
      id: this.uniqueId(),
      code: playerCode(message.secret),
      secretHash,
      name: message.name,
      status: message.status,
      watching: false,
    };
    this.members.set(conn, member);
    this.byId.set(member.id, member);
    conn.send({ type: "lobbyWelcome", me: this.publicOf(member) });
    conn.send({ type: "lobbyCount", count: this.members.size });
    this.scheduleBroadcast();
    return null;
  }

  private invite(me: Member, message: Extract<LobbyClientMessage, { type: "invite" }>): ErrorCode | null {
    const to = this.byId.get(message.to);
    if (!to || to === me) return "notFound";
    if (!this.options.acceptsInvite(message.room, message.token)) return "notAllowed";
    const mine = [...this.invites.values()].filter((i) => i.from === me);
    if (mine.some((i) => i.to === to) || to.status === "playing") return "busy";
    if (mine.length >= MAX_OUTGOING_INVITES) return "notAllowed";
    const ttl = this.options.inviteTtlMs ?? INVITE_TTL_MS;
    const id = this.uniqueId();
    const invite: Invite = {
      id,
      from: me,
      to,
      game: message.game,
      room: message.room,
      timer: setTimeout(() => this.closeInvite(invite, "expired"), ttl),
    };
    this.invites.set(id, invite);
    me.conn.send({ type: "inviteSent", invite: id, to: this.publicOf(to) });
    to.conn.send({ type: "invited", invite: { id, from: this.publicOf(me), game: invite.game, room: invite.room, ttlMs: ttl } });
    return null;
  }

  private closeInvite(invite: Invite, result: InviteResult): void {
    if (!this.invites.delete(invite.id)) return;
    clearTimeout(invite.timer);
    invite.from.conn.send({ type: "inviteResult", invite: invite.id, to: invite.to.id, result });
    // Kabul/ret davet edilenin kendi kararı; öteki durumlarda onun ekranındaki teklif kaldırılır.
    if (result !== "accepted" && result !== "declined") invite.to.conn.send({ type: "inviteGone", invite: invite.id });
  }

  private publicOf(m: Member): LobbyPlayer {
    return { id: m.id, code: m.code, name: m.name, status: m.status };
  }

  private uniqueId(): string {
    for (;;) {
      const id = this.options.id();
      if (!this.byId.has(id) && !this.invites.has(id)) return id;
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
