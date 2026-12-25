import { LinkRow, ScreenHeader, Segmented, SwitchRow, formStyles as f } from "../../components/Form";
import { CardBack } from "../../components/CardBack";
import { selectedProfile } from "../../game/ruleProfiles";
import { ANIM_SPEEDS, GAME_SPEEDS, PLAY_STYLES, CARD_SIZES, RANK_ORDERS, SUIT_ORDERS, TEXT_SIZES } from "../../game/settings";
import { DAYI_EVERYWHERE, feedbackStore } from "../../feedback/store";
import { useGame, useGameStore } from "../../game/useGame";
import { gameInfo, type GameId } from "../../games/catalog";
import { strings } from "../../i18n";
import { TavlaLook, hasTavlaLook } from "../tables/tavla/TavlaLook";
import { Dayi } from "../feedback/Dayi";
import s from "./Settings.module.css";

const t = strings.settings;

/** Bir oyuna özgü ayarlar; ötekiler (yazı boyu, hız, ses, eğitici mod...) bütün oyunlarda ortak. */
export type GameSetting = "decks" | "bigIndices" | "suitOrder" | "rankOrder" | "playStyle" | "tileShapes" | "yuzBirWarn" | "tavlaConfirm" | "tableRules";

/** Ayarlar hangi oyunun içinden açıldıysa onun ayarları; ana menüden (null) hiçbiri, yalnız ortaklar. */
export function gameSettings(game: GameId | null): ReadonlySet<GameSetting> {
  if (game === null) return new Set();
  const section = gameInfo(game).section;
  const list: GameSetting[] =
    section === "cards" ? ["decks", "bigIndices", "suitOrder", "rankOrder", "playStyle"] : section === "tiles" ? ["tileShapes", "playStyle"] : ["tavlaConfirm"];
  if (game === "king") list.push("tableRules");
  if (game === "yuzBir") list.push("yuzBirWarn");
  return new Set(list);
}

/** Ayarlar (SPEC §7). Ana menüden ve masadaki menüden açılır; geri düğmesi geldiği ekrana döner. */
export function Settings() {
  const store = useGameStore();
  const settings = useGame((st) => st.settings);
  const game = useGame((st) => st.settingsGame);
  const shown = gameSettings(game);
  const has = (key: GameSetting) => shown.has(key);
  const profileName = selectedProfile(
    useGame((st) => st.ruleProfiles),
    strings.rules.classicName,
  ).name;
  const { updateSettings: update, closeScreen, openScreen, openTraining } = store.getState();

  return (
    <main className={f.screen}>
      <ScreenHeader title={t.title} {...(game === null ? {} : { subtitle: strings.games[game].name })} onBack={closeScreen} />
      {game === null && <p className={f.rowHint}>{t.commonOnly}</p>}

      <h2 className={f.section}>{t.look}</h2>
      <ul className={f.list}>
        <Segmented
          id="text-size"
          label={t.textSize}
          options={TEXT_SIZES}
          value={settings.textSize}
          labelOf={(o) => t.textSizes[o]}
          onChange={(v) => update({ textSize: v })}
        />
        <Segmented
          id="card-size"
          label={t.cardSize}
          options={CARD_SIZES}
          value={settings.cardSize}
          labelOf={(o) => t.cardSizes[o]}
          onChange={(v) => update({ cardSize: v })}
          hint={t.cardSizeHint}
        />
        {has("decks") && (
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
        )}
        {has("bigIndices") && (
          <SwitchRow id="big-indices" name={t.bigIndices} hint={t.bigIndicesHint} checked={settings.bigIndices} onChange={(v) => update({ bigIndices: v })} />
        )}
        {has("tileShapes") && (
          <SwitchRow id="tile-shapes" name={t.tileShapes} hint={t.tileShapesHint} checked={settings.tileShapes} onChange={(v) => update({ tileShapes: v })} />
        )}
      </ul>

      {(has("suitOrder") || has("rankOrder") || has("playStyle")) && (
        <>
          <h2 className={f.section}>{t.hand}</h2>
          <ul className={f.list}>
            {has("suitOrder") && (
              <Segmented
                id="suit-order"
                label={t.suitOrder}
                options={SUIT_ORDERS}
                value={settings.suitOrder}
                labelOf={(o) => t.suitOrders[o]}
                ariaLabelOf={(o) => t.suitOrderLabels[o]}
                onChange={(v) => update({ suitOrder: v })}
              />
            )}
            {has("rankOrder") && (
              <Segmented
                id="rank-order"
                label={t.rankOrder}
                options={RANK_ORDERS}
                value={settings.rankOrder}
                labelOf={(o) => t.rankOrders[o]}
                onChange={(v) => update({ rankOrder: v })}
              />
            )}
            {has("playStyle") && (
              <Segmented
                id="play-style"
                label={t.playStyle}
                options={PLAY_STYLES}
                value={settings.playStyle}
                labelOf={(o) => t.playStyles[o]}
                onChange={(v) => update({ playStyle: v })}
                hint={t.playStyleHints[settings.playStyle]}
              />
            )}
          </ul>
        </>
      )}

      {hasTavlaLook(game) && <TavlaLook />}

      <h2 className={f.section}>{t.game}</h2>
      <ul className={f.list}>
        <Segmented
          id="speed"
          label={t.speed}
          options={GAME_SPEEDS}
          value={settings.speed === "instant" ? "instant" : "normal"}
          labelOf={(o) => t.speeds[o]}
          onChange={(v) => update({ speed: v })}
          hint={t.speedHint}
        />
        {settings.speed !== "instant" && (
          <Segmented
            id="anim-speed"
            label={t.animSpeed}
            options={ANIM_SPEEDS}
            value={String(settings.animSpeed) as (typeof ANIM_SPEEDS)[number]}
            labelOf={(o) => o}
            onChange={(v) => update({ animSpeed: Number(v) })}
            hint={t.animSpeedHint}
          />
        )}
        <SwitchRow id="info-texts" name={t.infoTexts} hint={t.infoTextsHint} checked={settings.infoTexts} onChange={(v) => update({ infoTexts: v })} />
        {has("yuzBirWarn") && (
          <SwitchRow id="yuzbir-warn" name={t.yuzBirWarn} hint={t.yuzBirWarnHint} checked={settings.yuzBirWarn} onChange={(v) => update({ yuzBirWarn: v })} />
        )}
        <SwitchRow id="sound" name={t.sound} hint={t.soundHint} checked={settings.sound} onChange={(v) => update({ sound: v })} />
        <SwitchRow id="vibration" name={t.vibration} hint={t.vibrationHint} checked={settings.vibration} onChange={(v) => update({ vibration: v })} />
        {has("tavlaConfirm") && (
          <SwitchRow
            id="tavla-confirm"
            name={t.tavlaConfirm}
            hint={t.tavlaConfirmHint}
            checked={settings.tavlaConfirm}
            onChange={(v) => update({ tavlaConfirm: v })}
          />
        )}
        <SwitchRow
          id="reduce-motion"
          name={t.reduceMotion}
          hint={t.reduceMotionHint}
          checked={settings.reduceMotion}
          onChange={(v) => update({ reduceMotion: v })}
        />
      </ul>

      <h2 className={f.section}>{t.onlineSection}</h2>
      <ul className={f.list}>
        <SwitchRow id="show-online" name={t.showOnline} hint={t.showOnlineHint} checked={settings.showOnline} onChange={(v) => update({ showOnline: v })} />
      </ul>

      <h2 className={f.section}>{t.more}</h2>
      <ul className={f.list}>
        {has("tableRules") && <LinkRow name={t.tableRules} hint={t.tableRulesHint} value={profileName} onClick={() => openScreen("rules")} />}
        <LinkRow name={t.training} hint={t.trainingHint} onClick={openTraining} />
        <LinkRow icon={<Dayi pose="head" size={40} />} name={strings.feedback.title} hint={strings.feedback.hint} onClick={() => feedbackStore.getState().show({ page: "write", where: game })} />
        <LinkRow name={strings.feedback.notes} hint={strings.feedback.notesHint} onClick={() => feedbackStore.getState().show({ page: "notes" })} />
        {DAYI_EVERYWHERE && <SwitchRow id="dayi" name={strings.feedback.cornerSetting} hint={strings.feedback.cornerSettingHint} checked={settings.dayi} onChange={(v) => update({ dayi: v })} />}
      </ul>

      <p className={[f.hint, s.about].join(" ")}>{t.about}</p>
    </main>
  );
}
