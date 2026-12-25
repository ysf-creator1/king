/** Tahta görünüşleri (kullanıcı kararı, 26.12.2026; varsayılan Sedefli ceviz). Hepsi kodla çizilir (`paint.ts`), resim dosyası yok. */
import type { CSSProperties } from "react";
import type { TavlaSkin } from "../../../game/settings";

type Pair = readonly [string, string];

export interface Skin {
  readonly ground: "wood" | "tile" | "velvet" | "flat";
  readonly frame: Pair;
  readonly field: Pair;
  /** Çift ve tek numaralı dilimler. */
  readonly even: Pair;
  readonly odd: Pair;
  /** Dilim ve zemin kenarındaki ince çizgi. */
  readonly line: string;
  readonly number: string;
  /** Gidilecek yerin ışığı. */
  readonly glow: string;
  /** İki zarla gidilen yer. */
  readonly two: string;
  readonly me: Checker;
  readonly op: Checker;
  readonly die: string;
  readonly pip: string;
}

interface Checker {
  readonly color: string;
  readonly face: string;
  readonly rim: string;
  /** Üst üste çok pul varken yazan sayı. */
  readonly text: string;
}

const shine = (alpha: string, size: number) => `radial-gradient(circle at 34% 28%,#fff${alpha} 0 ${size}%,#0000 34%)`;
const flower = (petal: string, base: string, ring: string, edge: string) =>
  `${shine("9", 7)},radial-gradient(circle,${petal} 0 8%,#0000 10%),radial-gradient(circle,#0000 0 32%,${base} 34% 47%,${ring} 49% 54%,${edge} 56%),repeating-conic-gradient(${base} 0 13deg,${petal} 20deg 40deg,${base} 47deg 60deg)`;

export const SKINS: Readonly<Record<TavlaSkin, Skin>> = {
  walnut: {
    ground: "wood",
    frame: ["#5a3218", "#2c1508"],
    field: ["#8a5a31", "#6d4322"],
    even: ["#f0d9a8", "#cfa868"],
    odd: ["#3a1b0d", "#1f0d05"],
    line: "#f3e7cf",
    number: "#f7e6c0",
    glow: "#5ff0d8",
    two: "#ffd766",
    me: { color: "#efe2c4", face: `${shine("f", 8)},radial-gradient(circle,#efe3c8 0 34%,#cdbb93 36% 40%,#f8efda 43% 60%,#d9c8a2 63% 66%,#f5ead0 69%)`, rim: "inset 0 0 0 1px #8d774b", text: "#23170c" },
    op: { color: "#7d1f1c", face: `${shine("6", 6)},radial-gradient(circle,#7d1f1c 0 34%,#4a0d0d 36% 40%,#8f2a24 43% 60%,#4f100f 63% 66%,#7a1d1a 69%)`, rim: "inset 0 0 0 1px #2c0606", text: "#ffffff" },
    die: "linear-gradient(140deg,#fffdf4,#eadfc6)",
    pip: "#3a1408",
  },
  tile: {
    ground: "tile",
    frame: ["#14396f", "#0a1f42"],
    field: ["#1c4a86", "#143566"],
    even: ["#43b9b4", "#1f8a8c"],
    odd: ["#86a9dc", "#4f79bb"],
    line: "#f4f1e6",
    number: "#e8f0ff",
    glow: "#ffd34d",
    two: "#ffffff",
    me: { color: "#f6f4ec", face: flower("#2b6cc4", "#fbfaf4", "#2b6cc4", "#f1efe6"), rim: "inset 0 0 0 1px #7d93b5", text: "#0c2a5a" },
    op: { color: "#d2402a", face: flower("#ffe1d2", "#dc452c", "#ffd9c7", "#c93a22"), rim: "inset 0 0 0 1px #7c1c0d", text: "#ffffff" },
    die: "linear-gradient(140deg,#ffffff,#dfe8f2)",
    pip: "#14408a",
  },
  velvet: {
    ground: "velvet",
    frame: ["#2b211c", "#0f0b09"],
    field: ["#7a1a2c", "#4d0d1a"],
    even: ["#efdcb2", "#d1b377"],
    odd: ["#2e0710", "#1c0409"],
    line: "#d9ab4e",
    number: "#eccb86",
    glow: "#8ef06a",
    two: "#ffd766",
    me: { color: "#f3ead3", face: `${shine("f", 9)},radial-gradient(circle,#fbf5e6 0 46%,#d4a84b 48% 53%,#f3ead3 55%)`, rim: "inset 0 0 0 1px #a08650", text: "#23170c" },
    op: { color: "#2f2b2c", face: `${shine("7", 6)},radial-gradient(circle,#2a2728 0 46%,#d4a84b 48% 53%,#1d1a1b 55%)`, rim: "inset 0 0 0 1px #000,0 0 0 1px #d4a84b88", text: "#ffffff" },
    die: "linear-gradient(140deg,#c9252f,#8f0f1c)",
    pip: "#fff6e0",
  },
  classic: {
    ground: "flat",
    frame: ["#5a3418", "#5a3418"],
    field: ["#ead9b5", "#ead9b5"],
    even: ["#b0823f", "#b0823f"],
    odd: ["#5a2e1a", "#5a2e1a"],
    line: "#00000000",
    number: "#ead9b5",
    glow: "#3d9c6e",
    two: "#ffd766",
    me: { color: "#f4ebdd", face: "radial-gradient(circle at 35% 30%,#fffdf5,#f4ebdd 55%,#ddd0b6)", rim: "0 0 0 1.5px #6b5a3a", text: "#2b1a0e" },
    op: { color: "#2b2b2b", face: "radial-gradient(circle at 35% 30%,#5a5a5a,#2b2b2b 55%,#141414)", rim: "0 0 0 1.5px #000", text: "#ffffff" },
    die: "linear-gradient(140deg,#fffdf5,#efe8d8)",
    pip: "#1d1d1d",
  },
};

/** Görünüşün CSS değişkenleri (Stage.module.css okur). */
export function skinVars(id: TavlaSkin): CSSProperties {
  const k = SKINS[id];
  return {
    "--tv-frame": k.frame[1],
    "--tv-number": k.number,
    "--tv-glow": k.glow,
    "--tv-two": k.two,
    "--tv-me": k.me.face,
    "--tv-me-color": k.me.color,
    "--tv-me-rim": k.me.rim,
    "--tv-me-text": k.me.text,
    "--tv-op": k.op.face,
    "--tv-op-color": k.op.color,
    "--tv-op-rim": k.op.rim,
    "--tv-op-text": k.op.text,
    "--tv-die": k.die,
    "--tv-pip": k.pip,
  } as CSSProperties;
}

/** Ayarlar'daki küçük örnek: çerçeve ve dilimler. */
export function skinSwatch(id: TavlaSkin): CSSProperties {
  const { even, odd, field, frame } = SKINS[id];
  return {
    background: `repeating-linear-gradient(90deg,${even[0]} 0 9px,${field[0]} 9px 14px,${odd[0]} 14px 23px,${field[0]} 23px 28px)`,
    boxShadow: `inset 0 0 0 3px ${frame[0]}`,
  };
}
