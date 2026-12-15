import { useState, type CSSProperties } from "react";
import { CardBack } from "../../components/CardBack";
import { ScreenHeader, SwitchRow, formStyles as f } from "../../components/Form";
import { PlayingCard } from "../../components/PlayingCard";
import { useGame, useGameStore } from "../../game/useGame";
import { format, strings } from "../../i18n";
import { DECK_IDS, DECKS, deckVariables, type DeckId } from "../../theme/decks";
import s from "./DeckPicker.module.css";

const t = strings.decks;
const THUMB: CSSProperties = { flex: "none", width: 40, height: 56, borderRadius: 5 };

/** Kart desenleri (design/screens/08-kart-desenleri.png). Seçim "Desteyi uygula" ile kaydedilir. */
export function DeckPicker() {
  const store = useGameStore();
  const settings = useGame((st) => st.settings);
  const [deck, setDeck] = useState<DeckId>(settings.deck);
  const [big, setBig] = useState(settings.bigIndices);
  const { closeScreen, updateSettings } = store.getState();

  // Önizleme, seçili (henüz uygulanmamış) destenin değişkenleriyle çizilir.
  const preview = deckVariables(deck, big) as CSSProperties;

  return (
    <main className={f.screen}>
      <ScreenHeader title={t.title} subtitle={t.subtitle} onBack={closeScreen} />

      <div className={s.preview} style={preview} aria-hidden="true">
        <CardBack className={s.previewBack} />
        <PlayingCard card="H14" className={s.previewA} />
        <PlayingCard card="S13" className={s.previewK} />
        <span className={s.previewName}>{t.names[deck]}</span>
      </div>

      <div className={s.decks} role="radiogroup" aria-label={t.title}>
        {DECK_IDS.map((id) => (
          <button
            key={id}
            type="button"
            role="radio"
            aria-checked={deck === id}
            className={[s.deck, deck === id ? s.deckOn : ""].join(" ")}
            onClick={() => setDeck(id)}
            data-deck={id}
          >
            <CardBack deck={id} style={THUMB} />
            <span className={s.deckText}>
              <span className={s.deckTop}>
                <span className={s.deckName}>{t.names[id]}</span>
                <span className={s.dots} role="img" aria-label={format(t.density, { n: DECKS[id].level })}>
                  {"●".repeat(DECKS[id].level) + "○".repeat(5 - DECKS[id].level)}
                </span>
              </span>
              <span className={s.deckDesc}>{t.descriptions[id]}</span>
            </span>
          </button>
        ))}
      </div>

      <ul className={[f.list, s.bigRow].join(" ")}>
        <SwitchRow id="deck-big" name={strings.settings.bigIndices} hint={strings.settings.bigIndicesHint} checked={big} onChange={setBig} />
      </ul>

      <div className={f.footer}>
        <button
          type="button"
          className={f.primary}
          onClick={() => {
            updateSettings({ deck, bigIndices: big });
            closeScreen();
          }}
        >
          {t.apply}
        </button>
      </div>
    </main>
  );
}
