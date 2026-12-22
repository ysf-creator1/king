/** Karakterlerin arayüz adları (`tr.ts` → `characters`) ve addan karakter (tepki tonu, kart, avatar rengi için). */
import { strings } from "../i18n";
import { CHARACTER_IDS, CHARACTERS, type Character, type CharacterId } from "./characters";

export const characterName = (id: CharacterId): string => strings.characters[id].name;

const fold = (name: string) => name.trim().toLocaleLowerCase("tr");
const BY_NAME = new Map(CHARACTER_IDS.map((id) => [fold(strings.characters[id].name), CHARACTERS[id]]));

/** Plakadaki addan karakter: çevrimiçi masada bot adları da karakter adlarıdır ("Sabri · YZ" gibi ek atılır). */
export function characterByName(name: string | undefined): Character | null {
  if (!name) return null;
  return BY_NAME.get(fold(name.split(" · ")[0]!)) ?? null;
}
