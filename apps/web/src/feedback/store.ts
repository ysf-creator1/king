/**
 * "Dayı'ya söyle": kullanıcının önerileri ve bildirdiği sorunlar. Notlar telefonda da durur (`king.feedback`);
 * durumları (okundu, yapılacak, yapıldı) ve cevaplar "Notlarım"da görünür.
 */
import { useStore } from "zustand";
import { createStore } from "zustand/vanilla";
import type { GameId, SectionId } from "../games/catalog";

/**
 * Dayı ana ekran dışında da (oyun masaları dahil) kenarda dursun mu. Uygulama yeniyken açık (kullanıcı kararı,
 * 25.12.2026); oyun oturunca `false` yapılır, Dayı yalnız ana ekranda kalır.
 */
export const DAYI_EVERYWHERE: boolean = true;

export type FeedbackKind = "idea" | "bug";
/** Notun neyle ilgili olduğu (seçmek zorunlu değil): ana ekran, bütün oyunlar, bir bölümün oyunları ya da tek oyun. */
export type FeedbackWhere = "menu" | "all" | SectionId | GameId;
export type FeedbackStatus = "queued" | "failed" | "sent" | "read" | "planned" | "done" | "declined";

export interface FeedbackNote {
  readonly id: string;
  readonly kind: FeedbackKind;
  readonly where: FeedbackWhere | null;
  readonly text: string;
  /** Sesli mesajın süresi (ms). */
  readonly voiceMs?: number;
  readonly photo?: boolean;
  readonly at: number;
  readonly status: FeedbackStatus;
  /** Dayı'nın cevabı (defterden yazılır). */
  readonly reply?: string;
  /** Son durum kullanıcıya gösterildi. */
  readonly seen?: boolean;
}

/** Panelin nereden açıldığı: oyun masasından açılınca oyun ve masanın hâli hazır gelir. */
export interface FeedbackOpen {
  readonly page: "write" | "notes";
  readonly where?: FeedbackWhere | null;
  readonly kind?: FeedbackKind;
  readonly atTable?: boolean;
  /** Uygulama çöktüyse hatanın ayrıntısı. */
  readonly crash?: string;
}

export interface FeedbackState {
  readonly notes: readonly FeedbackNote[];
  readonly open: FeedbackOpen | null;
  show(open: FeedbackOpen): void;
  close(): void;
  /** Notu "bekliyor" olarak yazar, kimliğini döndürür (gönderen: sync.ts). */
  add(note: Omit<FeedbackNote, "id" | "at" | "status">): string;
  setStatus(id: string, status: FeedbackStatus): void;
  /** Sunucudaki durum ve cevapları işler; yeni "yapıldı" ya da cevap haber olur. */
  merge(list: readonly ServerNote[]): void;
  markSeen(): void;
}

/** `/api/not/benim` yanıtındaki bir not. */
export interface ServerNote {
  readonly id: string;
  readonly durum: string;
  readonly okundu?: boolean;
  readonly cevap?: string;
}

const KEY = "king.feedback";
/** Telefonda tutulan en çok not. */
const MAX_NOTES = 60;

function statusOf(n: ServerNote): FeedbackStatus {
  if (n.durum === "yapilacak") return "planned";
  if (n.durum === "yapildi") return "done";
  if (n.durum === "kalsin") return "declined";
  return n.okundu === true ? "read" : "sent";
}

export function mergeNotes(notes: readonly FeedbackNote[], list: readonly ServerNote[]): readonly FeedbackNote[] {
  const byId = new Map(list.map((n) => [n.id, n]));
  let changed = false;
  const next = notes.map((note) => {
    const server = byId.get(note.id);
    if (!server || note.status === "queued") return note;
    const status = statusOf(server);
    const reply = typeof server.cevap === "string" && server.cevap !== "" ? server.cevap : undefined;
    if (status === note.status && reply === note.reply) return note;
    changed = true;
    const news = (status === "done" && note.status !== "done") || (reply !== undefined && reply !== note.reply);
    const { reply: _old, ...rest } = note;
    return { ...rest, status, ...(reply !== undefined ? { reply } : {}), seen: news ? false : (note.seen ?? true) };
  });
  return changed ? next : notes;
}

function load(): FeedbackNote[] {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? "[]") as unknown;
    return Array.isArray(raw) ? (raw as FeedbackNote[]) : [];
  } catch {
    return [];
  }
}

function save(notes: readonly FeedbackNote[]): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(notes));
  } catch {
    /* depolama kapalı: not bellekte kalır */
  }
}

export const feedbackStore = createStore<FeedbackState>((set, get) => ({
  notes: load(),
  open: null,
  show: (open) => set({ open }),
  close: () => set({ open: null }),
  add(note) {
    const next: FeedbackNote = { ...note, id: crypto.randomUUID(), at: Date.now(), status: "queued", seen: true };
    const notes = [next, ...get().notes].slice(0, MAX_NOTES);
    save(notes);
    set({ notes });
    return next.id;
  },
  setStatus(id, status) {
    const notes = get().notes.map((n) => (n.id === id ? { ...n, status } : n));
    save(notes);
    set({ notes });
  },
  merge(list) {
    const notes = mergeNotes(get().notes, list);
    if (notes === get().notes) return;
    save(notes);
    set({ notes });
  },
  markSeen() {
    const notes = get().notes.map((n) => (n.seen ? n : { ...n, seen: true }));
    save(notes);
    set({ notes });
  },
}));

export function useFeedback<T>(selector: (s: FeedbackState) => T): T {
  return useStore(feedbackStore, selector);
}

const answered = (n: FeedbackNote) => n.status === "done" || n.reply !== undefined;

/** Kullanıcının henüz görmediği en yeni haber (yapıldı ya da cevap). */
export function newsOf(notes: readonly FeedbackNote[]): FeedbackNote | null {
  return notes.find((n) => !n.seen && answered(n)) ?? null;
}

/** Zarfta duran son haberler (görülenler de; en çok 3). */
export function answersOf(notes: readonly FeedbackNote[]): readonly FeedbackNote[] {
  return notes.filter(answered).slice(0, 3);
}
