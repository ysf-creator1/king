import type { UcluBatakView } from "@king/games";
import { kastetPartners, partnerOf, standing, type DamaView, type DominoView, type KastetView, type KelimeDizmeView, type KelimeYarisiView, type PerisanView, type SatrancView, type BatakView, type BaseView, type PistiView, type PisYediliView, type TavlaView, type TurnuvaView, type KizView, type ModuleId, type OkeyView, type PapazView, type UcBesSekizView, type YuzBirView } from "@king/games";
import type { ComponentType } from "react";
import { format, formatTotal, strings } from "../../i18n";
import { lazyPart, loader, type LazyLoader } from "./lazyPart";
import type { BoardProps } from "./types";

/** Bir oyunun ekranı: tahtası ve ortak çerçevenin ihtiyaç duyduğu birkaç metin. */
export interface GameUi {
  /** Tahta dosyasının yükleyicisi: tahta ayrı dosyada iner (`lazyPart.tsx`), oyun sayfası açılınca önceden yüklenir. */
  readonly load: LazyLoader;
  readonly Board: ComponentType<BoardProps>;
  /** Üst çubukta oyun adının altı. */
  subtitle(view: BaseView): string;
  /** El özetinde puan tablosunun üstünde gösterilen (örn. bitenin perleri). */
  readonly Reveal?: ComponentType<{ readonly view: BaseView; readonly names: readonly string[] }>;
  /** Özetteki son sütun (varsayılan "Toplam"). */
  readonly totalLabel?: string;
  scoreText?(view: BaseView, seat: number): string;
  /** Oyun sonu sırası (0'dan); puan eşitliğini de çözer. Yoksa puana göre. */
  rank?(view: BaseView, seat: number): number;
  /** Az puan iyi mi (101). */
  readonly lowWins?: boolean;
  /** Bir turun adı (özet başlığı ve "Sonraki" düğmesi); varsayılan "el". */
  readonly roundWord?: "game" | "deal";
  /** El bitince özetin açılmadan önce en az beklemesi (ms; örn. Perişan'da eller açık durur). */
  readonly summaryHold?: number;
  /** Tahta hamle seslerini kendi çalar (tavla: zar ve pul tıkırtısı); ortak kart sesi çıkmaz. */
  readonly ownSounds?: boolean;
}

/** Tahtalar kendi görüş türüyle yazılır; kayıt ortak türle tutulur (görüş o oyunun modülünden gelir). */
const ui = <V extends BaseView>(entry: {
  load: LazyLoader;
  Board: ComponentType<BoardProps<V, never>>;
  subtitle(view: V): string;
  Reveal?: ComponentType<{ readonly view: V; readonly names: readonly string[] }>;
  totalLabel?: string;
  scoreText?(view: V, seat: number): string;
  rank?(view: V, seat: number): number;
  lowWins?: boolean;
  roundWord?: "game" | "deal";
  summaryHold?: number;
  ownSounds?: boolean;
}): GameUi => entry as unknown as GameUi;


/** Her oyunun tahta dosyası ayrı iner (aynı dosyadaki özet görünümü de onunla). */
const okeyFiles = loader(() => import("./okey/OkeyBoard"));
const yuzbirFiles = loader(() => import("./yuzbir/YuzBirBoard"));
const kizFiles = loader(() => import("./kiz/KizBoard"));
const tavlaFiles = loader(() => import("./tavla/TavlaBoard"));
const pistiFiles = loader(() => import("./pisti/PistiBoard"));
const pisyediliFiles = loader(() => import("./pisyedili/PisYediliBoard"));
const papazFiles = loader(() => import("./papaz/PapazBoard"));
const ucbessekizFiles = loader(() => import("./ucbessekiz/UcBesSekizBoard"));
const batakFiles = loader(() => import("./batak/BatakBoard"));
const perisanFiles = loader(() => import("./perisan/PerisanBoard"));
const damaFiles = loader(() => import("./dama/DamaBoard"));
const satrancFiles = loader(() => import("./satranc/SatrancBoard"));
const dominoFiles = loader(() => import("./domino/DominoBoard"));
const kastetFiles = loader(() => import("./kastet/KastetBoard"));
// Sözlük büyük olduğu için ayrı dosyada: tahtayla birlikte iner.
const kelimedizmeFiles = loader(async () => {
  const [board] = await Promise.all([import("./kelimedizme/KelimeDizmeBoard"), import("@king/games/words")]);
  return board;
});
const kelimeyarisiFiles = loader(() => import("./kelimeyarisi/KelimeYarisiBoard"));
const uclubatakFiles = loader(() => import("./uclubatak/UcluBatakBoard"));
const wordraceFiles = loader(() => import("./kelimeyarisi/WordRaceBoard"));
// yeni-oyun: dosya

const t = strings.tables;

export const GAME_UI: Readonly<Record<ModuleId, GameUi>> = {
  okey: ui<OkeyView>({
    load: okeyFiles,
    Board: lazyPart(okeyFiles, (m) => m.OkeyBoard),
    subtitle: (view) => format(t.round, { n: view.round + 1 }),
    Reveal: lazyPart(okeyFiles, (m) => m.OkeyRevealView),
    totalLabel: strings.okey.left,
  }),
  yuzBir: ui<YuzBirView>({
    load: yuzbirFiles,
    Board: lazyPart(yuzbirFiles, (m) => m.YuzBirBoard),
    subtitle: (view) => format(t.roundOf, { n: view.round + 1, total: view.rules.rounds }),
    scoreText: (view, seat) => (view.rules.partners ? format(strings.yuzBir.teamScore, { n: view.scores[seat]!, team: view.scores[seat]! + view.scores[partnerOf(seat)]! }) : String(view.scores[seat])),
    lowWins: true,
  }),
  kizTavlasi: ui<KizView>({
    roundWord: "game",
    load: kizFiles,
    Board: lazyPart(kizFiles, (m) => m.KizBoard),
    subtitle: (view) => format(strings.tavla.matchOf, { n: view.rules.matchTo, game: view.round + 1 }),
    totalLabel: strings.tavla.matchScore,
  }),
  turnuvaTavla: ui<TurnuvaView>({
    roundWord: "game",
    load: tavlaFiles,
    Board: lazyPart(tavlaFiles, (m) => m.TavlaBoard) as never,
    summaryHold: 1600,
    ownSounds: true,
    subtitle: (view) => format(strings.tavla.matchOf, { n: view.rules.matchTo, game: view.round + 1 }) + (view.cube?.crawford ? " · Crawford" : ""),
    totalLabel: strings.tavla.matchScore,
  }),
  tavla: ui<TavlaView>({
    roundWord: "game",
    load: tavlaFiles,
    Board: lazyPart(tavlaFiles, (m) => m.TavlaBoard),
    summaryHold: 1600,
    ownSounds: true,
    subtitle: (view) => format(strings.tavla.matchOf, { n: view.rules.matchTo, game: view.round + 1 }),
    totalLabel: strings.tavla.matchScore,
  }),
  pisti: ui<PistiView>({
    load: pistiFiles,
    Board: lazyPart(pistiFiles, (m) => m.PistiBoard),
    subtitle: (view) => format(strings.pisti.subtitle, { n: view.round + 1, target: view.rules.target }),
  }),
  pisYedili: ui<PisYediliView>({
    load: pisyediliFiles,
    Board: lazyPart(pisyediliFiles, (m) => m.PisYediliBoard),
    Reveal: lazyPart(pisyediliFiles, (m) => m.PisYediliReveal),
    subtitle: (view) => format(strings.pisti.subtitle, { n: view.round + 1, target: view.rules.target }),
    lowWins: true,
  }),
  papazKimde: ui<PapazView>({
    load: papazFiles,
    Board: lazyPart(papazFiles, (m) => m.PapazBoard),
    subtitle: (view) => format(t.roundOf, { n: view.round + 1, total: view.rules.rounds }),
    totalLabel: strings.papaz.losses,
    lowWins: true,
  }),
  ucBesSekiz: ui<UcBesSekizView>({
    roundWord: "deal",
    load: ucbessekizFiles,
    Board: lazyPart(ucbessekizFiles, (m) => m.UcBesSekizBoard),
    subtitle: (view) => format(t.dealOf, { n: view.round + 1, total: view.rules.rounds }),
  }),
  batak: ui<BatakView>({
    load: batakFiles,
    Board: lazyPart(batakFiles, (m) => m.BatakBoard),
    subtitle: (view) => format(t.dealOf, { n: view.round + 1, total: view.rules.rounds }),
  }),
  perisan: ui<PerisanView>({
    load: perisanFiles,
    Board: lazyPart(perisanFiles, (m) => m.PerisanBoard),
    Reveal: lazyPart(perisanFiles, (m) => m.PerisanReveal),
    subtitle: (view) => `${format(t.roundOf, { n: view.handNo + 1, total: view.rules.rounds })} · ${format(strings.perisan.multiplier, { n: view.multiplier })}`,
    scoreText: (view, seat) => (view.rules.mode === "partners" ? format(strings.perisan.teamScore, { n: view.scores[seat]!, team: view.scores[seat]! + view.scores[partnerOf(seat)]! }) : String(view.scores[seat])),
    lowWins: true,
    // El bitince herkesin taşları 3 saniye masada açık kalır, sonra özet.
    summaryHold: 3000,
  }),
  dama: ui<DamaView>({
    load: damaFiles,
    Board: lazyPart(damaFiles, (m) => m.DamaBoard),
    roundWord: "game",
    subtitle: (view) => (view.rules.games > 1 ? format(t.gameOf, { n: view.round + 1, total: view.rules.games }) : ""),
  }),
  satranc: ui<SatrancView>({
    load: satrancFiles,
    Board: lazyPart(satrancFiles, (m) => m.SatrancBoard),
    roundWord: "game",
    subtitle: (view) => (view.rules.games > 1 ? format(t.gameOf, { n: view.round + 1, total: view.rules.games }) : ""),
  }),
  domino: ui<DominoView>({
    load: dominoFiles,
    Board: lazyPart(dominoFiles, (m) => m.DominoBoard),
    Reveal: lazyPart(dominoFiles, (m) => m.DominoReveal),
    subtitle: (view) => format(strings.pisti.subtitle, { n: view.round + 1, target: view.rules.target }),
    summaryHold: 1400,
  }),
  kastet: ui<KastetView>({
    load: kastetFiles,
    Board: lazyPart(kastetFiles, (m) => m.KastetBoard),
    Reveal: lazyPart(kastetFiles, (m) => m.KastetReveal),
    subtitle: (view) => format(t.roundOf, { n: view.round + 1, total: view.rules.rounds }),
    scoreText: (view, seat) => (kastetPartners(view.rules, view.players) ? format(strings.perisan.teamScore, { n: view.scores[seat]!, team: view.scores[seat]! + view.scores[partnerOf(seat)]! }) : formatTotal(view.scores[seat]!)),
    lowWins: true,
  }),
  kelimeDizme: ui<KelimeDizmeView>({
    load: kelimedizmeFiles,
    Board: lazyPart(kelimedizmeFiles, (m) => m.KelimeDizmeBoard),
    roundWord: "game",
    subtitle: () => "",
  }),
  kelimeYarisi: ui<KelimeYarisiView>({
    load: kelimeyarisiFiles,
    Board: lazyPart(kelimeyarisiFiles, (m) => m.KelimeYarisiBoard),
    roundWord: "game",
    rank: standing,
    subtitle: (view) => format(strings.kelimeYarisi.subtitle, { n: view.question + 1, total: view.rules.words }),
  }),
  ucluBatak: ui<UcluBatakView>({
    load: uclubatakFiles,
    Board: lazyPart(uclubatakFiles, (m) => m.UcluBatakBoard),
    Reveal: lazyPart(uclubatakFiles, (m) => m.UcluBatakReveal),
    subtitle: (view) => format(t.dealOf, { n: view.round + 1, total: view.rules.rounds }),
  }),
  wordRace: ui<KelimeYarisiView>({
    load: wordraceFiles,
    Board: lazyPart(wordraceFiles, (m) => m.WordRaceBoard),
    roundWord: "game",
    rank: standing,
    subtitle: (view) => format(strings.kelimeYarisi.subtitle, { n: view.question + 1, total: view.rules.words }),
  }),
  // yeni-oyun: ekran
};

/** Oyun sayfası açılınca: masaya geçerken tahta beklemeden çizilsin. */
export function preloadGame(game: ModuleId): void {
  void GAME_UI[game].load.preload();
}

/** Bütün tahtalar (testlerde anında çizim için). */
export const preloadAllGames = (): Promise<unknown> => Promise.all(Object.values(GAME_UI).map((g) => g.load.preload()));
