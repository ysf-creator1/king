/**
 * "Dayı" çıkartmaları: 120x120 SVG metinleri (sabit, dışarıdan veri almaz). Dayı'nın başının merkezi (0,0).
 * Hareketler reactionArt.css'te.
 */
const SK = "#f2bd8d", LN = "#4a2a12", ST = `stroke="${LN}" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round"`;
const g = (cls: string, body: string, at?: string) => `<g${at ? ` transform="${at}"` : ""}>${cls ? `<g class="${cls}">${body}</g>` : body}</g>`;
const line = (d: string, c: string = LN, w = 3) => `<path d="${d}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;

const CAP = `<path d="M-32-14C-38-36-16-46 4-44 26-43 38-30 32-14Z" fill="#35557d" ${ST}/>
  <path d="M3-44C-5-36-9-28-10-20M3-44C12-36 16-28 16-20" fill="none" stroke="#25405f" stroke-width="2"/>
  <circle cx="3" cy="-45" r="3" fill="#35557d" ${ST}/>
  <path d="M-34-13C-20-25 20-25 34-13 38-7 30-6 26-9 10-15-10-15-26-9-30-6-38-7-34-13Z" fill="#25405f" ${ST}/>`;
const BAND = `<g class="tails"><path d="M-30-14l-20-6 5 8-8 5 23 1z" fill="#c0303a" ${ST}/></g>
  <path d="M-31-10C-28-20-20-25-14-27 0-31 20-28 31-12L32-6C18-15-18-15-32-4Z" fill="#d93a45" ${ST}/>`;
const HAIR = line("M-3-32q-5-7 2-12", "#6b5a4c", 2.4) + line("M2-33q3-7 10-7", "#6b5a4c", 2.4) + `<path d="M-31-4q-5-9 2-15M31-4q5-9-2-15" stroke="#6b5a4c" stroke-width="6" fill="none" stroke-linecap="round"/>`;
const MUS = `<path class="mus" d="M0 17C-7 10-19 13-28 24-19 29-7 28 0 22 7 28 19 29 28 24 19 13 7 10 0 17Z" fill="#3a2216"/>`;
const EYES: Record<string, (x?: number, y?: number) => string> = {
  open: (x = 0, y = 0) => `<ellipse cx="-12" cy="1" rx="7" ry="8" fill="#fff" stroke="${LN}" stroke-width="1.6"/><ellipse cx="12" cy="1" rx="7" ry="8" fill="#fff" stroke="${LN}" stroke-width="1.6"/><circle cx="${-12 + x}" cy="${1 + y}" r="3.6" fill="#1c1c1c"/><circle cx="${12 + x}" cy="${1 + y}" r="3.6" fill="#1c1c1c"/>`,
  happy: () => line("M-19 3q7-9 14 0M5 3q7-9 14 0"),
  rest: () => line("M-19 0q7 6 14 0M5 0q7 6 14 0"),
  tight: () => line("M-19-4l11 5-11 5M19-4l-11 5 11 5"),
  x: () => line("M-17-4l10 10M-7-4l-10 10M7-4l10 10M17-4l-10 10"),
  swirl: () => [-12, 12].map((x) => `<g transform="translate(${x} 1)"><circle r="8" fill="#fff" stroke="${LN}" stroke-width="1.6"/><g class="spin">${line("M0 0c2-2 4 1 2 3s-6 0-5-4 7-4 8 1", LN, 1.8)}</g></g>`).join(""),
};
const BROW: Record<string, string> = {
  flat: line("M-19-9h13M6-9h13", "#3a2216", 4.5), angry: line("M-20-11l14 6M20-11l-14 6", "#3a2216", 5),
  sad: line("M-20-6l13-5M20-6l-13-5", "#3a2216", 4.5), up: line("M-19-11q7-5 13 0M6-11q7-5 13 0", "#3a2216", 4.5), none: "",
};
const MOUTH: Record<string, string> = {
  none: "", smile: line("M-9 27q9 7 18 0"), sad: line("M-7 31q7-6 14 0"), o: `<circle cx="0" cy="29" r="4" fill="#5a1a1a" ${ST}/>`,
  joy: `<path d="M-12 25q12 15 24 0z" fill="#6d1c22"/><path d="M-6 30q6 5 12 0-6-4-12 0z" fill="#e8737a"/>`,
  wail: `<path d="M-12 32q12-16 24 0-12 5-24 0z" fill="#6d1c22"/>`,
  grit: `<rect x="-10" y="24" width="20" height="8" rx="3" fill="#fff" ${ST}/>${line("M-4 24v8M3 24v8M-10 28h20", LN, 1.2)}`,
  tongue: line("M-8 27h16") + `<path d="M1 27h8v6a4 4 0 0 1-8 0z" fill="#e8737a" ${ST}/>`,
};
/** Baş: alt (yüz) + göz + bıyık + şapka. `over`: ten üstüne boyama (kızarma, kavrulma). */
interface Face { eyes?: string; ex?: number; ey?: number; brow?: string; mouth?: string; top?: "cap" | "band" | "none"; over?: string; skin?: string; eyeHtml?: string }
function dayi({ eyes = "open", ex = 0, ey = 0, brow = "flat", mouth = "smile", top = "cap", over = "", skin = SK, eyeHtml }: Face) {
  const hat = { cap: `<g class="cap">${CAP}</g>`, band: BAND, none: "" }[top];
  return `<circle cx="-31" cy="4" r="7" fill="${skin}" ${ST}/><circle cx="31" cy="4" r="7" fill="${skin}" ${ST}/>
    <ellipse rx="31" ry="34" fill="${skin}" ${ST}/><ellipse cx="-20" cy="12" rx="6" ry="4" fill="#e88a6a" opacity=".55"/><ellipse cx="20" cy="12" rx="6" ry="4" fill="#e88a6a" opacity=".55"/>
    ${over}${top === "cap" ? "" : HAIR}<g class="eyes">${eyeHtml ?? EYES[eyes]!(ex, ey)}</g><g class="brow">${BROW[brow]}</g>${MOUTH[mouth]}
    ${MUS}<ellipse cx="0" cy="11" rx="8" ry="6.5" fill="#e39a6b" stroke="${LN}" stroke-width="1.8"/>${hat}`;
}
const HAND = `<g>${([[-9, -17], [-4, -20], [1, -20], [6, -17]] as const).map(([x, y]) => `<rect x="${x}" y="${y}" width="5.4" height="16" rx="2.7" fill="${SK}" ${ST}/>`).join("")}
  <rect x="9" y="-10" width="5.6" height="13" rx="2.8" transform="rotate(38 11 0)" fill="${SK}" ${ST}/><rect x="-10" y="-9" width="21" height="18" rx="8" fill="${SK}" ${ST}/><rect x="-8" y="-9" width="17" height="8" fill="${SK}"/></g>`;
const FIST = `<rect x="-11" y="-9" width="22" height="19" rx="8" fill="${SK}" ${ST}/>${line("M-5-8v8M0-9v9M5-8v8", LN, 1.8)}<rect x="-9" y="1" width="15" height="6.5" rx="3.2" fill="${SK}" ${ST}/>`;
const star = (x: number, y: number, r = 6, c = "#ffe27a") => `<path transform="translate(${x} ${y})" d="M0-${r}Q${r * 0.15}-${r * 0.15} ${r} 0 ${r * 0.15} ${r * 0.15} 0 ${r}-${r * 0.15} ${r * 0.15}-${r} 0-${r * 0.15}-${r * 0.15} 0-${r}Z" fill="${c}"/>`;
const twinkle = (list: readonly (readonly [number, number, number])[], c?: string) => list.map(([x, y, r], i) => `<g class="tw" style="--n:${i};transform-origin:${x}px ${y}px">${star(x, y, r, c)}</g>`).join("");
const sfx = (cls: string, x: number, y: number, t: string, rot = -10, size = 17) => g(cls, `<text text-anchor="middle" font-size="${size}" class="sfx">${t}</text>`, `translate(${x} ${y}) rotate(${rot})`);
const drop = (r = 4, c = "#7cc7f5") => `<path d="M0-${r * 1.7}Q${r * 1.4} ${r * 0.3} 0 ${r}Q-${r * 1.4} ${r * 0.3} 0-${r * 1.7}Z" fill="${c}" stroke="#2f7fb5" stroke-width="1"/>`;
const LEAF = `<path d="M0 0C-14-4-14-20-5-20-1-20 0-16 0-14 0-16 1-20 5-20 14-20 14-4 0 0Z" fill="#4db36a" stroke="#1f6b39" stroke-width="2"/>`;
const CLOVER = [45, 135, 225, 315].map((a) => `<g transform="rotate(${a})">${LEAF}</g>`).join("");
const note = `<path d="M0 0v-15l11-3v14" fill="none" stroke="#ffe27a" stroke-width="2.6"/><ellipse cx="-3" cy="0" rx="4" ry="3" fill="#ffe27a"/><ellipse cx="8" cy="-3.5" rx="4" ry="3" fill="#ffe27a"/>`;
const bits = (n: number, fn: (i: number) => string) => Array.from({ length: n }, (_, i) => fn(i)).join("");
const CONF = ["#e8b43c", "#e0525c", "#8fe0b0", "#6aa5f0", "#fff3d6", "#f08ad0"];
const FLAME = `<path d="M0 0C-16-2-18-16-10-26-8-20-5-18-4-20-6-30 0-38 4-44 4-34 16-28 15-14 14-4 8 0 0 0Z" fill="#f0642c"/><path d="M0 0C-9-1-9-10-4-16-3-12 0-12 1-22 6-14 9-12 8-6 7-1 4 0 0 0Z" fill="#ffd34d"/>`;
const die = `<rect x="-17" y="-17" width="34" height="34" rx="7" fill="#fbf8ef" ${ST}/>${[-8, 0, 8].map((y) => `<circle cx="-7" cy="${y}" r="3" fill="#c0303a"/><circle cx="7" cy="${y}" r="3" fill="#c0303a"/>`).join("")}`;
const svg = (cls: string, body: string) => `<svg viewBox="0 0 120 120" class="rx-art ${cls}" aria-hidden="true">${body}</svg>`;

const ART: Record<string, () => string> = {
  duvar: () => svg("duvar", g("wall", `<rect x="86" y="6" width="32" height="108" rx="3" fill="#b5533a" ${ST}/>${line("M86 24h32M86 42h32M86 60h32M86 78h32M86 96h32M102 6v18M96 24v18M108 24v18M102 42v18M96 60v18M108 60v18M102 78v18M96 96v18M108 96v18", "#7f3423", 2)}
    <g class="c1">${line("M86 50l9 3-3 7 8 4", "#2a120a", 2.6)}</g><g class="c2">${line("M95 53l8-8 5 3M92 60l-4 9 8 7", "#2a120a", 2.4)}</g><g class="c3">${line("M100 64l9 6-2 9 8 6M103 45l-2-12 9-8M96 76l-3 13 8 9", "#2a120a", 2.4)}</g>`)
    + g("brick", `<rect x="-9" y="-6" width="18" height="12" rx="2" fill="#c9674c" ${ST}/>`, "translate(92 20)")
    + g("h", dayi({ brow: "none", mouth: "grit", eyeHtml: `<g class="e1">${EYES.tight!()}${BROW.angry}</g><g class="e2">${EYES.swirl!()}</g>` }), "translate(43 70)")
    + g("orbit", star(-22, 0, 7) + star(4, -6, 6) + star(22, 2, 7), "translate(40 18)")
    + sfx("k1", 74, 28, "GÜM!", -14, 20) + sfx("k2", 60, 16, "GÜM!", 8, 23) + sfx("k3", 62, 22, "GÜMM!", -8, 29)),
  sigorta: () => svg("sigorta", g("", `<g class="p1"><circle cx="26" cy="72" r="6" fill="#fff"/><circle cx="20" cy="66" r="5" fill="#fff"/></g><g class="p2"><circle cx="94" cy="72" r="6" fill="#fff"/><circle cx="100" cy="66" r="5" fill="#fff"/></g>`)
    + g("fl", FLAME, "translate(60 52) scale(1.15)")
    + g("h", dayi({ brow: "angry", eyes: "open", mouth: "grit", over: `<ellipse class="red" rx="31" ry="34" fill="#e0301e"/>` }), "translate(60 80)")
    + g("bolt", `<path d="M16 20l10-2-4 10 10-2-16 20 4-14-8 2z" fill="#ffe27a" ${ST}/><path d="M104 20l-10-2 4 10-10-2 16 20-4-14 8 2z" fill="#ffe27a" ${ST}/>`)),
  tukur: () => svg("tukur", g("", `<ellipse cx="98" cy="112" rx="18" ry="4" fill="#000" opacity=".25"/>`) + g("clv", `<path d="M0 0q3-14 0-28" stroke="#1f6b39" stroke-width="4" fill="none" stroke-linecap="round"/><g transform="translate(0 -30) scale(.95)">${CLOVER}<g class="dead" style="filter:sepia(1) saturate(.9) brightness(.75)">${CLOVER}</g>${line("M-6-2l4 3M6-2l-4 3M-4 7q4-4 8 0", "#123d20", 2)}</g>`, "translate(98 110)")
    + g("h", dayi({ brow: "angry", ex: 3, ey: 2, mouth: "o" }), "translate(40 62)")
    + bits(3, (i) => g(`sp s${i + 1}`, drop(4) + `<g transform="translate(-7 4)">${drop(2.6)}</g><g transform="translate(-3 -7)">${drop(2.4)}</g>`, "translate(54 90)"))
    + sfx("t1", 86, 60, "tü!", -8, 20) + sfx("t2", 98, 40, "tü!", 8, 23) + sfx("t3", 92, 20, "TÜÜ!", -6, 27)),
  agla: () => svg("agla", g("h", dayi({ brow: "sad", eyes: "tight", mouth: "wail" }), "translate(60 48)")
    + `<g class="tear">${line("M46 46C30 36 18 56 14 98M74 46C90 36 102 56 106 98", "#7cc7f5", 7)}${line("M46 48C34 44 26 60 24 98M74 48C86 44 94 60 96 98", "#cfeaff", 4)}</g>`
    + g("pool", `<g class="duck"><path d="M-13 0C-13 10 13 10 14-2 8 0 6-2 5-6L-8-3Z" fill="#ffd34d" ${ST}/><circle cx="6" cy="-10" r="7" fill="#ffd34d" ${ST}/><path d="M12-11l8 2-8 3z" fill="#f0842c" ${ST}/><circle cx="8" cy="-12" r="1.6" fill="#1c1c1c"/></g>
      <path class="wave" d="M2 2q7-6 14 0t14 0 14 0 14 0 14 0 14 0 14 0 14 0V22Q114 36 60 36 2 36 2 22Z" fill="#4aa6e0" fill-opacity=".85"/>`, "translate(0 88)")),
  bittim: () => svg("bittim", `<ellipse cx="60" cy="114" rx="40" ry="5" fill="#000" opacity=".25"/>` + g("h", dayi({ skin: "#cfc3b4", brow: "sad", eyes: "x", mouth: "tongue" }), "translate(60 86) rotate(-14) scale(.86)")
    + g("ghost", `<g class="wingL"><path d="M-18 0C-36-16-42 0-34 6-36 12-24 14-18 8Z" fill="#fff" stroke="#9fb7d6" stroke-width="2"/></g><g class="wingR"><path d="M18 0C36-16 42 0 34 6 36 12 24 14 18 8Z" fill="#fff" stroke="#9fb7d6" stroke-width="2"/></g>
      <path d="M-20 24V-4a20 22 0 0 1 40 0V24q-5 7-10 0t-10 0-10 0-10 0z" fill="#f5faff" stroke="#9fb7d6" stroke-width="2.4"/>${line("M-11-6q4 4 8 0M3-6q4 4 8 0", "#3b4a60", 2.4)}<path d="M0 3C-5-1-11 1-15 7-9 10-4 9 0 6 4 9 9 10 15 7 11 1 5-1 0 3Z" fill="#6b7f9c"/>
      <ellipse cx="0" cy="-34" rx="13" ry="4" fill="none" stroke="#ffd34d" stroke-width="3.4"/>`, "translate(60 62)")),
  bulut: () => svg("bulut", `<g class="rain">${bits(9, (i) => `<path class="rd" style="--n:${i}" d="M${24 + i * 9} 34l-3 11" stroke="#8fd0f7" stroke-width="3" stroke-linecap="round"/>`)}</g>`
    + g("h", dayi({ brow: "sad", ey: 3, mouth: "sad", over: "" }) + `<g class="burn"><ellipse rx="31" ry="34" fill="#241d1a"/><circle cx="-31" cy="4" r="7" fill="#241d1a"/><circle cx="31" cy="4" r="7" fill="#241d1a"/>${EYES.open!(0, 0)}<path d="M0 17C-7 10-19 13-28 24-19 29-7 28 0 22 7 28 19 29 28 24 19 13 7 10 0 17Z" fill="#5a4a42"/>${line("M-24-28l-8-14M-12-33l-3-16M2-34l2-17M15-31l8-15M25-24l12-11", "#241d1a", 4)}</g>`, "translate(60 80)")
    + `<path class="zap" d="M66 28L50 46h10L48 66l24-24H61l12-14z" fill="#ffe97a" ${ST}/>`
    + g("cl", `<path d="M22 36C6 36 6 18 21 18 23 4 44 2 50 11 60 0 82 4 83 17 100 13 106 36 89 36Z" fill="#6d7a8c" ${ST}/>${line("M42 22l9 3M70 22l-9 3M50 31q6-4 12 0", "#2c3441", 2.6)}`)),
  tokat: () => svg("tokat", g("h", dayi({ brow: "none", mouth: "sad", eyeHtml: `<g class="e1">${EYES.open!(0, 0)}${BROW.up}</g><g class="e2">${EYES.tight!()}${BROW.sad}</g>` }), "translate(56 70)")
    + g("smack", line("M14 34l-9-7M26 20l-5-11M46 12V1M100 34l9-7M88 20l5-11", "#ffe27a", 4)) + g("hd", g("", HAND, "scale(1.7)"), "translate(58 72)") + sfx("k1", 92, 24, "ŞAP!", 12, 23)),
  yokartik: () => svg("yokartik", g("h", dayi({ brow: "up", ex: 1, mouth: "o" }), "translate(42 66)")
    + bits(16, (i) => `<circle class="spr" style="--x:${30 + (i * 13) % 42}px;--y:${-46 + (i * 17) % 66}px;--n:${i % 5}" cx="48" cy="95" r="${2 + (i % 3) * 1.2}" fill="${i % 3 ? "#b5401f" : "#e07a3c"}"/>`)
    + g("gl", `<path d="M-10-16H10L7 2Q12 8 8 17H-8Q-12 8-7 2Z" fill="#f4efe2" fill-opacity=".45" stroke="#fff" stroke-width="2"/><path class="tea" d="M-8-8H8L6 3Q10 8 7 15H-7Q-10 8-6 3Z" fill="#b5401f"/><g transform="translate(13 8) scale(.8)">${FIST}</g>`, "translate(92 92)") + sfx("k1", 92, 26, "PÜFF!", 8, 24)),

  helal: () => svg("helal", g("h", dayi({ brow: "up", eyes: "happy", mouth: "joy", top: "none" }), "translate(52 76)")
    + g("glint", star(0, 0, 13, "#fff"), "translate(38 48)") + g("hat", CAP + g("", FIST, "translate(33 -10) scale(.85)"), "translate(52 76)") + twinkle([[12, 30, 8], [106, 84, 8], [16, 100, 6], [70, 14, 6]])),
  tebrik: () => svg("tebrik", bits(30, (i) => { const L = i % 2 === 0, x = 12 + ((i * 29) % 78), y = 58 + ((i * 37) % 60); return `<rect class="cf" style="--x:${L ? x : -x}px;--y:${-y}px;--r:${(i * 97) % 720}deg;--n:${i % 6}" x="${L ? 18 : 98}" y="96" width="${5 + (i % 3)}" height="${i % 4 ? 8 : 5}" rx="1.5" fill="${CONF[i % 6]}"/>`; })
    + g("h", dayi({ brow: "up", eyes: "happy", mouth: "joy" }), "translate(60 62)")
    + `<g class="popL"><path d="M2 116l10-24 15 14z" fill="#e0525c" ${ST}/>${line("M8 103l11 10", "#ffe27a", 3)}</g><g class="popR"><path d="M118 116l-10-24-15 14z" fill="#6aa5f0" ${ST}/>${line("M112 103l-11 10", "#ffe27a", 3)}</g>`
    + ""
    + g("cL", g("", HAND, "rotate(24) scale(.95)"), "translate(47 106)") + g("cR", g("", HAND, "rotate(-24) scale(-.95 .95)"), "translate(73 106)")),
  vaybe: () => svg("vaybe", `<g class="ln">${line("M8 24L0 16M4 50H-6M112 24l8-8M116 50h10M20 104l-8 8M100 104l8 8", "#ffe27a", 4)}</g>`
    + g("", `<g class="cav"><path d="M-17 20H17V48Q17 60 0 60-17 60-17 48Z" fill="#6d1c22" ${ST}/><path d="M-9 50q9-12 18 0-2 8-9 8t-9-8z" fill="#e8737a"/></g>` + `<g class="skull">${dayi({ brow: "none", mouth: "none", eyeHtml: "" })}<g class="pe pl"><ellipse cx="-12" cy="-1" rx="8" ry="10" fill="#fff" ${ST}/><circle cx="-12" cy="-1" r="3.4" fill="#1c1c1c"/></g><g class="pe pr"><ellipse cx="12" cy="-1" rx="8" ry="10" fill="#fff" ${ST}/><circle cx="12" cy="-1" r="3.4" fill="#1c1c1c"/></g></g>`, "translate(60 56)")),
  yuru: () => svg("yuru", `<g class="streak">${line("M100 6L78 26M118 40L92 64M70 2L58 13M112 84L96 98M40 26L28 37", "#fff", 3)}</g>`
    + g("fly", `<g transform="translate(58 66) rotate(-38)"><g class="sm">${bits(5, (i) => `<circle class="puff" style="--n:${i}" cx="-48" cy="${(i % 3) * 5 - 5}" r="7" fill="#fff"/>`)}</g><g class="jet" transform-origin="-32 0"><path d="M-30-9C-50-11-54-3-66 0-54 3-50 11-30 9Z" fill="#f0642c"/><path d="M-30-5C-42-6-44-2-52 0-44 2-42 6-30 5Z" fill="#ffd34d"/></g>
      <path d="M-22-12l-14-13v18zM-22 12l-14 13V7z" fill="#c0303a" ${ST}/><path d="M-32-13H18Q44-10 52 0 44 10 18 13H-32Q-27 0-32-13Z" fill="#fbf8ef" ${ST}/><path d="M26-12.500Q44-9 52 0 44 9 26 12.500 33 0 26-12.500Z" fill="#e0525c" ${ST}/><circle cx="14" cy="2" r="5.500" fill="#6aa5f0" ${ST}/></g>
      <g transform="translate(46 44) rotate(-8) scale(.72)">${dayi({ brow: "up", eyes: "happy", mouth: "joy" })}</g><g transform="translate(72 34) scale(.72)"><g class="fst">${FIST}</g></g>`)),
  sansli: () => svg("sansli", `<g class="burst">${bits(12, (i) => `<path transform="rotate(${i * 30} 60 42)" d="M60 42L55-6h10z" fill="#ffe27a" opacity=".5"/>`)}</g>` + g("cg", `<path d="M0 0q8 14 2 30" stroke="#1f6b39" stroke-width="5" fill="none" stroke-linecap="round"/><g transform="scale(1.45)">${CLOVER}</g>${line("M-9-3q4-5 8 0M3-3q4-5 8 0", "#123d20", 2.6)}${line("M-7 6q8 8 16 0", "#123d20", 2.6)}`, "translate(60 42)")
    + g("d1", die, "translate(33 98)") + g("d2", die, "translate(87 98)") + twinkle([[14, 46, 8], [106, 40, 9], [92, 10, 6], [28, 12, 7]])),
  nazar: () => svg("nazar", `<circle class="ring" cx="60" cy="68" r="38" fill="none" stroke="#7cc7f5" stroke-width="4"/><circle class="ring r2" cx="60" cy="68" r="38" fill="none" stroke="#7cc7f5" stroke-width="4"/>` + `<g class="sw">${line("M60 0V30", "#e8b43c", 4)}<circle cx="60" cy="28" r="5" fill="#e8b43c" ${ST}/><circle cx="60" cy="68" r="37" fill="#1746a8" stroke="#0c2a6b" stroke-width="3"/><circle cx="60" cy="68" r="25" fill="#fff"/><g class="gz"><circle cx="60" cy="68" r="16" fill="#5bb8f0"/><circle cx="60" cy="68" r="8" fill="#101010"/><circle cx="64" cy="64" r="2.600" fill="#fff"/></g><g class="lid"><circle cx="60" cy="68" r="25.500" fill="#1746a8"/>${line("M38 72q22 12 44 0", "#0c2a6b", 3)}</g><path d="M34 52Q42 38 56 36" fill="none" stroke="#fff" stroke-width="5" stroke-linecap="round" opacity=".55"/></g>` + twinkle([[14, 34, 8], [106, 40, 8], [104, 104, 7], [16, 102, 7]], "#cfeaff")),
  kral: () => svg("kral", `<g class="burst">${bits(12, (i) => `<path transform="rotate(${i * 30} 60 66)" d="M60 66L53 0h14z" fill="#ffe27a" opacity=".45"/>`)}</g>` + g("h", `<path d="M-30 26C-46 34-46 46-44 50H44C46 46 46 34 30 26Z" fill="#a0283c" ${ST}/><path d="M-32 25Q0 50 32 25L36 35Q0 60-36 35Z" fill="#fff" ${ST}/>${line("M-20 40v4M0 46v4M20 40v4", "#1c1c1c", 3)}` + dayi({ brow: "up", eyes: "happy", mouth: "smile", top: "none" }), "translate(60 76)")
    + g("crown", `<path d="M-27 0L-33-28-15-14 0-34 15-14 33-28 27 0Q0-7-27 0Z" fill="#f5c542" ${ST}/><circle cx="-33" cy="-29" r="4" fill="#e0525c" ${ST}/><circle cx="0" cy="-35" r="4.500" fill="#6aa5f0" ${ST}/><circle cx="33" cy="-29" r="4" fill="#e0525c" ${ST}/><circle cx="0" cy="-10" r="4" fill="#e0525c" ${ST}/>`, "translate(60 52)") + twinkle([[16, 26, 8], [104, 30, 9], [100, 74, 6], [18, 72, 6]])),

  keyif: () => svg("keyif", g("n1", note, "translate(14 44)") + g("n2", note, "translate(26 24) scale(.8)") + g("h", dayi({ brow: "up", eyes: "happy", mouth: "joy" }) , "translate(52 74)")
    + g("mend", `<path class="cloth" d="M0-4C16-16 24-2 36-14 34 0 42 8 30 16 20 12 12 20 4 12Z" fill="#fff" stroke="#b9c3d0" stroke-width="2"/>${line("M10-2l18-4M12 6l16-2", "#e0525c", 1.800)}` + g("", FIST, "scale(.9)"), "translate(88 44)") + g("snap", g("", FIST, "scale(.9)"), "translate(12 96)")),
  bitmedi: () => svg("bitmedi", `<g class="aura">${([[-30, 26, 0.9, -16], [30, 26, 0.9, 16], [-16, 4, 1.2, -6], [16, 4, 1.2, 6], [0, -4, 1.45, 0]] as const).map(([x, y, k, r], i) => `<g transform="translate(${60 + x} ${68 + y}) rotate(${r}) scale(${k})"><g class="fk" style="--n:${i}">${FLAME}</g></g>`).join("")}</g>`
    + g("h", dayi({ brow: "angry", mouth: "grit", top: "band", eyeHtml: EYES.open!(0, 1) + `<g transform="translate(-12 6) scale(.42)"><g class="fk">${FLAME}</g></g><g transform="translate(12 6) scale(.42)"><g class="fk" style="--n:2">${FLAME}</g></g>` }), "translate(56 78)") + g("fst", g("", FIST, "scale(1.25)"), "translate(98 84)")),
  ucuz: () => svg("ucuz", g("h", dayi({ brow: "sad", eyes: "rest", mouth: "o" }) , "translate(58 74)") + g("puffm", `<circle cx="0" cy="0" r="6" fill="#fff"/><circle cx="8" cy="-4" r="7" fill="#fff"/><circle cx="16" cy="1" r="5" fill="#fff"/>`, "translate(70 104)")
    + `<g class="sweat">${g("", drop(5), "translate(38 60)")}${g("", drop(4), "translate(78 60)")}${g("", drop(4), "translate(60 58)")}</g>` + bits(6, (i) => `<g class="fd" style="--x:${-14 - i * 7}px;--y:${-22 + i * 11}px;--n:${i % 3}"><g transform="translate(20 58)">${drop(3 + (i % 3))}</g></g>`) + g("wipe", g("", HAND, "rotate(-80) scale(1.250)"), "translate(58 60)")),
};

const cache = new Map<string, string>();

/** Yeni çıkartmanın çizimi; kimlik burada yoksa null (eski çizimler Stickers.tsx'te). */
export function reactionArt(id: string): string | null {
  const draw = ART[id.slice(2)];
  if (!draw) return null;
  let html = cache.get(id);
  if (html === undefined) cache.set(id, (html = draw()));
  return html;
}

const PENCIL = `<g transform="rotate(38)"><rect x="-3" y="-26" width="6" height="26" fill="#f5c542" ${ST}/><path d="M-3 0h6L0 8z" fill="#f4dcb4" ${ST}/><rect x="-3" y="-31" width="6" height="6" rx="1.5" fill="#e0525c" ${ST}/></g>`;
const NOTEBOOK = (inside: string) => `<rect x="-31" y="-17" width="62" height="38" rx="4" fill="#a0283c" ${ST}/><path d="M-27-14Q-12-19 0-13 12-19 27-14V16Q12 11 0 17-12 11-27 16Z" fill="#fbf3dc" ${ST}/>${line("M0-13V17", "#c9b98f", 2)}${inside}`;
const WRITING = line("M-22-6q4-3 8 0t8 0M-22 1q4-3 8 0t6 0", "#5a6b86", 2) + `<g class="dy-ink">${line("M6-6q4-3 8 0t7 0M6 1q4-3 8 0", "#5a6b86", 2)}</g>`;
const WRENCH = `<g transform="rotate(28)"><path d="M-4 26V-8a11 11 0 0 1-5-16l6 6h6l6-6a11 11 0 0 1-5 16V26a4 4 0 0 1-8 0z" fill="#b9c3d0" ${ST}/></g>`;

const SLEEVE = "#f3ead6", VEST = "#6b3a24";
/** Elini göğsüne koyan Dayı: gövde bele kadar. */
const TORSO = `<path d="M20 140V110C20 97 30 90 44 86H76C90 90 100 97 100 110V140Z" fill="${SLEEVE}" ${ST}/><path d="M38 88L56 140H20V110C20 100 28 92 38 88ZM82 88L64 140H100V110C100 100 92 92 82 88Z" fill="${VEST}" ${ST}/>${line("M60 128v3", "#b9a98a", 3)}`;
const sleeve = (d: string) => `<path d="${d}" fill="none" stroke="${LN}" stroke-width="20" stroke-linecap="round" stroke-linejoin="round"/><path d="${d}" fill="none" stroke="${SLEEVE}" stroke-width="15.500" stroke-linecap="round" stroke-linejoin="round"/>`;
/** Yanında sarkan sol kol: parmaklar aşağıda. */
const LEFT_ARM = g("", HAND, "translate(108 134) rotate(176) scale(.85 .7)") + sleeve("M94 101Q107 109 108 123");
/** Tespih: tek halka. Sağ yanı elin arkasından, sol yanı üstünden geçer; ikisi püskülde birleşir. */
const LOOP = Array.from({ length: 16 }, (_, i) => { const a = ((i + 0.5) * Math.PI) / 8; return [64 - 7.5 * Math.sin(a), 114.5 + 16.5 * Math.cos(a)] as const; });
const beads = (list: readonly (readonly [number, number])[]) => line(`M${list.map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join("L")}`, "#5a1420", 1.6)
  + list.map(([x, y]) => `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="2.900" fill="#b5283a" stroke="#5a1420" stroke-width="1.2"/>`).join("");
const TASSEL = `<rect x="62" y="131" width="4" height="6" rx="1.8" fill="#f5c542" ${ST}/>${line("M62 138l-1 4M64 138v5M66 138l1 4", "#b5283a", 1.8)}`;

/** "Dayı'ya söyle"nin pozları: dinler ve yazar, elini göğsüne koyup eyvallah der, tamir eder, şaşırır, yalnız baş. */
export type DayiPose = "write" | "thanks" | "fixed" | "worried" | "head";
const POSES: Record<DayiPose, () => string> = {
  write: () => g("dy-nod", dayi({ brow: "up", ey: 3, ex: 1 }), "translate(60 47)") + g("", NOTEBOOK(WRITING), "translate(56 96)") + g("dy-pen", PENCIL + g("", FIST, "translate(12 -14) scale(.72)"), "translate(72 92)"),
  thanks: () =>
    g("", TORSO + LEFT_ARM + g("dy-bow", dayi({ brow: "up", eyes: "happy", mouth: "joy" }), "translate(60 53.500) scale(.95)")
    + sleeve("M26 101Q13 112 14 123Q28 121 46 112")
    + g("dy-pat", beads(LOOP.slice(8)) + g("", HAND, "translate(57 109) rotate(74) scale(-1.05 1.05)") + beads(LOOP.slice(0, 8)) + TASSEL), "translate(9.300 0) scale(.845)")
    + twinkle([[12, 30, 8], [110, 26, 9], [8, 74, 6]]),
  fixed: () => g("dy-nod", dayi({ brow: "up", eyes: "happy", mouth: "joy" }), "translate(50 62)") + g("dy-pen", WRENCH + g("", FIST, "translate(-8 18) scale(.95)"), "translate(97 74)") + twinkle([[14, 24, 8], [104, 26, 9], [76, 14, 6]]),
  worried: () => g("dy-nod", dayi({ brow: "sad", mouth: "o" }), "translate(60 47)") + g("", NOTEBOOK(WRITING), "translate(56 96)") + g("dy-pen", PENCIL + g("", FIST, "translate(12 -14) scale(.72)"), "translate(72 92)"),
  head: () => g("", dayi({ brow: "up", eyes: "open", ex: -2 }), "translate(60 66) scale(1.35)"),
};
export function dayiArt(pose: DayiPose): string {
  return svg("dy", POSES[pose]());
}
