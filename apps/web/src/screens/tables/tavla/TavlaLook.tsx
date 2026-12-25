import { Segmented, SwitchRow, formStyles as f } from "../../../components/Form";
import { TAVLA_DICE, TAVLA_MOVES, TAVLA_SKINS, TAVLA_TARGETS } from "../../../game/settings";
import { useGame, useGameStore } from "../../../game/useGame";
import type { GameId } from "../../../games/catalog";
import { strings } from "../../../i18n";
import { skinSwatch } from "./skins";
import l from "./TavlaLook.module.css";

const t = strings.tavlaLook;

/** Tahtası seçilebilen oyunlar (Kız tavlasının tahtası ayrıdır). */
export const hasTavlaLook = (game: GameId | null): boolean => game === "tavla" || game === "turnuvaTavla";

/** Tahta ayarları: görünüş, zar atma, pul oynama, gidilecek yer. Ayarlar'da ve Masa ayarları'nda aynı satırlar. */
export function TavlaLook() {
  const store = useGameStore();
  const settings = useGame((st) => st.settings);
  const { updateSettings: update } = store.getState();
  return (
    <>
      <h2 className={f.section}>{t.title}</h2>
      <ul className={f.list}>
        <li className={f.field}>
          <span className={f.rowName} id="tavla-skin-label">
            {t.skin}
          </span>
          <div className={l.skins} role="radiogroup" aria-labelledby="tavla-skin-label">
            {TAVLA_SKINS.map((o) => (
              <button key={o} type="button" role="radio" aria-checked={settings.tavlaSkin === o} className={l.skin} onClick={() => update({ tavlaSkin: o })}>
                <span className={l.swatch} style={skinSwatch(o)} aria-hidden="true" />
                {t.skins[o]}
              </button>
            ))}
          </div>
        </li>
        <Segmented id="tavla-dice" label={t.dice} options={TAVLA_DICE} value={settings.tavlaDice} labelOf={(o) => t.diceModes[o]} onChange={(v) => update({ tavlaDice: v })} hint={t.diceHints[settings.tavlaDice]} />
        <Segmented id="tavla-moves" label={t.moves} options={TAVLA_MOVES} value={settings.tavlaMoves} labelOf={(o) => t.moveModes[o]} onChange={(v) => update({ tavlaMoves: v })} hint={t.moveHints[settings.tavlaMoves]} />
        <Segmented id="tavla-targets" label={t.targets} options={TAVLA_TARGETS} value={settings.tavlaTargets} labelOf={(o) => t.targetModes[o]} onChange={(v) => update({ tavlaTargets: v })} hint={t.targetsHint} />
        <SwitchRow id="tavla-names" name={t.names} hint={t.namesHint} checked={settings.tavlaNames} onChange={(v) => update({ tavlaNames: v })} />
      </ul>
    </>
  );
}
