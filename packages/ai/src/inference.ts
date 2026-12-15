/**
 * Herkese açık bilgiden çıkarımlar (docs/AI.md §1 "Çıkarımlar").
 *
 * Yalnız `PlayerView` kullanır: bu elde oynanan kartları sırasıyla yeniden oynatır ve her
 * hamlenin kurallara göre ne anlama geldiğini çıkarır ("renk bitti", "kozu yok", "daha büyük
 * kozu yok"...). Zor ve Ekstra zor yapay zekâ, Koç ve Kart takibi ekranı bunu kullanır.
 *
 * Çıkarımlar her zaman doğrudur (gerçek elle çelişmez): yalnız kuralların zorunlu kıldığı
 * sonuçlar çıkarılır, tahmin yapılmaz. Bunu `test/inference.test.ts` binlerce oyunla denetler.
 */
import {
  ALL_CARD_IDS,
  DROP_WHEN_BEATEN_KINDS,
  SEATS,
  SUITS,
  isPenaltyCard,
  rankOf,
  suitOf,
  type CardId,
  type PerSeat,
  type PlayerView,
  type Seat,
  type Suit,
  type TrickPlay,
} from "@king/engine/view";

/**
 * Çıkarımın nedeni (Koç metinleri bu kodlardan üretilir).
 * - `didNotFollow`: açılan rengi izlemedi → o renk elinde yok.
 * - `noPenaltyDiscard`: rengi yokken ceza kartı atmadı → ceza kartı yok (`mustDiscardPenaltyWhenVoid`).
 * - `noTrumpRuff`: rengi yokken koz atmadı → kozu yok (`trumpMustRuff`).
 * - `couldNotOvertakeTrump`: yükseltme zorunluyken küçük koz attı → daha büyük kozu yok.
 * - `didNotDropPenalty`: ceza kartı tutulamazken ceza kartı atmadı → o renkte yerdekinden küçük ceza kartı yok.
 * - `couldNotOvertakePenalty`: büyük atma zorunluyken küçük attı → o renkte yerdekinden büyük kartı yok.
 * - `ledOnlySuit`: koz/kupa kırılmadan o rengi açtı → başka rengi yok.
 */
export type InferenceReason =
  | "didNotFollow"
  | "noPenaltyDiscard"
  | "noTrumpRuff"
  | "couldNotOvertakeTrump"
  | "didNotDropPenalty"
  | "couldNotOvertakePenalty"
  | "ledOnlySuit";

export interface InferenceFact {
  readonly seat: Seat;
  readonly reason: InferenceReason;
  /** Elin sırası (0'dan); yerdeki el için `trickHistory.length`. */
  readonly trickIndex: number;
  /** Çıkarıma yol açan, oyuncunun attığı kart. */
  readonly card: CardId;
  /** Çıkarımın ilgili olduğu renk (izlenmeyen renk, koz rengi, ceza rengi...). */
  readonly suit: Suit;
  /** Bu çıkarımla oyuncunun elinde olamayacağı anlaşılan, hâlâ bilinmeyen kartlar. */
  readonly excluded: readonly CardId[];
  /**
   * Bu çıkarımın tek başına kanıtladığı renk yoklukları (rengin 13 kartının hepsi dışlandıysa).
   * Örn. Kupa Almaz'da ceza kartı atmayan oyuncunun kupası yoktur; Kız Almaz'da yalnız kızı yoktur.
   */
  readonly voidSuits: readonly Suit[];
}

export interface Inference {
  readonly seat: Seat;
  /** Ne oynanmış ne de bakan oyuncunun elinde olan kartlar (rakiplerin ellerinde). */
  readonly unknown: readonly CardId[];
  /** Herkesin elinde kalan kart sayısı. */
  readonly counts: PerSeat<number>;
  /** Her oyuncunun elinde olabilecek kartlar. Bakan oyuncu için kendi eli. */
  readonly possible: PerSeat<readonly CardId[]>;
  /** Kesin olarak o oyuncuda olan kartlar (başka kimsede olamayanlar). */
  readonly certain: PerSeat<readonly CardId[]>;
  /** Oyuncunun elinde hiç kartı olamayan renkler. */
  readonly voids: PerSeat<readonly Suit[]>;
  readonly facts: readonly InferenceFact[];
}

function highestOfSuit(plays: readonly TrickPlay[], suit: Suit): number {
  let best = 0;
  for (const p of plays) if (suitOf(p.card) === suit) best = Math.max(best, rankOf(p.card));
  return best;
}

/** Görüşten çıkarımlar. */
export function infer(view: PlayerView): Inference {
  const me = view.seat;
  const { rules, contract, trump } = view;
  const tricks = [...view.trickHistory, view.currentTrick];

  const played = new Set<CardId>();
  for (const t of tricks) for (const p of t.plays) played.add(p.card);
  const mine = new Set(view.hand);
  const unknownSet = new Set(ALL_CARD_IDS.filter((c) => !played.has(c) && !mine.has(c)));
  const unknown = ALL_CARD_IDS.filter((c) => unknownSet.has(c));

  const excluded: Set<CardId>[] = SEATS.map(() => new Set<CardId>());
  const facts: InferenceFact[] = [];

  const exclude = (seat: Seat, reason: InferenceReason, trickIndex: number, card: CardId, suit: Suit, cards: readonly CardId[]) => {
    if (seat === me) return;
    for (const c of cards) excluded[seat]!.add(c);
    const voidSuits = SUITS.filter((s) => cards.filter((c) => suitOf(c) === s).length === 13);
    facts.push({ seat, reason, trickIndex, card, suit, excluded: cards.filter((c) => unknownSet.has(c)), voidSuits });
  };

  const ofSuit = (suit: Suit, test: (rank: number) => boolean = () => true) =>
    ALL_CARD_IDS.filter((c) => suitOf(c) === suit && test(rankOf(c)));

  if (contract !== null) {
    let trumpBroken = false;
    let heartsBroken = false;
    tricks.forEach((trick, trickIndex) => {
      const plays = trick.plays;
      const first = plays[0];
      if (first === undefined) return;
      const led = suitOf(first.card);

      // Açılış: kırılmamış koz/kupa ile açan oyuncunun başka rengi yoktur.
      const trumpBlocked = contract === "koz" && rules.noTrumpLeadUntilBroken && !trumpBroken && led === trump;
      const heartBlocked = (contract === "kupa" || contract === "rifki") && rules.noHeartLeadUntilBroken && !heartsBroken && led === "H";
      if (trumpBlocked || heartBlocked) {
        exclude(
          first.seat,
          "ledOnlySuit",
          trickIndex,
          first.card,
          led,
          ALL_CARD_IDS.filter((c) => suitOf(c) !== led),
        );
      }

      for (let i = 1; i < plays.length; i++) {
        const { seat, card } = plays[i]!;
        const before = plays.slice(0, i);
        const suit = suitOf(card);
        const rank = rankOf(card);

        if (suit !== led) {
          exclude(seat, "didNotFollow", trickIndex, card, led, ofSuit(led));
          if (contract === "koz" && trump !== null) {
            const highestTrump = highestOfSuit(before, trump);
            if (suit !== trump) {
              if (rules.trumpMustRuff) exclude(seat, "noTrumpRuff", trickIndex, card, trump, ofSuit(trump));
            } else if (rules.trumpMustOvertake && rules.overtakeScope === "anyTrump" && rank < highestTrump) {
              exclude(seat, "couldNotOvertakeTrump", trickIndex, card, trump, ofSuit(trump, (r) => r > highestTrump));
            }
          } else if (contract !== "koz" && rules.mustDiscardPenaltyWhenVoid && !isPenaltyCard(contract, card)) {
            const penalties = ALL_CARD_IDS.filter((c) => isPenaltyCard(contract, c));
            if (penalties.length > 0) {
              exclude(seat, "noPenaltyDiscard", trickIndex, card, contract === "kupa" || contract === "rifki" ? "H" : suit, penalties);
            }
          }
          continue;
        }

        // Rengi izledi.
        const highestLed = highestOfSuit(before, led);
        if (contract === "koz") {
          if (led === trump && rules.trumpMustOvertake && rank < highestLed) {
            exclude(seat, "couldNotOvertakeTrump", trickIndex, card, led, ofSuit(led, (r) => r > highestLed));
          }
          continue;
        }
        const dropRule = rules.mustDropPenaltyWhenBeaten && DROP_WHEN_BEATEN_KINDS.includes(contract);
        const dropped = dropRule && isPenaltyCard(contract, card) && rank < highestLed;
        if (dropRule && !dropped) {
          const lowerPenalties = ALL_CARD_IDS.filter((c) => suitOf(c) === led && rankOf(c) < highestLed && isPenaltyCard(contract, c));
          if (lowerPenalties.length > 0) exclude(seat, "didNotDropPenalty", trickIndex, card, led, lowerPenalties);
        }
        if (rules.penaltyMustOvertake && !dropped && rank < highestLed) {
          exclude(seat, "couldNotOvertakePenalty", trickIndex, card, led, ofSuit(led, (r) => r > highestLed));
        }
      }

      for (const p of plays) {
        if (suitOf(p.card) === trump) trumpBroken = true;
        if (suitOf(p.card) === "H") heartsBroken = true;
      }
    });
  }

  const counts = view.handCounts;
  const possibleSets = SEATS.map((s) =>
    s === me ? new Set(view.hand) : new Set(unknown.filter((c) => !excluded[s]!.has(c))),
  );

  // Kesin kartlar: yalnız bir oyuncuda olabilecek kartlar; olası kartı sayısı kadar olan oyuncunun hepsi.
  const certainSets = SEATS.map((s) => (s === me ? new Set(view.hand) : new Set<CardId>()));
  for (let changed = true; changed; ) {
    changed = false;
    for (const card of unknown) {
      const holders = SEATS.filter((s) => s !== me && possibleSets[s]!.has(card));
      if (holders.length === 1 && !certainSets[holders[0]!]!.has(card)) {
        certainSets[holders[0]!]!.add(card);
        changed = true;
      }
    }
    for (const s of SEATS) {
      if (s === me) continue;
      const poss = possibleSets[s]!;
      const cert = certainSets[s]!;
      if (poss.size === counts[s] && cert.size < poss.size) {
        for (const c of poss) cert.add(c);
        changed = true;
      }
      // Kesin kartları dolan oyuncunun başka kartı olamaz; kesin kartlar başkasında olamaz.
      if (cert.size === counts[s] && poss.size > cert.size) {
        for (const c of [...poss]) if (!cert.has(c)) poss.delete(c);
        changed = true;
      }
      for (const c of cert) {
        for (const o of SEATS) {
          if (o !== s && o !== me && possibleSets[o]!.has(c)) {
            possibleSets[o]!.delete(c);
            changed = true;
          }
        }
      }
    }
  }

  const ordered = (set: Set<CardId>) => ALL_CARD_IDS.filter((c) => set.has(c));
  const possible = possibleSets.map(ordered) as unknown as PerSeat<readonly CardId[]>;
  return {
    seat: me,
    unknown,
    counts,
    possible,
    certain: certainSets.map(ordered) as unknown as PerSeat<readonly CardId[]>,
    voids: possible.map((cards) => SUITS.filter((suit) => !cards.some((c) => suitOf(c) === suit))) as unknown as PerSeat<readonly Suit[]>,
    facts,
  };
}
