import { LinkRow, ScreenHeader, Segmented, SwitchRow, formStyles as f } from "../../components/Form";
import { CardBack } from "../../components/CardBack";
import { selectedProfile } from "../../game/ruleProfiles";
import { ANIM_SPEEDS, GAME_SPEEDS, PLAY_STYLES, RANK_ORDERS, SUIT_ORDERS, TEXT_SIZES } from "../../game/settings";
import { useGame, useGameStore } from "../../game/useGame";
import { strings } from "../../i18n";
import s from "./Settings.module.css";

const t = strings.settings;

/** Ayarlar (SPEC §7). Ana menüden ve masadaki menüden açılır; geri düğmesi geldiği ekrana döner. */
export function Settings() {
  const store = useGameStore();
  const settings = useGame((st) => st.settings);
  const profileName = selectedProfile(
    useGame((st) => st.ruleProfiles),
    strings.rules.classicName,
  ).name;
  const { updateSettings: update, closeScreen, openScreen, openTraining } = store.getState();

  return (
    <main className={f.screen}>
      <ScreenHeader title={t.title} onBack={closeScreen} />

      <h2 className={f.section}>{t.look}</h2>
      <ul className={f.list}>
        <Segmented id="text-size" label={t.textSize} options={TEXT_SIZES} value={settings.textSize} labelOf={(o) => t.textSizes[o]} onChange={(v) => update({ textSize: v })} />
        <LinkRow
          name={t.decks}
          hint={strings.decks.descriptions[settings.deck]}
          value={
            <>
              <CardBack style={{ width: 16, height: 22, borderRadius: 3, boxShadow: "none" }} />
              {strings.decks.names[settings.deck]}
            </>
          }
          onClick={() => openScreen("decks")}
        />
        <SwitchRow id="big-indices" name={t.bigIndices} hint={t.bigIndicesHint} checked={settings.bigIndices} onChange={(v) => update({ bigIndices: v })} />
        <SwitchRow id="tile-shapes" name={t.tileShapes} hint={t.tileShapesHint} checked={settings.tileShapes} onChange={(v) => update({ tileShapes: v })} />
      </ul>

      <h2 className={f.section}>{t.hand}</h2>
      <ul className={f.list}>
        <Segmented
          id="suit-order"
          label={t.suitOrder}
          options={SUIT_ORDERS}
          value={settings.suitOrder}
          labelOf={(o) => t.suitOrders[o]}
          ariaLabelOf={(o) => t.suitOrderLabels[o]}
          onChange={(v) => update({ suitOrder: v })}
        />
        <Segmented id="rank-order" label={t.rankOrder} options={RANK_ORDERS} value={settings.rankOrder} labelOf={(o) => t.rankOrders[o]} onChange={(v) => update({ rankOrder: v })} />
        <Segmented
          id="play-style"
          label={t.playStyle}
          options={PLAY_STYLES}
          value={settings.playStyle}
          labelOf={(o) => t.playStyles[o]}
          onChange={(v) => update({ playStyle: v })}
          hint={t.playStyleHints[settings.playStyle]}
        />
      </ul>

      <h2 className={f.section}>{t.game}</h2>
      <ul className={f.list}>
        <Segmented id="speed" label={t.speed} options={GAME_SPEEDS} value={settings.speed === "instant" ? "instant" : "normal"} labelOf={(o) => t.speeds[o]} onChange={(v) => update({ speed: v })} hint={t.speedHint} />
        {settings.speed !== "instant" && (
          <Segmented id="anim-speed" label={t.animSpeed} options={ANIM_SPEEDS} value={String(settings.animSpeed) as (typeof ANIM_SPEEDS)[number]} labelOf={(o) => o} onChange={(v) => update({ animSpeed: Number(v) })} hint={t.animSpeedHint} />
        )}
        <SwitchRow id="info-texts" name={t.infoTexts} hint={t.infoTextsHint} checked={settings.infoTexts} onChange={(v) => update({ infoTexts: v })} />
        <SwitchRow id="yuzbir-warn" name={t.yuzBirWarn} hint={t.yuzBirWarnHint} checked={settings.yuzBirWarn} onChange={(v) => update({ yuzBirWarn: v })} />
        <SwitchRow id="sound" name={t.sound} hint={t.soundHint} checked={settings.sound} onChange={(v) => update({ sound: v })} />
        <SwitchRow id="vibration" name={t.vibration} hint={t.vibrationHint} checked={settings.vibration} onChange={(v) => update({ vibration: v })} />
        <SwitchRow id="tavla-confirm" name={t.tavlaConfirm} hint={t.tavlaConfirmHint} checked={settings.tavlaConfirm} onChange={(v) => update({ tavlaConfirm: v })} />
        <SwitchRow id="reduce-motion" name={t.reduceMotion} hint={t.reduceMotionHint} checked={settings.reduceMotion} onChange={(v) => update({ reduceMotion: v })} />
      </ul>

      <h2 className={f.section}>{t.onlineSection}</h2>
      <ul className={f.list}>
        <SwitchRow id="show-online" name={t.showOnline} hint={t.showOnlineHint} checked={settings.showOnline} onChange={(v) => update({ showOnline: v })} />
      </ul>

      <h2 className={f.section}>{t.more}</h2>
      <ul className={f.list}>
        <LinkRow name={t.tableRules} hint={t.tableRulesHint} value={profileName} onClick={() => openScreen("rules")} />
        <LinkRow name={t.training} hint={t.trainingHint} onClick={openTraining} />
      </ul>

      <p className={[f.hint, s.about].join(" ")}>{t.about}</p>
    </main>
  );
}
