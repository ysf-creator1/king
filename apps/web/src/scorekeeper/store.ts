/** Hesaplayıcı durumu (Zustand). Mantık `model.ts`'te; burada yalnız ekran durumu ve kayıt. */
import { CLASSIC_RULES, type ContractKind, type PerSeat, type Seat, type SelectionMode, type TableRules } from "@king/engine";
import { createStore, type StoreApi } from "zustand/vanilla";
import { format, strings } from "../i18n";
import {
  bumpCount,
  commitDraft,
  createSession,
  deleteHand,
  draftFor,
  exportSessions,
  MAX_NAME_LENGTH,
  MAX_SESSION_NAME_LENGTH,
  mergeSessions,
  newDraft,
  parseExport,
  pickContract,
  type CalcSession,
  type Draft,
} from "./model";
import type { CalcRepository } from "./repository";

const t = strings.calc;

export type CalcView = "list" | "setup" | "session";

export interface SetupInput {
  readonly name: string;
  readonly players: PerSeat<string>;
  readonly selectionMode: SelectionMode;
  /** Masa kuralları profili (verilmezse Klasik King); seçim düzeni `selectionMode` ile ezilir. */
  readonly rules?: TableRules;
  readonly firstSelector: Seat;
}

export interface CalcState {
  readonly loaded: boolean;
  readonly view: CalcView;
  /** Yeniden eskiye. */
  readonly sessions: readonly CalcSession[];
  readonly currentId: string | null;
  readonly draft: Draft | null;
  /** Açık oturumun önceki halleri (Geri al). Bellekte; başka oturum açılınca silinir. */
  readonly undoStack: readonly CalcSession[];
  readonly notice: string | null;

  load(): Promise<void>;
  openList(): void;
  openSetup(): void;
  create(input: SetupInput): void;
  open(id: string): void;
  pickContract(kind: ContractKind): void;
  setSelector(seat: Seat): void;
  bump(seat: Seat, delta: number): void;
  saveDraft(): void;
  editHand(index: number): void;
  cancelEdit(): void;
  deleteHand(index: number): void;
  undo(): void;
  rename(name: string, players: PerSeat<string>): void;
  deleteSession(id: string): void;
  importText(text: string): void;
  exportText(): string;
  clearNotice(): void;
}

export interface CalcDeps {
  readonly repo: CalcRepository;
  readonly now?: () => number;
  readonly newId?: () => string;
}

export type CalcStore = StoreApi<CalcState>;

const UNDO_LIMIT = 30;

function randomId(): string {
  return typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

export function currentSession(state: Pick<CalcState, "sessions" | "currentId">): CalcSession | null {
  return state.sessions.find((s) => s.id === state.currentId) ?? null;
}

export function createCalcStore(deps: CalcDeps): CalcStore {
  const now = deps.now ?? Date.now;
  const newId = deps.newId ?? randomId;

  return createStore<CalcState>()((set, get) => {
    /** Açık oturumu değiştirir, kaydeder; `undoable` ise önceki hali yığına koyar. */
    const replace = (next: CalcSession, draft: Draft | null, undoable: boolean, notice: string | null = null) => {
      const state = get();
      const prev = currentSession(state);
      const sessions = mergeSessions(
        state.sessions.filter((s) => s.id !== next.id),
        [next],
      );
      const undoStack = undoable && prev ? [...state.undoStack, prev].slice(-UNDO_LIMIT) : state.undoStack;
      set({ sessions, draft, undoStack, notice });
      deps.repo.save(sessions);
    };

    const updateDraft = (fn: (d: Draft) => Draft) => {
      const { draft } = get();
      if (draft) set({ draft: fn(draft) });
    };

    return {
      loaded: false,
      view: "list",
      sessions: [],
      currentId: null,
      draft: null,
      undoStack: [],
      notice: null,

      async load() {
        const stored = await deps.repo.load();
        set({ sessions: mergeSessions(get().sessions, stored), loaded: true });
      },

      openList() {
        set({ view: "list", currentId: null, draft: null, undoStack: [], notice: null });
      },

      openSetup() {
        set({ view: "setup", notice: null });
      },

      create(input) {
        const session = createSession({
          id: newId(),
          name: input.name,
          players: input.players,
          rules: { ...(input.rules ?? CLASSIC_RULES), selectionMode: input.selectionMode },
          firstSelector: input.firstSelector,
          now: now(),
        });
        const sessions = [session, ...get().sessions];
        set({ sessions, currentId: session.id, view: "session", draft: newDraft(session), undoStack: [], notice: null });
        deps.repo.save(sessions);
      },

      open(id) {
        const session = get().sessions.find((s) => s.id === id);
        if (!session) return;
        set({ currentId: id, view: "session", draft: newDraft(session), undoStack: [], notice: null });
      },

      pickContract: (kind) => updateDraft((d) => pickContract(d, kind)),
      setSelector: (seat) => updateDraft((d) => ({ ...d, selector: seat })),
      bump: (seat, delta) => updateDraft((d) => bumpCount(d, seat, delta)),

      saveDraft() {
        const session = currentSession(get());
        const { draft } = get();
        if (!session || !draft) return;
        const next = commitDraft(session, draft, now());
        if (next === session) return;
        const hand = (draft.editIndex ?? session.hands.length) + 1;
        replace(next, newDraft(next), true, format(t.saved, { hand }));
      },

      editHand(index) {
        const session = currentSession(get());
        if (!session || index < 0 || index >= session.hands.length) return;
        set({ draft: draftFor(session, index), notice: null });
      },

      cancelEdit() {
        const session = currentSession(get());
        if (session) set({ draft: newDraft(session) });
      },

      deleteHand(index) {
        const session = currentSession(get());
        if (!session) return;
        const next = deleteHand(session, index, now());
        if (next === session) return;
        replace(next, newDraft(next), true);
      },

      undo() {
        const state = get();
        const prev = state.undoStack.at(-1);
        if (!prev) return;
        set({ undoStack: state.undoStack.slice(0, -1) });
        replace({ ...prev, updatedAt: now() }, newDraft(prev), false, t.undone);
      },

      rename(name, players) {
        const session = currentSession(get());
        if (!session) return;
        const clean = (v: string, fallback: string, max: number) => v.trim().slice(0, max) || fallback;
        replace(
          {
            ...session,
            name: clean(name, session.name, MAX_SESSION_NAME_LENGTH),
            players: players.map((p, i) => clean(p, session.players[i as Seat], MAX_NAME_LENGTH)) as unknown as PerSeat<string>,
            updatedAt: now(),
          },
          get().draft,
          true,
        );
      },

      deleteSession(id) {
        const sessions = get().sessions.filter((s) => s.id !== id);
        const closing = get().currentId === id;
        set({
          sessions,
          ...(closing ? { currentId: null, view: "list" as const, draft: null, undoStack: [] } : {}),
        });
        deps.repo.save(sessions);
      },

      importText(text) {
        const parsed = parseExport(text);
        if (!parsed) {
          set({ notice: t.importFailed });
          return;
        }
        const sessions = mergeSessions(get().sessions, parsed.sessions);
        set({ sessions, notice: [format(t.imported, { n: parsed.sessions.length }), parsed.skipped ? format(t.importSkipped, { n: parsed.skipped }) : ""].filter(Boolean).join(" ") });
        deps.repo.save(sessions);
      },

      exportText() {
        return JSON.stringify(exportSessions(get().sessions, now()), null, 1);
      },

      clearNotice() {
        set({ notice: null });
      },
    };
  });
}
