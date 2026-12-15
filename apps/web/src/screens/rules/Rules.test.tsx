import { CLASSIC_RULES, type TableRules } from "@king/engine";
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";
import { App } from "../../App";
import { CLASSIC_PROFILE_ID } from "../../game/ruleProfiles";
import { memorySlot } from "../../game/saveSlot";
import { createGameStore, type GameStore } from "../../game/store";
import { GameStoreProvider } from "../../game/useGame";
import { format, strings } from "../../i18n";

const t = strings.rules;

function setup(): GameStore {
  const store = createGameStore({ coach: () => null, slot: memorySlot(), seed: () => 5, settings: { speed: "normal" } });
  render(
    <GameStoreProvider store={store}>
      <App />
    </GameStoreProvider>,
  );
  return store;
}

function openEditor(store: GameStore, id = CLASSIC_PROFILE_ID) {
  act(() => store.getState().openScreen("rules"));
  act(() => store.getState().editRuleProfile(id));
}

const editedRules = (store: GameStore): TableRules => {
  const st = store.getState();
  return st.ruleProfiles.custom.find((p) => p.id === st.editingProfileId)!.rules;
};

const BOOL_KEYS = [
  "misdealIfWeakTrumpHand",
  "trumpMustOvertake",
  "trumpMustRuff",
  "noTrumpLeadUntilBroken",
  "penaltyMustOvertake",
  "noHeartLeadUntilBroken",
  "mustDiscardPenaltyWhenVoid",
  "mustDropPenaltyWhenBeaten",
  "endWhenPenaltiesGone",
] as const;

beforeEach(() => localStorage.clear());

describe("Masa kuralları", () => {
  it("Ayarlar ve Yeni oyun ekranından açılır; seçili profil adı görünür", () => {
    const store = setup();
    act(() => store.getState().openScreen("settings"));
    fireEvent.click(screen.getByRole("button", { name: new RegExp(strings.settings.tableRules) }));
    expect(store.getState().screen).toBe("rules");
    expect(screen.getByRole("radio", { name: new RegExp(t.classicName) })).toHaveAttribute("aria-checked", "true");
    fireEvent.click(screen.getByRole("button", { name: strings.app.back }));
    expect(store.getState().screen).toBe("settings");

    act(() => store.getState().goTo("newGame"));
    fireEvent.click(screen.getByRole("button", { name: new RegExp(strings.newGame.tableRules) }));
    expect(store.getState().screen).toBe("rules");
  });

  it("Klasik King'de ilk değişiklik 'Bizim masa' kopyasını açar; Klasik aynı kalır", () => {
    const store = setup();
    openEditor(store);
    expect(screen.getByText(t.classicNotice)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("switch", { name: t.fields.penaltyMustOvertake[0] }));
    const st = store.getState();
    expect(st.editingProfileId).not.toBe(CLASSIC_PROFILE_ID);
    expect(st.ruleProfiles.selectedId).toBe(st.editingProfileId);
    expect(editedRules(store).penaltyMustOvertake).toBe(true);
    expect(screen.getByRole("heading", { name: t.copyName })).toBeInTheDocument();
    expect(screen.getByText(format(t.copiedNotice, { name: t.copyName }))).toBeInTheDocument();
    expect(JSON.parse(localStorage.getItem("king.ruleProfiles")!).custom).toHaveLength(1);
  });

  it.each(BOOL_KEYS)("%s: ekrandan açılıp kapanır", (key) => {
    const store = setup();
    openEditor(store);
    const sw = () => screen.getByRole("switch", { name: t.fields[key][0] });
    expect(sw()).toHaveAttribute("aria-checked", String(CLASSIC_RULES[key]));
    fireEvent.click(sw());
    expect(editedRules(store)[key]).toBe(!CLASSIC_RULES[key]);
    expect(sw()).toHaveAttribute("aria-checked", String(!CLASSIC_RULES[key]));
    fireEvent.click(sw());
    expect(editedRules(store)[key]).toBe(CLASSIC_RULES[key]);
  });

  it("değer satırları alttan seçenek paneliyle değişir", () => {
    const store = setup();
    openEditor(store);
    const pick = (field: string, option: string) => {
      fireEvent.click(screen.getByRole("button", { name: new RegExp(field) }));
      fireEvent.click(within(screen.getByRole("radiogroup", { name: field })).getByRole("radio", { name: option }));
    };
    pick(t.fields.maxPerPenalty[0], format(t.values.times, { n: 3 }));
    pick(t.fields.firstHandsPenaltyOnly[0], format(t.values.hands, { n: 5 }));
    pick(t.fields.kingEndsGame[0], format(t.values.hands, { n: 13 }));
    pick(t.fields.direction[0], t.values.cw);
    pick(t.fields.firstSelector[0], t.values.random);
    pick(t.fields.overtakeScope[0], t.values.anyTrump);
    pick(t.fields.selectionMode[0], t.values.naturel);
    expect(editedRules(store)).toMatchObject({
      maxPerPenalty: 3,
      firstHandsPenaltyOnly: 5,
      kingEndsGame: 13,
      direction: "cw",
      firstSelector: "random",
      overtakeScope: "anyTrump",
      selectionMode: "naturel",
    });
    // Naturel düzende seçmeliye özgü satırlar gizlenir.
    expect(screen.queryByRole("button", { name: new RegExp(t.fields.maxPerPenalty[0]) })).toBeNull();
  });

  it("puanlar düzenlenir, toplam yeniden hesaplanır; Varsayılana dön Klasik'e döner", () => {
    const store = setup();
    openEditor(store);
    expect(screen.getByTestId("rules-total")).toHaveTextContent("0");
    fireEvent.change(screen.getByRole("textbox", { name: format(t.scoreInput, { name: t.scoreLabels.kupa }) }), { target: { value: "40" } });
    expect(editedRules(store).scores.kupa).toBe(-40);
    expect(screen.getByTestId("rules-total")).toHaveTextContent("−260");
    expect(screen.getByText(format(t.nonZeroNote, { total: "−260" }))).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: t.reset }));
    expect(editedRules(store)).toEqual(CLASSIC_RULES);
    expect(screen.getByRole("status")).toHaveTextContent(t.resetDone);
  });

  it("profil adı değişir, profil silinir ve Klasik seçilir", () => {
    const store = setup();
    act(() => store.getState().openScreen("rules"));
    fireEvent.click(screen.getByRole("button", { name: new RegExp(t.newProfile) }));
    expect(store.getState().screen).toBe("ruleEditor");
    fireEvent.change(screen.getByRole("textbox", { name: t.name }), { target: { value: "Cuma" } });
    expect(store.getState().ruleProfiles.custom[0]!.name).toBe("Cuma");
    fireEvent.click(screen.getByRole("button", { name: t.delete }));
    fireEvent.click(screen.getByRole("button", { name: t.deleteYes }));
    expect(store.getState().ruleProfiles.custom).toHaveLength(0);
    expect(store.getState().ruleProfiles.selectedId).toBe(CLASSIC_PROFILE_ID);
    expect(store.getState().screen).toBe("rules");
  });

  it("yeni oyun seçili profilin kurallarıyla başlar", () => {
    const store = setup();
    openEditor(store);
    fireEvent.click(screen.getByRole("switch", { name: t.fields.penaltyMustOvertake[0] }));
    act(() => store.getState().goTo("newGame"));
    expect(screen.getByText(t.copyName)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: strings.newGame.start }));
    expect(store.getState().session!.state.rules.penaltyMustOvertake).toBe(true);
  });
});
