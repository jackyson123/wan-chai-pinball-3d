import * as THREE from "three";
import { mulberry32 } from "@/lib/game/rng";

/**
 * Procedural canvas textures — zero image files, so first paint stays fast and
 * the deploy stays tiny. Every generator is cached by key.
 */

const CJK_STACK =
  '"WenQuanYi Zen Hei", "Noto Sans CJK SC", "Noto Sans CJK TC", "PingFang HK", "Microsoft JhengHei", "Heiti TC", sans-serif';

const cache = new Map<string, THREE.Texture>();

function canvas(w: number, h: number): { c: HTMLCanvasElement; ctx: CanvasRenderingContext2D } {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const ctx = c.getContext("2d");
  if (!ctx) throw new Error("2D canvas unsupported");
  return { c, ctx };
}

function finish(c: HTMLCanvasElement, opts: { repeat?: [number, number]; srgb?: boolean } = {}): THREE.Texture {
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = opts.srgb === false ? THREE.NoColorSpace : THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  if (opts.repeat) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(opts.repeat[0], opts.repeat[1]);
  }
  tex.needsUpdate = true;
  return tex;
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.lineTo(x + w - rr, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rr);
  ctx.lineTo(x + w, y + h - rr);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
  ctx.lineTo(x + rr, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rr);
  ctx.lineTo(x, y + rr);
  ctx.quadraticCurveTo(x, y, x + rr, y);
  ctx.closePath();
}

function noise(ctx: CanvasRenderingContext2D, w: number, h: number, count: number, alpha: number, seed = 7): void {
  const rng = mulberry32(seed);
  for (let i = 0; i < count; i += 1) {
    const x = rng() * w;
    const y = rng() * h;
    const r = 0.4 + rng() * 1.8;
    ctx.fillStyle = `rgba(${rng() > 0.5 ? 255 : 0},${rng() > 0.5 ? 255 : 120},255,${alpha * (0.3 + rng() * 0.7)})`;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
}

function neonText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  size: number,
  color: string,
  options: { vertical?: boolean; font?: string; glow?: number; tracking?: number } = {},
): void {
  const glow = options.glow ?? 26;
  ctx.save();
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = `700 ${size}px ${options.font ?? CJK_STACK}`;
  ctx.shadowColor = color;
  ctx.shadowBlur = glow;
  ctx.lineJoin = "round";
  const chars = options.vertical ? Array.from(text) : [text];
  const step = options.vertical ? size * 1.06 : 0;
  chars.forEach((chunk, i) => {
    const cy = y + (i - (chars.length - 1) / 2) * step;
    ctx.strokeStyle = color;
    ctx.lineWidth = Math.max(2, size * 0.09);
    ctx.strokeText(chunk, x, cy);
    ctx.shadowBlur = glow * 0.5;
    ctx.strokeStyle = "rgba(255,255,255,0.92)";
    ctx.lineWidth = Math.max(1, size * 0.035);
    ctx.strokeText(chunk, x, cy);
    ctx.shadowBlur = glow * 1.4;
    ctx.fillStyle = color;
    ctx.globalAlpha = 0.55;
    ctx.fillText(chunk, x, cy);
    ctx.globalAlpha = 1;
  });
  ctx.restore();
}

/* ------------------------------------------------------------------ */
/* Playfield artwork                                                   */
/* ------------------------------------------------------------------ */

export function playfieldTexture(): THREE.Texture {
  const key = "playfield";
  const hit = cache.get(key);
  if (hit) return hit;
  const W = 1024;
  const H = 2048;
  const { c, ctx } = canvas(W, H);
  const rng = mulberry32(19840203);

  // lacquered midnight-teal base
  const bg = ctx.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, "#0a2230");
  bg.addColorStop(0.42, "#0d3547");
  bg.addColorStop(0.75, "#0a2a3a");
  bg.addColorStop(1, "#071c28");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  // wet neon light pools under the street signs + lamps
  const pools: Array<[number, number, number, string, number]> = [
    [0.28, 0.14, 320, "rgba(90,230,255,0.5)", 1],
    [0.76, 0.18, 300, "rgba(255,72,150,0.42)", 0.95],
    [0.12, 0.5, 300, "rgba(255,170,60,0.4)", 0.95],
    [0.88, 0.56, 280, "rgba(70,255,180,0.34)", 0.9],
    [0.5, 0.44, 380, "rgba(255,120,60,0.24)", 1],
    [0.5, 0.86, 280, "rgba(90,180,255,0.28)", 1],
  ];
  for (const [px, py, r, color, a] of pools) {
    const g = ctx.createRadialGradient(px * W, py * H, r * 0.05, px * W, py * H, r);
    g.addColorStop(0, color);
    g.addColorStop(1, "rgba(0,0,0,0)");
    ctx.globalAlpha = a;
    ctx.fillStyle = g;
    ctx.fillRect(px * W - r, py * H - r, r * 2, r * 2);
    ctx.globalAlpha = 1;
  }

  // bright inlaid lane borders down to the flippers
  const laneStroke = (points: Array<[number, number]>, color: string, width: number, glow: number) => {
    ctx.save();
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.shadowColor = color;
    ctx.shadowBlur = glow;
    ctx.beginPath();
    points.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
    ctx.stroke();
    ctx.restore();
  };
  const P = (fx: number, fy: number): [number, number] => [fx * W, fy * H];
  // shooter lane edge
  laneStroke([P(0.79, 0.02), P(0.79, 0.72), P(0.74, 0.8)], "rgba(120,240,255,0.85)", 6, 26);
  // left alley edge
  laneStroke([P(0.18, 0.13), P(0.18, 0.36), P(0.26, 0.44)], "rgba(255,190,90,0.8)", 5, 24);
  // inlane guides
  laneStroke([P(0.2, 0.66), P(0.34, 0.8)], "rgba(255,215,150,0.75)", 5, 22);
  laneStroke([P(0.82, 0.66), P(0.68, 0.8)], "rgba(255,215,150,0.75)", 5, 22);
  // orbit entry sweep
  ctx.save();
  ctx.strokeStyle = "rgba(120,240,255,0.75)";
  ctx.lineWidth = 5;
  ctx.shadowColor = "rgba(120,240,255,0.9)";
  ctx.shadowBlur = 24;
  ctx.beginPath();
  ctx.arc(W * 0.5, H * 0.145, W * 0.3, -0.15, Math.PI * 1.15);
  ctx.stroke();
  ctx.restore();

  // chevrons sweeping toward the flippers
  for (let i = 0; i < 7; i += 1) {
    const y = 1180 + i * 118;
    const alpha = 0.16 + i * 0.02;
    ctx.fillStyle = `rgba(120,220,255,${alpha})`;
    ctx.shadowColor = "rgba(120,220,255,0.8)";
    ctx.shadowBlur = 14;
    ctx.beginPath();
    ctx.moveTo(W / 2, y);
    ctx.lineTo(W / 2 - 190 - i * 14, y + 96);
    ctx.lineTo(W / 2 - 150 - i * 14, y + 96);
    ctx.lineTo(W / 2, y + 66);
    ctx.lineTo(W / 2 + 150 + i * 14, y + 96);
    ctx.lineTo(W / 2 + 190 + i * 14, y + 96);
    ctx.closePath();
    ctx.fill();
  }
  ctx.shadowBlur = 0;

  // inlaid gaming motifs
  ctx.globalAlpha = 0.3;
  for (let i = 0; i < 46; i += 1) {
    const x = rng() * W;
    const y = rng() * H;
    const s = 6 + rng() * 24;
    ctx.strokeStyle = rng() > 0.6 ? "#ffb43c" : rng() > 0.5 ? "#3fe6ff" : "#ff4fd8";
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    if (rng() > 0.5) ctx.arc(x, y, s, 0, Math.PI * 2);
    else ctx.rect(x, y, s, s);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;

  // center: 灣仔 calligraphy roundel
  const cx = W / 2;
  const cy = H * 0.515;
  const halo = ctx.createRadialGradient(cx, cy, 20, cx, cy, 380);
  halo.addColorStop(0, "rgba(255,110,50,0.5)");
  halo.addColorStop(0.55, "rgba(200,40,80,0.22)");
  halo.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = halo;
  ctx.fillRect(cx - 390, cy - 390, 780, 780);

  ctx.save();
  ctx.shadowColor = "rgba(255,140,60,0.95)";
  ctx.shadowBlur = 26;
  ctx.strokeStyle = "rgba(255,190,110,0.95)";
  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.arc(cx, cy, 250, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = "rgba(255,110,60,0.5)";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(cx, cy, 278, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();

  ctx.save();
  ctx.shadowColor = "rgba(255,96,32,1)";
  ctx.shadowBlur = 34;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = `700 236px ${CJK_STACK}`;
  ctx.fillStyle = "#ff8a3c";
  ctx.fillText("灣仔", cx, cy - 16);
  ctx.shadowBlur = 70;
  ctx.globalAlpha = 0.6;
  ctx.fillStyle = "#ffd08a";
  ctx.fillText("灣仔", cx, cy - 16);
  ctx.restore();

  ctx.save();
  ctx.textAlign = "center";
  ctx.font = `700 52px ${CJK_STACK}`;
  ctx.fillStyle = "rgba(255,232,196,0.95)";
  ctx.shadowColor = "rgba(255,150,70,0.9)";
  ctx.shadowBlur = 18;
  ctx.fillText("WAN CHAI", cx, cy + 142);
  ctx.restore();

  // 香港精神 medallions
  const spirits = ["香", "港", "精", "神"];
  spirits.forEach((ch, i) => {
    const a = -Math.PI / 2 + (i - 1.5) * 0.32;
    const rx = 318;
    const x = cx + Math.cos(a) * rx;
    const y = cy + Math.sin(a) * rx * 0.6 - 150;
    ctx.beginPath();
    ctx.fillStyle = "rgba(8,30,40,0.9)";
    ctx.strokeStyle = i % 2 ? "rgba(63,230,255,0.95)" : "rgba(255,180,60,0.95)";
    ctx.lineWidth = 4;
    ctx.shadowColor = i % 2 ? "#3fe6ff" : "#ffb43c";
    ctx.shadowBlur = 16;
    ctx.arc(x, y, 38, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.shadowBlur = 0;
    ctx.fillStyle = i % 2 ? "#c9f8ff" : "#ffe2ad";
    ctx.font = `700 34px ${CJK_STACK}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(ch, x, y + 1);
  });

  // mission captions
  const captions: Array<[string, number, number, number, string]> = [
    ["中銀大廈鋼軌", W / 2, 180, 34, "rgba(150,240,255,0.95)"],
    ["天星小輪", W * 0.31, H * 0.63, 28, "rgba(150,255,210,0.9)"],
    ["後巷高分區", W * 0.15, H * 0.46, 26, "rgba(255,210,140,0.95)"],
    ["霓虹招牌", W / 2, H * 0.235, 28, "rgba(255,150,220,0.85)"],
  ];
  for (const [text, x, y, size, color] of captions) {
    ctx.save();
    ctx.font = `700 ${size}px ${CJK_STACK}`;
    ctx.fillStyle = color;
    ctx.shadowColor = color;
    ctx.shadowBlur = 18;
    ctx.textAlign = "center";
    ctx.fillText(text, x, y);
    ctx.restore();
  }

  // wet sheen streaks
  for (let i = 0; i < 110; i += 1) {
    const x = rng() * W;
    const y = rng() * H;
    const len = 40 + rng() * 240;
    const g = ctx.createLinearGradient(x, y, x, y + len);
    g.addColorStop(0, "rgba(180,240,255,0)");
    g.addColorStop(0.5, `rgba(180,240,255,${0.03 + rng() * 0.07})`);
    g.addColorStop(1, "rgba(180,240,255,0)");
    ctx.fillStyle = g;
    ctx.fillRect(x, y, 1.4 + rng() * 2.6, len);
  }

  noise(ctx, W, H, 1600, 0.05, 31);

  // gentle multiply pass keeps the whole bed in the night register
  ctx.globalCompositeOperation = "multiply";
  ctx.fillStyle = "rgba(150, 182, 202, 1)";
  ctx.fillRect(0, 0, W, H);
  ctx.globalCompositeOperation = "source-over";

  // vignette so the eye lands mid-table
  const vig = ctx.createRadialGradient(cx, H * 0.5, H * 0.2, cx, H * 0.5, H * 0.78);
  vig.addColorStop(0, "rgba(0,0,0,0)");
  vig.addColorStop(1, "rgba(0,0,0,0.45)");
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, W, H);

  const tex = finish(c);
  cache.set(key, tex);
  return tex;
}

/* ------------------------------------------------------------------ */
/* Neon signs                                                          */
/* ------------------------------------------------------------------ */

export function signTexture(text: string, color: string, opts: { vertical?: boolean; sub?: string; seed?: number } = {}): THREE.Texture {
  const key = `sign:${text}:${color}:${opts.vertical ? "v" : "h"}:${opts.sub ?? ""}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const vertical = opts.vertical ?? false;
  const W = vertical ? 256 : 512;
  const H = vertical ? 512 : 256;
  const { c, ctx } = canvas(W, H);

  // dark board with a rim tube
  ctx.fillStyle = "#080c12";
  roundRect(ctx, 6, 6, W - 12, H - 12, 18);
  ctx.fill();
  ctx.strokeStyle = color;
  ctx.lineWidth = 5;
  ctx.shadowColor = color;
  ctx.shadowBlur = 22;
  ctx.stroke();
  ctx.shadowBlur = 0;
  ctx.strokeStyle = "rgba(255,255,255,0.7)";
  ctx.lineWidth = 1.4;
  roundRect(ctx, 12, 12, W - 24, H - 24, 14);
  ctx.stroke();

  if (vertical) {
    neonText(ctx, text, W / 2, H / 2, Math.min(104, (H - 60) / Math.max(1, text.length) * 0.94), color, {
      vertical: true,
      glow: 30,
    });
  } else {
    const size = Math.min(132, (W - 60) / Math.max(1, text.length) * 1.05);
    neonText(ctx, text, W / 2, H * 0.46, size, color, { glow: 34 });
    if (opts.sub) {
      ctx.save();
      ctx.font = `600 26px ${CJK_STACK}`;
      ctx.fillStyle = "rgba(255,255,255,0.72)";
      ctx.textAlign = "center";
      ctx.letterSpacing = "2px";
      ctx.fillText(opts.sub, W / 2, H * 0.82);
      ctx.restore();
    }
  }

  const tex = finish(c);
  cache.set(key, tex);
  return tex;
}

export function shopSignTexture(text: string, color: string, sub?: string): THREE.Texture {
  return signTexture(text, color, { vertical: true, sub });
}

/* ------------------------------------------------------------------ */
/* Environment                                                         */
/* ------------------------------------------------------------------ */

export function asphaltTexture(): THREE.Texture {
  const key = "asphalt";
  const hit = cache.get(key);
  if (hit) return hit;
  const W = 512;
  const H = 512;
  const { c, ctx } = canvas(W, H);
  ctx.fillStyle = "#0a1016";
  ctx.fillRect(0, 0, W, H);
  const rng = mulberry32(77);
  for (let i = 0; i < 5200; i += 1) {
    const x = rng() * W;
    const y = rng() * H;
    const v = 20 + rng() * 40;
    ctx.fillStyle = `rgba(${v},${v + 6},${v + 12},${0.25 + rng() * 0.4})`;
    ctx.fillRect(x, y, 1 + rng() * 2, 1 + rng() * 2);
  }
  // wet patches
  for (let i = 0; i < 16; i += 1) {
    const x = rng() * W;
    const y = rng() * H;
    const r = 18 + rng() * 70;
    const g = ctx.createRadialGradient(x, y, 2, x, y, r);
    g.addColorStop(0, "rgba(90,150,190,0.14)");
    g.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }
  const tex = finish(c, { repeat: [7, 9] });
  cache.set(key, tex);
  return tex;
}

export function glowTexture(): THREE.Texture {
  const key = "glow";
  const hit = cache.get(key);
  if (hit) return hit;
  const S = 256;
  const { c, ctx } = canvas(S, S);
  const g = ctx.createRadialGradient(S / 2, S / 2, 1, S / 2, S / 2, S / 2);
  g.addColorStop(0, "rgba(255,255,255,1)");
  g.addColorStop(0.28, "rgba(255,255,255,0.55)");
  g.addColorStop(0.65, "rgba(255,255,255,0.12)");
  g.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, S, S);
  const tex = finish(c);
  cache.set(key, tex);
  return tex;
}

export function streakTexture(): THREE.Texture {
  const key = "streak";
  const hit = cache.get(key);
  if (hit) return hit;
  const W = 64;
  const H = 512;
  const { c, ctx } = canvas(W, H);
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, "rgba(255,255,255,0)");
  g.addColorStop(0.35, "rgba(255,255,255,0.5)");
  g.addColorStop(0.55, "rgba(255,255,255,0.95)");
  g.addColorStop(0.8, "rgba(255,255,255,0.35)");
  g.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
  const side = ctx.createLinearGradient(0, 0, W, 0);
  side.addColorStop(0, "rgba(0,0,0,1)");
  side.addColorStop(0.5, "rgba(0,0,0,0)");
  side.addColorStop(1, "rgba(0,0,0,1)");
  ctx.globalCompositeOperation = "destination-out";
  ctx.fillStyle = side;
  ctx.fillRect(0, 0, W, H);
  const tex = finish(c);
  cache.set(key, tex);
  return tex;
}

export function glassTexture(): THREE.Texture {
  const key = "glass";
  const hit = cache.get(key);
  if (hit) return hit;
  const W = 1024;
  const H = 512;
  const { c, ctx } = canvas(W, H);
  ctx.clearRect(0, 0, W, H);
  const rng = mulberry32(404);
  // faint rain beads on the glass
  for (let i = 0; i < 260; i += 1) {
    const x = rng() * W;
    const y = rng() * H;
    const r = 1 + rng() * 4;
    ctx.fillStyle = `rgba(190,240,255,${0.05 + rng() * 0.18})`;
    ctx.beginPath();
    ctx.ellipse(x, y, r, r * (1.2 + rng()), 0, 0, Math.PI * 2);
    ctx.fill();
  }
  // long smear reflections
  for (let i = 0; i < 12; i += 1) {
    const x = rng() * W;
    const g = ctx.createLinearGradient(x, 0, x + 40, H);
    g.addColorStop(0, "rgba(255,255,255,0)");
    g.addColorStop(0.5, `rgba(220,245,255,${0.03 + rng() * 0.06})`);
    g.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = g;
    ctx.fillRect(x, 0, 20 + rng() * 60, H);
  }
  const tex = finish(c, { repeat: [2, 2] });
  cache.set(key, tex);
  return tex;
}

export function buildingTexture(seed = 1, hue: "warm" | "cool" = "warm"): THREE.Texture {
  const key = `building:${seed}:${hue}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const W = 512;
  const H = 1024;
  const { c, ctx } = canvas(W, H);
  const rng = mulberry32(seed * 991 + 13);
  ctx.fillStyle = hue === "warm" ? "#0d1117" : "#080d14";
  ctx.fillRect(0, 0, W, H);
  const cols = 7;
  const rows = 22;
  const cw = W / cols;
  const ch = H / rows;
  for (let r = 0; r < rows; r += 1) {
    for (let col = 0; col < cols; col += 1) {
      const lit = rng() > 0.52;
      const x = col * cw + cw * 0.18;
      const y = r * ch + ch * 0.2;
      const w = cw * 0.64;
      const h = ch * 0.55;
      if (lit) {
        const warm = rng() > 0.42;
        const col1 = warm ? "255,206,130" : "160,235,255";
        const a = 0.34 + rng() * 0.55;
        ctx.fillStyle = `rgba(${col1},${a})`;
        ctx.fillRect(x, y, w, h);
        if (rng() > 0.7) {
          ctx.fillStyle = "rgba(20,20,26,0.9)";
          ctx.fillRect(x, y, w, h * 0.42);
        }
      } else {
        ctx.fillStyle = "rgba(30,44,58,0.35)";
        ctx.fillRect(x, y, w, h);
      }
    }
  }
  // grime + AC units
  for (let i = 0; i < 40; i += 1) {
    const x = rng() * W;
    const y = rng() * H;
    ctx.fillStyle = `rgba(10,14,18,${0.2 + rng() * 0.4})`;
    ctx.fillRect(x, y, 18 + rng() * 40, 8 + rng() * 16);
  }
  const tex = finish(c);
  cache.set(key, tex);
  return tex;
}

export function textSprite(text: string, color = "#ffe0a3", size = 96): THREE.Texture {
  const key = `sprite:${text}:${color}:${size}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const W = 512;
  const H = 192;
  const { c, ctx } = canvas(W, H);
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = `800 ${size}px ${CJK_STACK}`;
  ctx.shadowColor = color;
  ctx.shadowBlur = 24;
  ctx.fillStyle = color;
  ctx.fillText(text, W / 2, H / 2);
  ctx.shadowBlur = 0;
  ctx.fillStyle = "rgba(255,255,255,0.85)";
  ctx.font = `800 ${size * 0.94}px ${CJK_STACK}`;
  ctx.fillText(text, W / 2, H / 2);
  const tex = finish(c);
  cache.set(key, tex);
  return tex;
}

export function toonGradientMap(steps = 4): THREE.DataTexture {
  const key = `toon:${steps}`;
  const hit = cache.get(key);
  if (hit) return hit as THREE.DataTexture;
  const data = new Uint8Array(steps);
  for (let i = 0; i < steps; i += 1) {
    data[i] = Math.round((255 * (i + 1)) / steps);
  }
  const tex = new THREE.DataTexture(data, steps, 1, THREE.RedFormat);
  tex.minFilter = THREE.NearestFilter;
  tex.magFilter = THREE.NearestFilter;
  tex.needsUpdate = true;
  cache.set(key, tex);
  return tex as THREE.DataTexture;
}

/** Equirect night-street environment: dark sky, neon shopfront bars near the horizon. */
export function nightEnvironmentTexture(): THREE.Texture {
  const W = 512;
  const H = 256;
  const { c, ctx } = canvas(W, H);
  const sky = ctx.createLinearGradient(0, 0, 0, H);
  sky.addColorStop(0, "#050b14");
  sky.addColorStop(0.42, "#0a1a26");
  sky.addColorStop(0.52, "#16303e");
  sky.addColorStop(0.56, "#0c1a22");
  sky.addColorStop(1, "#04080d");
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, W, H);

  const bars: Array<[number, number, number, number, string]> = [
    [40, 104, 60, 26, "#ffb43c"],
    [120, 112, 38, 18, "#ff4fd8"],
    [188, 100, 74, 30, "#3fe6ff"],
    [286, 108, 46, 22, "#ff3d5a"],
    [356, 104, 58, 26, "#43ffa3"],
    [440, 112, 40, 18, "#ffd07a"],
  ];
  for (const [x, y, w, h, color] of bars) {
    const g = ctx.createLinearGradient(x, y, x, y + h);
    g.addColorStop(0, color);
    g.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = g;
    ctx.shadowColor = color;
    ctx.shadowBlur = 26;
    ctx.fillRect(x, y, w, h);
  }
  ctx.shadowBlur = 0;
  // warm window speckle around the horizon
  const rng = mulberry32(606);
  for (let i = 0; i < 220; i += 1) {
    const x = rng() * W;
    const y = 96 + rng() * 42;
    ctx.fillStyle = `rgba(255,${170 + Math.floor(rng() * 60)},110,${0.15 + rng() * 0.4})`;
    ctx.fillRect(x, y, 2, 2 + rng() * 2);
  }
  const tex = finish(c);
  tex.mapping = THREE.EquirectangularReflectionMapping;
  return tex;
}

export function disposeTextureCache(): void {
  cache.forEach((tex) => tex.dispose());
  cache.clear();
}

export { CJK_STACK };
