/** `@king/games/words`: içeri alınınca sözlük yüklenir (tarayıcıda ayrı dosya, sunucuda pakete dahil). */
import { WORD_DATA } from "./data.js";
import { registerWords } from "./dictionary.js";

registerWords(WORD_DATA);
