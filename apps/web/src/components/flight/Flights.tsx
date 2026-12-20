/**
 * Masadaki nesnelerin uçuşu: kart, taş nereden geldiyse oradan gelir, nereye gittiyse oraya gider.
 *
 * Kök öğenin altındaki DOM değişiklikleri (MutationObserver) her seferinde ölçülür; önceki ölçümle
 * fark `planFlights` ile çıkarılır. Uçan şey gerçek öğenin kopyasıdır: sabit bir katmanda kaynaktan
 * hedefe yay çizerek gider, kapalı geliyorsa yolda açılır; o sırada gerçek öğe gizlenir. Oyun
 * tahtaları `useFlightHints` ile yeni gelenin kaynağını ve gidenin hedefini söyler.
 */
import { createContext, useContext, useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import { createPortal } from "react-dom";
import { flightDuration, planFlights, type FlightHints, type Plan, type Snap } from "./plan";
import s from "./Flights.module.css";

interface FlightContextValue {
  setHints(hints: FlightHints): void;
}

const FlightContext = createContext<FlightContextValue | null>(null);

/** Tahta, o anki görüşe göre ipuçlarını verir (her çizimde güncellenir). */
export function useFlightHints(hints: FlightHints): void {
  const ctx = useContext(FlightContext);
  useLayoutEffect(() => {
    ctx?.setHints(hints);
  });
}

/** Sağlayıcının altında ipucu veren boş bileşen (ipucunu hesaplayan bileşen sağlayıcının üstündeyse). */
export function FlightHintsOf({ hints }: { hints: FlightHints }): null {
  useFlightHints(hints);
  return null;
}

interface Measured {
  readonly snaps: Map<string, Snap>;
  readonly elements: Map<string, HTMLElement>;
  readonly width: number;
  readonly height: number;
}

const EMPTY: FlightHints = {};
/** Aynı anda bundan çok uçuş olursa (ör. ekran yeniden kuruldu) hiçbiri oynanmaz. */
const MAX_FLIGHTS = 64;

/** Öğenin ekrandaki yeri; atalarının dönüş ve ölçeği toplanır (yelpazedeki kart). */
function measureAll(root: HTMLElement): Measured {
  const frames = new Map<Element, { rot: number; scale: number }>();
  const frame = (el: Element | null): { rot: number; scale: number } => {
    if (el === null || el === document.documentElement) return { rot: 0, scale: 1 };
    const known = frames.get(el);
    if (known) return known;
    const parent = frame(el.parentElement);
    const transform = getComputedStyle(el).transform;
    let { rot, scale } = parent;
    if (transform && transform !== "none") {
      const m = new DOMMatrixReadOnly(transform);
      rot += (Math.atan2(m.b, m.a) * 180) / Math.PI;
      scale *= Math.hypot(m.a, m.b);
    }
    const value = { rot, scale };
    frames.set(el, value);
    return value;
  };
  const snaps = new Map<string, Snap>();
  const elements = new Map<string, HTMLElement>();
  for (const el of root.querySelectorAll<HTMLElement>("[data-fly]")) {
    const key = el.dataset.fly!;
    if (snaps.has(key) || el.offsetWidth === 0) continue;
    const r = el.getBoundingClientRect();
    const { rot, scale } = frame(el);
    const zone = el.closest<HTMLElement>("[data-zone]")?.dataset.zone ?? "";
    snaps.set(key, {
      cx: r.left + r.width / 2,
      cy: r.top + r.height / 2,
      w: el.offsetWidth,
      h: el.offsetHeight,
      rot,
      scale,
      zone,
    });
    elements.set(key, el);
  }
  return {
    snaps,
    elements,
    width: window.innerWidth,
    height: window.innerHeight,
  };
}

function anchorSnap(root: HTMLElement, anchor: string): Snap | null {
  // Oyuncuya giden/gelen: elinin görüntüsü varsa oraya, yoksa kutusuna.
  const seat = /^seat-(\d+)$/.exec(anchor);
  const el = seat
    ? (root.querySelector<HTMLElement>(`[data-anchor="hand-${seat[1]}"]`) ?? root.querySelector<HTMLElement>(`[data-seat="${seat[1]}"]`))
    : root.querySelector<HTMLElement>(`[data-anchor="${anchor}"]`);
  if (!el) return null;
  const r = el.getBoundingClientRect();
  if (r.width === 0 && r.height === 0) return null;
  return {
    cx: r.left + r.width / 2,
    cy: r.top + r.height / 2,
    w: r.width,
    h: r.height,
    rot: 0,
    scale: 1,
    zone: anchor,
  };
}

/** Uçan kopya: kendi boyutunu ve kart/taş boyut değişkenlerini taşır. */
function copyOf(el: HTMLElement, w: number, h: number): HTMLElement {
  const copy = el.cloneNode(true) as HTMLElement;
  copy.removeAttribute("data-fly");
  copy.removeAttribute("id");
  copy.classList.add(s.face!);
  copy.style.cssText = "";
  copy.style.setProperty("width", `${w}px`);
  copy.style.setProperty("height", `${h}px`);
  copy.style.setProperty("--card-w", `${w}px`);
  copy.style.setProperty("--card-h", `${h}px`);
  copy.style.setProperty("--tile", `${w}px`);
  return copy;
}

const hidden = new WeakMap<HTMLElement, number>();
function hide(el: HTMLElement): () => void {
  hidden.set(el, (hidden.get(el) ?? 0) + 1);
  el.style.visibility = "hidden";
  return () => {
    const n = (hidden.get(el) ?? 1) - 1;
    hidden.set(el, n);
    if (n <= 0) el.style.visibility = "";
  };
}

interface FlyOptions {
  readonly delay: number;
  readonly scale: number;
  readonly back?: HTMLElement | undefined;
  /** Kapalıdan açığa ("open") ya da açıktan kapalıya ("close") döner. */
  readonly turn?: "open" | "close" | undefined;
  readonly fadeIn?: boolean;
  readonly fadeOut?: boolean;
  readonly reveal?: HTMLElement | undefined;
}

function shortest(from: number, to: number): number {
  return ((((to - from + 540) % 360) + 360) % 360) - 180;
}

function fly(layer: HTMLElement, face: HTMLElement, from: Snap, to: Snap, o: FlyOptions): void {
  const box = document.createElement("div");
  box.className = s.flight!;
  box.style.left = `${to.cx - to.w / 2}px`;
  box.style.top = `${to.cy - to.h / 2}px`;
  box.style.width = `${to.w}px`;
  box.style.height = `${to.h}px`;
  box.append(face);
  if (o.turn && o.back) {
    o.back.classList.add(s.backFace!);
    box.append(o.back);
  }
  layer.append(box);
  const dx = from.cx - to.cx;
  const dy = from.cy - to.cy;
  const distance = Math.hypot(dx, dy);
  const lift = Math.min(48, distance * 0.16);
  const s0 = (from.w * from.scale) / to.w;
  const s1 = to.scale;
  const r0 = from.rot;
  const r1 = from.rot + shortest(from.rot, to.rot);
  const y0 = o.turn === "open" ? 180 : 0;
  const y1 = o.turn === "close" ? 180 : 0;
  const at = (x: number, y: number, r: number, ry: number, sc: number) =>
    `perspective(900px) translate(${x}px, ${y}px) rotate(${r}deg) rotateY(${ry}deg) scale(${sc})`;
  const frames: Keyframe[] = [
    { offset: 0, transform: at(dx, dy, r0, y0, s0), opacity: o.fadeIn ? 0 : 1 },
    {
      offset: 0.5,
      transform: at(dx / 2, dy / 2 - lift, (r0 + r1) / 2, (y0 + y1) / 2, Math.max(s0, s1) * 1.06),
      opacity: 1,
    },
    ...(o.fadeOut ? [{ offset: 0.8, opacity: 1 }] : []),
    { offset: 1, transform: at(0, 0, r1, y1, s1), opacity: o.fadeOut ? 0 : 1 },
  ];
  const show = o.reveal ? hide(o.reveal) : null;
  const animation = box.animate(frames, {
    duration: flightDuration(distance) * o.scale,
    delay: o.delay * o.scale,
    easing: "cubic-bezier(0.3, 0.7, 0.35, 1)",
    fill: "backwards",
  });
  const done = () => {
    show?.();
    box.remove();
  };
  animation.onfinish = done;
  animation.oncancel = done;
}

/** Planı oynatır. Kaynak ya da hedef ekranda yoksa o uçuş atlanır. */
function perform(
  plans: readonly Plan[],
  root: HTMLElement,
  layer: HTMLElement,
  templates: HTMLElement,
  prev: Measured,
  next: Measured,
  scale: number,
  played: Set<string>,
): void {
  const template = (kind: "card" | "tile") => templates.querySelector<HTMLElement>(`[data-template="${kind}"] > *`);
  const backFor = (key: string, w: number, h: number) => {
    const t = template(key.startsWith("t:") ? "tile" : "card");
    return t ? copyOf(t, w, h) : undefined;
  };
  for (const plan of plans) {
    if (plan.type === "move") {
      const el = next.elements.get(plan.key)!;
      if (el.closest("[data-no-fly]")) continue;
      fly(layer, copyOf(el, plan.to.w, plan.to.h), plan.from, plan.to, {
        delay: plan.delay,
        scale,
        reveal: el,
      });
    } else if (plan.type === "enter") {
      const el = next.elements.get(plan.key)!;
      const source = anchorSnap(root, plan.anchor);
      if (!source) continue;
      const from: Snap = {
        ...source,
        w: plan.to.w,
        h: plan.to.h,
        scale: plan.to.scale * 0.6,
      };
      const back = plan.faceDown ? backFor(plan.key, plan.to.w, plan.to.h) : undefined;
      fly(layer, copyOf(el, plan.to.w, plan.to.h), from, plan.to, {
        delay: plan.delay,
        scale,
        reveal: el,
        turn: back ? "open" : undefined,
        back,
        fadeIn: true,
      });
    } else if (plan.type === "exit") {
      const el = prev.elements.get(plan.key)!;
      const target = anchorSnap(root, plan.anchor);
      if (!target) continue;
      const to: Snap = {
        ...target,
        w: plan.from.w,
        h: plan.from.h,
        scale: plan.from.scale * 0.6,
      };
      const back = plan.faceDown ? backFor(plan.key, plan.from.w, plan.from.h) : undefined;
      fly(layer, copyOf(el, plan.from.w, plan.from.h), plan.from, to, {
        delay: plan.delay,
        scale,
        turn: back ? "close" : undefined,
        back,
        fadeOut: true,
      });
    } else {
      played.add(plan.id);
      const t = template(plan.kind);
      const a = anchorSnap(root, plan.from);
      const b = anchorSnap(root, plan.to);
      if (!t || !a || !b) continue;
      const w = t.offsetWidth;
      const h = t.offsetHeight;
      fly(layer, copyOf(t, w, h), { ...a, w, h, scale: 0.7 }, { ...b, w, h, scale: 0.7 }, { delay: plan.delay, scale, fadeIn: true, fadeOut: true });
    }
  }
}

/**
 * Uçuşları açar: `root` altındaki `data-fly` öğeleri izlenir. `scale` 0 ise (Anında, azaltılmış
 * hareket) hiçbir şey uçmaz. `templates`: yolda görünen kapalı kart ve taş.
 */
export function FlightProvider({
  rootRef,
  scale,
  templates,
  children,
}: {
  rootRef: RefObject<HTMLElement | null>;
  scale: number;
  templates: { readonly card: ReactNode; readonly tile: ReactNode };
  children: ReactNode;
}) {
  const hints = useRef<FlightHints>(EMPTY);
  const scaleRef = useRef(scale);
  const layerRef = useRef<HTMLDivElement>(null);
  const templatesRef = useRef<HTMLDivElement>(null);
  const [value] = useState<FlightContextValue>(() => ({
    setHints(next) {
      hints.current = next;
    },
  }));
  useLayoutEffect(() => {
    scaleRef.current = scale;
  }, [scale]);

  useLayoutEffect(() => {
    const root = rootRef.current;
    const layer = layerRef.current;
    const tpl = templatesRef.current;
    if (!root || !layer || !tpl || typeof MutationObserver === "undefined") return;
    const reduced = typeof matchMedia === "function" ? matchMedia("(prefers-reduced-motion: reduce)") : null;
    let last = measureAll(root);
    const played = new Set<string>();
    const startMotion = reduced?.matches ? 0 : scaleRef.current;
    if (hints.current.fresh && startMotion > 0) {
      // Yeni oyun: dağıtım ilk çizimde de görünür.
      const empty: Measured = {
        snaps: new Map(),
        elements: new Map(),
        width: last.width,
        height: last.height,
      };
      perform(planFlights(empty.snaps, last.snaps, hints.current, played), root, layer, tpl, empty, last, startMotion * (hints.current.slow ?? 1), played);
    }
    // İlk çizimde görünen olaylar oynanmış sayılır (kayıtlı oyuna dönünce uçuş olmaz).
    for (const phantom of hints.current.extra ?? []) played.add(phantom.id);
    const observer = new MutationObserver(() => {
      const next = measureAll(root);
      const prev = last;
      last = next;
      const motion = reduced?.matches ? 0 : scaleRef.current;
      const current = hints.current;
      if (motion <= 0 || document.visibilityState === "hidden" || prev.width !== next.width || prev.height !== next.height) {
        for (const phantom of current.extra ?? []) played.add(phantom.id);
        return;
      }
      const plans = planFlights(prev.snaps, next.snaps, current, played);
      if (plans.length > MAX_FLIGHTS) {
        for (const phantom of current.extra ?? []) played.add(phantom.id);
        return;
      }
      perform(plans, root, layer, tpl, prev, next, motion * (current.slow ?? 1), played);
    });
    observer.observe(root, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ["class", "data-fly", "data-zone"],
    });
    // Geçişler bitince yerler yeniden ölçülür: sonraki fark yerleşmiş hâlden çıkar.
    let frame = 0;
    const settle = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        last = measureAll(root);
      });
    };
    root.addEventListener("transitionend", settle);
    root.addEventListener("animationend", settle);
    window.addEventListener("resize", settle);
    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame);
      root.removeEventListener("transitionend", settle);
      root.removeEventListener("animationend", settle);
      window.removeEventListener("resize", settle);
      for (const box of [...layer.children]) box.remove();
    };
  }, [rootRef]);

  return (
    <FlightContext.Provider value={value}>
      {children}
      {typeof document !== "undefined" &&
        createPortal(
          <>
            <div ref={layerRef} className={s.layer} aria-hidden="true" />
            <div ref={templatesRef} className={s.templates} aria-hidden="true">
              <span data-template="card">{templates.card}</span>
              <span data-template="tile">{templates.tile}</span>
            </div>
          </>,
          document.body,
        )}
    </FlightContext.Provider>
  );
}
