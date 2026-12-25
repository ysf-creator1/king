import type { KelimeYarisiMove, KelimeYarisiView } from "@king/games";
import type { BoardProps } from "../types";
import { ENGLISH, KelimeYarisiBoard } from "./KelimeYarisiBoard";

/** Word Race: Kelime Yarışı masası, İngilizce harfler ve kategorilerle. */
export function WordRaceBoard(props: BoardProps<KelimeYarisiView, KelimeYarisiMove>) {
  return <KelimeYarisiBoard {...props} text={ENGLISH} />;
}
