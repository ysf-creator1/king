import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";
import { App } from "../../App";
import { CLASSIC_RULES } from "@king/engine";
import type { RuleProfiles } from "../../game/ruleProfiles";
import { memorySlot } from "../../game/saveSlot";
import { createMemoryStore } from "../../game/storage";
import { createGameStore } from "../../game/store";
import { GameStoreProvider } from "../../game/useGame";
import { format, strings } from "../../i18n";
import { createCalcRepository, MIRROR_KEY } from "../../scorekeeper/repository";
import { createCalcStore, currentSession, type CalcStore } from "../../scorekeeper/store";
import { CalcStoreProvider } from "../../scorekeeper/useCalc";
import { openKingPage } from "../../test/menu";

const t = strings.calc;

function memoryLocal() {
  const data = new Map<string, string>();
  return {
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => void data.set(k, v),
    removeItem: (k: string) => void data.delete(k),
    data,
  };
}

let kv = createMemoryStore();
let local = memoryLocal();
let clock = 1_000;

beforeEach(() => {
  kv = createMemoryStore();
  local = memoryLocal();
  clock = new Date(2026, 11, 14, 20, 0).getTime();
});

function makeStore(): CalcStore {
  let n = 0;
  return createCalcStore({ repo: createCalcRepository(kv, local), now: () => ++clock, newId: () => `id-${++n}` });
}

async function setup(calc = makeStore(), ruleProfiles?: RuleProfiles) {
  const game = createGameStore({ coach: () => null, slot: memorySlot(), seed: () => 5, settings: { speed: "normal" }, ruleProfiles });
  render(
    <GameStoreProvider store={game}>
      <CalcStoreProvider store={calc}>
        <App />
      </CalcStoreProvider>
    </GameStoreProvider>,
  );
  openKingPage();
  fireEvent.click(screen.getByRole("button", { name: strings.gameMenu.scorekeeper }));
  await screen.findByRole("button", { name: new RegExp(t.newSession) });
  return calc;
}

async function startSession(names = ["Ali", "Burak", "Ceren", "Deniz"]) {
  fireEvent.click(screen.getByRole("button", { name: new RegExp(t.newSession) }));
  names.forEach((name, i) => {
    fireEvent.change(screen.getByRole("textbox", { name: format(t.playerN, { n: i + 1 }) }), { target: { value: name } });
  });
  fireEvent.change(screen.getByRole("textbox", { name: t.sessionName }), { target: { value: "Cuma King gecesi" } });
  fireEvent.click(screen.getByRole("button", { name: t.start }));
  await screen.findByRole("heading", { name: t.title });
}

const chip = (label: RegExp) => within(screen.getByRole("radiogroup", { name: t.whatPlayed })).getByRole("radio", { name: label });
const plus = (name: string, times = 1) => {
  for (let i = 0; i < times; i++) fireEvent.click(screen.getByRole("button", { name: format(t.increase, { name }) }));
};
const saveButton = () => screen.getByRole("button", { name: t.saveHand });

describe("Hesaplayıcı ekranı", () => {
  it("el girişi: doğrulama, kaydet, tablo ve sıradaki seçen", async () => {
    const calc = await setup();
    await startSession();
    expect(screen.getByRole("heading", { name: /El 1\/20 · Seçen:/ })).toHaveTextContent("Ali");
    // İlk 4 elde koz seçilemez.
    expect(chip(/^Koz/)).toBeDisabled();
    expect(screen.getByText(format(t.blocked.penaltyOnly, { n: 4 }))).toBeInTheDocument();
    expect(saveButton()).toBeDisabled();

    fireEvent.click(chip(/^Kız 0\/2/));
    plus("Ali");
    plus("Burak", 2);
    expect(screen.getByText(/! 3\/4 girildi, 1 eksik/)).toBeInTheDocument();
    expect(saveButton()).toBeDisabled();
    plus("Deniz");
    expect(screen.getByText(/✓ 4\/4 dağıtıldı · toplam −400/)).toBeInTheDocument();
    expect(saveButton()).toBeEnabled();
    fireEvent.click(saveButton());

    expect(screen.getByRole("heading", { name: /El 2\/20 · Seçen:/ })).toHaveTextContent("Burak");
    expect(screen.getByRole("button", { name: format(t.editRow, { hand: 1, contract: "Kız" }) })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /^Burak −200/ })).toBeInTheDocument();
    expect(chip(/^Kız 1\/2/)).toBeEnabled();
    // Kayıt hem IndexedDB'ye hem localStorage yedeğine gider.
    expect(JSON.parse(local.data.get(MIRROR_KEY)!).hands).toHaveLength(1);
    expect(currentSession(calc.getState())!.hands).toHaveLength(1);
  });

  it("toplam dolunca artı düğmeleri kilitlenir, fazla giriş yapılamaz", async () => {
    await setup();
    await startSession();
    fireEvent.click(chip(/^Kız/));
    plus("Ali", 3);
    expect(screen.getByRole("button", { name: format(t.increase, { name: "Ali" }) })).toBeEnabled();
    plus("Burak");
    for (const name of ["Ali", "Burak", "Ceren", "Deniz"]) {
      expect(screen.getByRole("button", { name: format(t.increase, { name }) })).toBeDisabled();
    }
    fireEvent.click(screen.getByRole("button", { name: format(t.decrease, { name: "Ali" }) }));
    expect(screen.getByRole("button", { name: format(t.increase, { name: "Ceren" }) })).toBeEnabled();
  });

  it("koz: renk sorulmaz; düzenle, geri al", async () => {
    // Koz 2. elden açık olsun (Klasik'te ilk 4 el yalnız ceza).
    const early: RuleProfiles = { custom: [{ id: "p1", name: "Erken koz", rules: { ...CLASSIC_RULES, firstHandsPenaltyOnly: 1 } }], selectedId: "p1" };
    const calc = await setup(makeStore(), early);
    await startSession();
    fireEvent.click(chip(/^Kupa/));
    plus("Ali", 13);
    fireEvent.click(saveButton());
    // Koz rengi sorulmaz.
    fireEvent.click(chip(/^Koz 0\/8/));
    plus("Burak", 13);
    expect(screen.queryByRole("radio", { name: "Maça" })).toBeNull();
    fireEvent.click(saveButton());
    expect(screen.getByRole("button", { name: /^Burak \+650/ })).toBeInTheDocument();

    // Satıra dokun → düzenle: Kupa'yı Kız yap.
    fireEvent.click(screen.getByRole("button", { name: format(t.editRow, { hand: 1, contract: "Kupa" }) }));
    expect(screen.getByRole("heading", { name: /El 1 düzenleniyor/ })).toBeInTheDocument();
    fireEvent.click(chip(/^Kız/));
    plus("Ceren", 4);
    fireEvent.click(screen.getByRole("button", { name: t.saveEdit }));
    expect(currentSession(calc.getState())!.hands.map((h) => h.contract)).toEqual(["kiz", "koz"]);

    fireEvent.click(screen.getByRole("button", { name: t.undo }));
    expect(currentSession(calc.getState())!.hands.map((h) => h.contract)).toEqual(["kupa", "koz"]);
    expect(screen.getByText(t.undone)).toBeInTheDocument();

    // Sil.
    fireEvent.click(screen.getByRole("button", { name: format(t.editRow, { hand: 2, contract: "Koz" }) }));
    fireEvent.click(screen.getByRole("button", { name: t.deleteHand }));
    expect(currentSession(calc.getState())!.hands.map((h) => h.contract)).toEqual(["kupa"]);
  });

  it("seçeni elle değiştirme", async () => {
    await setup();
    await startSession();
    fireEvent.click(screen.getByRole("button", { name: `${t.selector}: Ali` }));
    fireEvent.click(within(screen.getByRole("radiogroup", { name: t.selector })).getByRole("radio", { name: "Ceren" }));
    expect(screen.getByRole("heading", { name: /El 1\/20 · Seçen:/ })).toHaveTextContent("Ceren");
  });

  it("oyun sonu: sıfır toplam doğrulanır, kazanan yazılır", async () => {
    const calc = makeStore();
    // 19 eli depodan doldur, son eli ekrandan gir.
    act(() =>
      calc.getState().create({ name: "Test", players: ["Ali", "Burak", "Ceren", "Deniz"], selectionMode: "naturel", firstSelector: 0 }),
    );
    for (let i = 0; i < 19; i++) {
      const st = calc.getState();
      const units = { elAlmaz: 13, kupa: 13, erkek: 8, kiz: 4, sonIki: 2, rifki: 1, koz: 13 }[st.draft!.contract!];
      for (let k = 0; k < units; k++) calc.getState().bump(((i + k) % 4) as 0 | 1 | 2 | 3, 1);
      calc.getState().saveDraft();
    }
    act(() => calc.getState().openList());
    await setup(calc);
    fireEvent.click(screen.getByRole("button", { name: format(t.open, { name: "Test" }) }));
    expect(screen.getByRole("heading", { name: /El 20\/20/ })).toBeInTheDocument();
    plus("Ceren", 13);
    fireEvent.click(saveButton());
    expect(screen.getByText(t.gameOver)).toBeInTheDocument();
    expect(screen.getByText(`${format(t.zeroOk, { total: "0" })} ✓`)).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: /kazandı$/ })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: t.shareImage })).toBeInTheDocument();
  });

  it("geçmiş: kayıtlar yeniden açılışta gelir, silinir", async () => {
    const first = await setup();
    await startSession();
    fireEvent.click(chip(/^Rıfkı/));
    plus("Deniz");
    fireEvent.click(saveButton());
    await act(() => first.getState().openList());
    expect(screen.getByRole("button", { name: format(t.open, { name: "Cuma King gecesi" }) })).toHaveTextContent("El 1/20");

    // Yeni depo, aynı kayıt yeri: geçmiş geri gelir.
    const second = makeStore();
    await second.getState().load();
    expect(second.getState().sessions).toHaveLength(1);
    expect(second.getState().sessions[0]!.hands[0]!.counts).toEqual([0, 0, 0, 1]);

    fireEvent.click(screen.getByRole("button", { name: `${t.deleteSession}: Cuma King gecesi` }));
    fireEvent.click(screen.getByRole("button", { name: t.delete }));
    expect(screen.getByText(t.empty)).toBeInTheDocument();
    await waitFor(async () => expect(await kv.get("calc.sessions")).toEqual([]));
    expect(local.data.has(MIRROR_KEY)).toBe(false);
  });

  it("kurulum son hesabın oyuncularını önerir", async () => {
    await setup();
    await startSession(["Ece", "Fırat", "Gül", "Hakan"]);
    fireEvent.click(screen.getByRole("button", { name: strings.app.back }));
    fireEvent.click(screen.getByRole("button", { name: new RegExp(t.newSession) }));
    expect(screen.getByRole("textbox", { name: format(t.playerN, { n: 2 }) })).toHaveValue("Fırat");
  });
});

describe("Hesaplayıcı kaydı", () => {
  it("IndexedDB yazması kaybolsa da localStorage yedeğinden son oturum gelir", async () => {
    const calc = makeStore();
    calc.getState().create({ name: "A", players: ["a", "b", "c", "d"], selectionMode: "secmeli", firstSelector: 0 });
    calc.getState().pickContract("rifki");
    calc.getState().bump(2, 1);
    calc.getState().saveDraft();
    // Sayfa kapandı: IndexedDB'ye hiç yazılmamış gibi.
    kv = createMemoryStore();
    const reopened = makeStore();
    await reopened.getState().load();
    expect(reopened.getState().sessions[0]!.hands).toHaveLength(1);
  });

  it("içe aktarma: bozuk dosya uyarı verir, geçerli dosya birleşir", () => {
    const a = makeStore();
    a.getState().create({ name: "A", players: ["a", "b", "c", "d"], selectionMode: "secmeli", firstSelector: 0 });
    const text = a.getState().exportText();
    const b = makeStore();
    b.getState().importText("bozuk");
    expect(b.getState().notice).toBe(t.importFailed);
    b.getState().importText(text);
    expect(b.getState().sessions.map((s) => s.name)).toEqual(["A"]);
    expect(b.getState().notice).toBe(format(t.imported, { n: 1 }));
  });

  it("kurulumda masa kuralları profili seçilir; hesap o kurallarla açılır (M6)", async () => {
    const profiles: RuleProfiles = {
      custom: [{ id: "p1", name: "Cuma masası", rules: { ...CLASSIC_RULES, firstHandsPenaltyOnly: 5, selectionMode: "naturel" } }],
      selectedId: "p1",
    };
    const calc = await setup(makeStore(), profiles);
    fireEvent.click(screen.getByRole("button", { name: new RegExp(t.newSession) }));
    const group = screen.getByRole("radiogroup", { name: strings.newGame.tableRules });
    expect(within(group).getByRole("radio", { name: "Cuma masası" })).toHaveAttribute("aria-checked", "true");
    // Seçim düzeni profilden gelir.
    expect(within(screen.getByRole("radiogroup", { name: strings.newGame.selectionMode })).getByRole("radio", { name: strings.newGame.naturel })).toHaveAttribute(
      "aria-checked",
      "true",
    );
    fireEvent.click(within(screen.getByRole("radiogroup", { name: strings.newGame.selectionMode })).getByRole("radio", { name: strings.newGame.secmeli }));
    fireEvent.click(screen.getByRole("button", { name: t.start }));
    await screen.findByRole("heading", { name: t.title });
    expect(currentSession(calc.getState())!.rules).toMatchObject({ firstHandsPenaltyOnly: 5, selectionMode: "secmeli" });

    // Klasik seçilirse Klasik kurallar.
    act(() => calc.getState().openList());
    fireEvent.click(await screen.findByRole("button", { name: new RegExp(t.newSession) }));
    fireEvent.click(within(screen.getByRole("radiogroup", { name: strings.newGame.tableRules })).getByRole("radio", { name: strings.rules.classicName }));
    fireEvent.click(screen.getByRole("button", { name: t.start }));
    await screen.findByRole("heading", { name: t.title });
    expect(currentSession(calc.getState())!.rules.firstHandsPenaltyOnly).toBe(4);
  });
});
