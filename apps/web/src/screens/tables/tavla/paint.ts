/** Tavla tahtasını çizer: ahşap damarı, sedef kakma, çini deseni, kadife dokusu. Yalnız boy ya da görünüş değişince çalışır. */
import { barWidth, barX, columnX, type Geometry } from "./layout";
import type { Skin } from "./skins";

export function paintBoard(canvas: HTMLCanvasElement, g: Geometry, skin: Skin): void {
  // Test ortamında (jsdom) tuval yok.
  const c = typeof CanvasRenderingContext2D === "undefined" ? null : canvas.getContext("2d");
  if (!c || g.w === 0 || g.field === 0) return;
  // 2 kat yeter: 3 kat çizim yavaş telefonda gözle görülür bekletir (numaralar ve pullar tuvalde değil).
  const ratio = Math.min(2, globalThis.devicePixelRatio || 1);
  canvas.width = Math.round(g.w * ratio);
  canvas.height = Math.round(g.h * ratio);
  c.scale(ratio, ratio);

  // Sabit tohum: damar her çizimde aynı yerde.
  let seed = 7;
  const rand = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
  const { w, h, frame: f, unit: u, top, field, point: len, rail } = g;
  const bottom = top + field;
  const { ground } = skin;
  const flat = ground === "flat";
  const halves = [f, f + u * 6.8];
  const half = u * 6;

  const fill = (x: number, y: number, fw: number, fh: number, [a, b]: readonly [string, string]) => {
    const shade = c.createLinearGradient(x, y, x, y + fh);
    shade.addColorStop(0, a);
    shade.addColorStop(1, b);
    c.fillStyle = shade;
    c.fillRect(x, y, fw, fh);
  };
  const clipped = (path: () => void, draw: () => void) => {
    c.save();
    c.beginPath();
    path();
    c.clip();
    draw();
    c.restore();
  };
  const grain = (x: number, y: number, gw: number, gh: number, count: number, light: string, across = false) =>
    clipped(
      () => c.rect(x, y, gw, gh),
      () => {
        for (let i = 0; i < count; i++) {
          c.strokeStyle = rand() < 0.6 ? "#1a0a02" : light;
          c.globalAlpha = 0.05 + rand() * 0.16;
          c.lineWidth = 0.4 + rand() * 1.5;
          const bend = rand() * 7 - 3.5;
          c.beginPath();
          if (across) {
            const at = y + rand() * gh;
            c.moveTo(x, at);
            c.bezierCurveTo(x + gw * 0.3, at + bend, x + gw * 0.6, at - bend, x + gw, at + bend * 0.6);
          } else {
            const at = x + rand() * gw;
            c.moveTo(at, y);
            c.bezierCurveTo(at + bend, y + gh * 0.3, at - bend, y + gh * 0.6, at + bend * 0.6, y + gh);
          }
          c.stroke();
        }
      },
    );
  const brass = (x0: number, y0: number, x1: number, y1: number) => {
    const m = c.createLinearGradient(x0, y0, x1, y1);
    m.addColorStop(0, "#f6d98a");
    m.addColorStop(0.5, "#a87423");
    m.addColorStop(1, "#f0cd74");
    return m;
  };
  const dot = (x: number, y: number, r: number) => {
    c.beginPath();
    c.arc(x, y, r, 0, Math.PI * 2);
    c.fill();
  };
  const pearl = (x: number, y: number, s: number) => {
    const m = c.createLinearGradient(x - s, y - s, x + s, y + s);
    m.addColorStop(0, "#fffaf0");
    m.addColorStop(0.4, "#bfe5e0");
    m.addColorStop(0.7, "#f4d3e2");
    m.addColorStop(1, "#fff8e6");
    c.fillStyle = m;
    c.beginPath();
    c.moveTo(x, y - s);
    c.lineTo(x + s * 0.7, y);
    c.lineTo(x, y + s);
    c.lineTo(x - s * 0.7, y);
    c.fill();
  };

  // Çerçeve
  fill(0, 0, w, h, skin.frame);
  if (ground === "wood" || ground === "velvet") grain(0, 0, w, h, 170, "#d9995a", true);

  // Zemin: iki yarım
  for (const x of halves) {
    fill(x, top, half, field, skin.field);
    if (ground === "wood") grain(x, top, half, field, 130, "#ffd9a0");
    if (ground === "velvet") {
      for (let i = 0; i < 5000; i++) {
        c.fillStyle = rand() < 0.5 ? "#fff" : "#000";
        c.globalAlpha = 0.045;
        c.fillRect(x + rand() * half, top + rand() * field, 1, 1.6);
      }
      c.globalAlpha = 1;
    }
    if (ground === "tile")
      clipped(
        () => c.rect(x, top, half, field),
        () => {
          c.strokeStyle = "#9cc4ff";
          c.globalAlpha = 0.16;
          for (let y = top; y < bottom + u; y += u)
            for (let at = x; at < x + half + u; at += u) {
              c.beginPath();
              for (let i = 0; i <= 16; i++) {
                const a = (i * Math.PI) / 8;
                const r = u * (i % 2 ? 0.27 : 0.48);
                c.lineTo(at + Math.cos(a) * r, y + Math.sin(a) * r);
              }
              c.stroke();
            }
        },
      );
  }

  // Dilimler
  for (let p = 1; p <= 24; p++) {
    const x = columnX(g, p);
    const low = p <= 12;
    const base = low ? bottom : top;
    const dir = low ? -1 : 1;
    const wide = u * 0.45;
    const shape = (hw: number, l: number) => {
      c.moveTo(x - hw, base);
      if (ground === "tile") {
        c.bezierCurveTo(x - hw, base + dir * l * 0.5, x - hw * 0.22, base + dir * l * 0.62, x, base + dir * l);
        c.bezierCurveTo(x + hw * 0.22, base + dir * l * 0.62, x + hw, base + dir * l * 0.5, x + hw, base);
      } else {
        c.lineTo(x, base + dir * l);
        c.lineTo(x + hw, base);
      }
      c.closePath();
    };
    const colors = p % 2 ? skin.odd : skin.even;
    const shade = c.createLinearGradient(0, base, 0, base + dir * len);
    shade.addColorStop(0, colors[0]);
    shade.addColorStop(1, colors[1]);
    c.save();
    if (!flat) {
      c.shadowColor = "#0008";
      c.shadowBlur = 4 * ratio;
      c.shadowOffsetY = 1.5 * ratio;
    }
    c.fillStyle = shade;
    c.beginPath();
    shape(wide, len);
    c.fill();
    c.restore();
    if (flat) continue;
    if (ground === "wood") clipped(() => shape(wide, len), () => grain(x - wide, Math.min(base, base + dir * len), wide * 2, len, 16, "#fff"));
    c.strokeStyle = skin.line;
    c.lineWidth = 1.1;
    c.globalAlpha = 0.75;
    c.beginPath();
    shape(wide, len);
    c.stroke();
    c.globalAlpha = 1;
    const tip = base + dir * (len + 6);
    if (ground === "wood") pearl(x, tip, Math.min(5, field * 0.017));
    if (ground === "tile") {
      c.fillStyle = "#e2553a";
      dot(x, tip, Math.min(3, field * 0.01));
    }
    if (ground === "velvet") {
      c.save();
      c.strokeStyle = p % 2 ? "#d9ab4e" : "#8f1d30";
      c.globalAlpha = 0.8;
      c.setLineDash([4, 3]);
      c.lineWidth = 1;
      c.beginPath();
      shape(wide * 0.68, len * 0.8);
      c.stroke();
      c.restore();
    }
  }

  // Raflar (toplanan pullar)
  for (const box of g.trays) {
    c.fillStyle = "#0007";
    c.beginPath();
    c.roundRect(box.x, box.y, box.w, box.h, 5);
    c.fill();
  }

  // Orta kiriş
  const bx = barX(g) - barWidth(g) / 2;
  const bw = barWidth(g);
  if (flat) return;
  const beam = c.createLinearGradient(bx, 0, bx + bw, 0);
  for (const [at, color] of [[0, "#0006"], [0.45, "#fff2"], [0.5, "#000a"], [0.55, "#fff2"], [1, "#0006"]] as const) beam.addColorStop(at, color);
  c.fillStyle = beam;
  c.fillRect(bx, top, bw, field);
  for (const y of [top + field * 0.06, bottom - field * 0.06]) {
    c.fillStyle = brass(bx, y - 9, bx, y + 9);
    c.beginPath();
    c.roundRect(bx + 2, y - 9, bw - 4, 18, 3);
    c.fill();
    c.fillStyle = "#5a3a0c";
    dot(bx + bw / 2, y - 4.5, 1.6);
    dot(bx + bw / 2, y + 4.5, 1.6);
  }

  // Kenarın zemine düşen gölgesi
  for (const x of halves) {
    for (const [x0, y0, x1, y1, a] of [
      [x, top, x, top + 14, 0.5],
      [x, top, x + 9, top, 0.42],
      [x + half, top, x + half - 6, top, 0.25],
      [x, bottom, x, bottom - 6, 0.22],
    ] as const) {
      const shadow = c.createLinearGradient(x0, y0, x1, y1);
      shadow.addColorStop(0, `rgba(0,0,0,${a})`);
      shadow.addColorStop(1, "rgba(0,0,0,0)");
      c.fillStyle = shadow;
      c.fillRect(x, top, half, field);
    }
    c.strokeStyle = skin.line;
    c.globalAlpha = 0.5;
    c.lineWidth = 1;
    c.strokeRect(x - 0.5, top - 0.5, half + 1, field + 1);
    c.globalAlpha = 1;
  }

  // Süs: dik ekranda rafların solu
  if (rail > 0)
    for (const y of [f + rail / 2, h - f - rail / 2]) {
      if (ground === "wood") for (let i = 0; i < 9; i++) pearl(f + u * (0.6 + i * 0.6), y, rail * (i % 2 ? 0.17 : 0.27));
      if (ground === "tile")
        for (let i = 0; i < 6; i++) {
          const x = f + u * (0.5 + i);
          const r = rail / 6;
          for (let q = 0; q < 6; q++) {
            const a = (q * Math.PI) / 3;
            c.fillStyle = q % 2 ? "#e2553a" : "#43b9b4";
            c.beginPath();
            c.ellipse(x + Math.cos(a) * r, y + Math.sin(a) * r, r * 0.88, r * 0.46, a, 0, Math.PI * 2);
            c.fill();
          }
          c.fillStyle = "#fff";
          dot(x, y, 2);
        }
    }
  if (ground === "velvet")
    for (const [x, y, sx, sy] of [[0, 0, 1, 1], [w, 0, -1, 1], [0, h, 1, -1], [w, h, -1, -1]] as const) {
      const s = f + rail * 0.8 + 6;
      c.fillStyle = brass(x, y, x + sx * s, y + sy * s);
      c.beginPath();
      c.moveTo(x, y);
      c.lineTo(x + sx * s, y);
      c.quadraticCurveTo(x + sx * s * 0.3, y + sy * s * 0.3, x, y + sy * s);
      c.fill();
    }
  c.strokeStyle = "#fff";
  c.globalAlpha = 0.16;
  c.lineWidth = 1.5;
  c.beginPath();
  c.roundRect(1.5, 1.5, w - 3, h - 3, 12);
  c.stroke();
  c.globalAlpha = 1;
}
