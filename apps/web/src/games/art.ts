/** Bölüm resimleri: ikondan kesitler (scripts/make-art.mjs üretir). */
import cards from "../assets/art/cards.webp";
import tavla from "../assets/art/tavla.webp";
import tiles from "../assets/art/tiles.webp";
import type { SectionId } from "./catalog";

export const SECTION_ART: Record<SectionId, string> = { cards, tiles, tavla };
