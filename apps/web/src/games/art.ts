/** Bölüm resimleri: ikondan kesitler ve kendi çizimlerimiz (scripts/make-art.mjs üretir). */
import board from "../assets/art/board.webp";
import cards from "../assets/art/cards.webp";
import tiles from "../assets/art/tiles.webp";
import words from "../assets/art/words.webp";
import type { SectionId } from "./catalog";

export const SECTION_ART: Record<SectionId, string> = { cards, tiles, board, words };
