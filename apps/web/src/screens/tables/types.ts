import type { BaseView } from "@king/games";
import type { Settings } from "../../game/settings";

/** Masadaki oyuncuların ekran bilgisi; koltuklar mutlak (`view.me` oyuncu). */
export interface SeatsInfo {
  readonly names: readonly string[];
  /** Çevrimiçi bağlantı notu. */
  note(seat: number): string | null;
  readonly timer: { readonly seats: readonly number[]; readonly deadline: number } | null;
}

/** Oyun tahtasının aldığı her şey: görüş, sıra bende mi, hamle gönderme. */
export interface BoardProps<V extends BaseView = BaseView, M = unknown> {
  readonly view: V;
  readonly seats: SeatsInfo;
  /** Karar şu an oyuncudan bekleniyor. */
  readonly canAct: boolean;
  act(move: M): void;
  readonly settings: Settings;
  /** Kısa süre görünen not ("Önce taş çek"). */
  say(text: string): void;
}
