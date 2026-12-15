import { legalCardsFromView, legalContractsFromView } from "@king/engine/view";
import type { GameClientMessage as ClientMessage, ServerMessage } from "@king/protocol";
import type { Conn } from "../src/room.js";

export type GameMessage = Extract<ServerMessage, { type: "game" }>;
export type RoomMessage = Extract<ServerMessage, { type: "room" }>;

/** Gelen mesajları biriktiren sahte bağlantı. */
export class FakeConn implements Conn {
  readonly messages: ServerMessage[] = [];
  closed = false;

  send(message: ServerMessage): void {
    // Ağdan geçmiş gibi: düz JSON olmalı.
    this.messages.push(JSON.parse(JSON.stringify(message)) as ServerMessage);
  }

  close(): void {
    this.closed = true;
  }

  last<T extends ServerMessage["type"]>(type: T): Extract<ServerMessage, { type: T }> | undefined {
    for (let i = this.messages.length - 1; i >= 0; i--) {
      const m = this.messages[i]!;
      if (m.type === type) return m as Extract<ServerMessage, { type: T }>;
    }
    return undefined;
  }

  get game(): GameMessage | undefined {
    return this.last("game");
  }

  get room(): RoomMessage["room"] | undefined {
    return this.last("room")?.room;
  }
}

let tokenCounter = 0;
export const testToken = () => (++tokenCounter).toString(16).padStart(32, "0");

/** Oyuncunun beklenen kararı için basit bir yasal hamle (ilk yasal kart / kontrat), yoksa null. */
export function simpleMove(game: GameMessage, pick: (n: number) => number = () => 0): ClientMessage | null {
  const { view, pending, wait } = game;
  if (!pending.includes(view.seat)) return null;
  if (wait === "ready") return { type: "ready" };
  if (wait === "redeal") return { type: "keepHand" };
  if (view.phase === "select") {
    const options = legalContractsFromView(view);
    const contract = options[pick(options.length)]!;
    return { type: "selectContract", contract, trump: contract === "koz" ? "H" : null };
  }
  if (view.phase === "play") {
    const cards = legalCardsFromView(view);
    return cards.length > 0 ? { type: "playCard", card: cards[pick(cards.length)]! } : null;
  }
  return null;
}
