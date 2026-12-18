/**
 * Procedural textures painted with Canvas 2D (no image files). Browser-only: create the
 * bank inside the Canvas. Floor textures are made per world on demand and cached.
 */
import {
  CanvasTexture,
  LinearFilter,
  LinearMipmapLinearFilter,
  NearestFilter,
  RepeatWrapping,
  SRGBColorSpace,
  type Texture,
} from "three";
import type { Theme } from "../../core/levels";

const rnd = (a: number, b: number) => a + Math.random() * (b - a);
const TAU = Math.PI * 2;

type Ctx = CanvasRenderingContext2D;

function paint(fn: (c: Ctx) => void, S = 256) {
  const k = document.createElement("canvas");
  k.width = k.height = S;
  fn(k.getContext("2d")!);
  return k;
}

function speckle(c: Ctx, n: number, a: number, S = 256) {
  for (let i = 0; i < n; i++) {
    const v = rnd(0, 255) | 0;
    c.fillStyle = `rgba(${v},${v},${v},${a})`;
    c.fillRect(rnd(0, S), rnd(0, S), rnd(1, 3), rnd(1, 3));
  }
}

function radial(c: Ctx, cx: number, r: number, stops: [number, string][], r0 = 0) {
  const g = c.createRadialGradient(cx, cx, r0, cx, cx, r);
  for (const [o, col] of stops) g.addColorStop(o, col);
  return g;
}

const white = (a: number) => `rgba(255,255,255,${a})`;

const SOURCES = {
  blob: () => paint((c) => {
    c.fillStyle = radial(c, 64, 64, [[0, "rgba(0,0,0,1)"], [0.55, "rgba(0,0,0,.6)"], [1, "rgba(0,0,0,0)"]]);
    c.fillRect(0, 0, 128, 128);
  }, 128),
  goal: () => paint((c) => {
    c.strokeStyle = "#bfffd6";
    for (const [r, w] of [[56, 7], [40, 5], [24, 4]]) {
      c.lineWidth = w;
      c.beginPath();
      c.arc(64, 64, r, 0, TAU);
      c.stroke();
    }
  }, 128),
  stone: () => paint((c) => {
    c.fillStyle = "#1d2228";
    c.fillRect(0, 0, 256, 256);
    for (let r = 0; r < 4; r++) {
      const off = r % 2 ? 64 : 0;
      for (let b = -1; b < 3; b++) {
        const l = rnd(24, 31), g = c.createLinearGradient(0, r * 64, 0, r * 64 + 60);
        g.addColorStop(0, `hsl(210,12%,${l + 5}%)`);
        g.addColorStop(1, `hsl(210,12%,${l - 2}%)`);
        c.fillStyle = g;
        c.fillRect(b * 128 + off + 3, r * 64 + 3, 122, 58);
      }
    }
    speckle(c, 6000, 0.09);
  }),
  capD: () => paint((c) => {
    c.fillStyle = "#39414a";
    c.fillRect(0, 0, 256, 256);
    c.fillStyle = white(0.08);
    c.fillRect(0, 0, 256, 10);
    speckle(c, 5000, 0.1);
  }),
  iron: () => paint((c) => {
    c.fillStyle = "#1f252c";
    c.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 60; i++) {
      c.fillStyle = `rgba(150,170,190,${rnd(0.02, 0.07)})`;
      c.fillRect(rnd(0, 256), 0, rnd(1, 4), 256);
    }
    speckle(c, 2500, 0.06);
  }),
  ao: () => paint((c) => {
    const g = c.createLinearGradient(0, 0, 128, 0);
    g.addColorStop(0, "rgba(0,0,0,.95)");
    g.addColorStop(0.45, "rgba(0,0,0,.35)");
    g.addColorStop(1, "rgba(0,0,0,0)");
    c.fillStyle = g;
    c.fillRect(0, 0, 128, 128);
  }, 128),
  shaft: () => paint((c) => {
    for (let x = 0; x < 128; x++) {
      const t = (x - 64) / 64, a = Math.exp(-t * t * 5), g = c.createLinearGradient(0, 0, 0, 128);
      g.addColorStop(0, white(0));
      g.addColorStop(0.25, white(a));
      g.addColorStop(0.75, white(a * 0.6));
      g.addColorStop(1, white(0));
      c.fillStyle = g;
      c.fillRect(x, 0, 1, 128);
    }
  }, 128),
  gold: () => paint((c) => {
    const g = c.createLinearGradient(0, 0, 256, 256);
    g.addColorStop(0, "#8a6420");
    g.addColorStop(0.5, "#e0b75a");
    g.addColorStop(1, "#9a7028");
    c.fillStyle = g;
    c.fillRect(0, 0, 256, 256);
    speckle(c, 3000, 0.08);
  }),
  barrier: () => paint((c) => {
    const g = c.createLinearGradient(0, 0, 0, 256);
    g.addColorStop(0, white(0.8));
    g.addColorStop(0.5, white(0.3));
    g.addColorStop(1, white(0.85));
    c.fillStyle = g;
    c.fillRect(0, 0, 256, 256);
    c.strokeStyle = white(0.95);
    c.lineWidth = 3;
    c.beginPath();
    c.moveTo(0, 12);
    c.lineTo(256, 12);
    c.moveTo(0, 244);
    c.lineTo(256, 244);
    c.stroke();
    c.lineWidth = 2.2;
    for (let k = 0; k < 4; k++) {
      const x = 32 + k * 64, y = 128;
      c.beginPath();
      c.arc(x, y, 22, 0, TAU);
      c.stroke();
      c.beginPath();
      for (let j = 0; j < 3; j++) {
        const a = rnd(0, TAU);
        c.moveTo(x + Math.cos(a) * 8, y + Math.sin(a) * 8);
        c.lineTo(x + Math.cos(a + rnd(1, 2)) * 18, y + Math.sin(a + rnd(1, 2)) * 18);
      }
      c.stroke();
      c.beginPath();
      c.moveTo(x, y - 34);
      c.lineTo(x, y - 58);
      c.moveTo(x, y + 34);
      c.lineTo(x, y + 58);
      c.stroke();
    }
  }),
  rift: () => paint((c) => {
    c.lineCap = c.lineJoin = "round";
    const bolt = (x: number, y: number, a: number, L: number, w: number, d: number) => {
      c.lineWidth = w;
      c.beginPath();
      c.moveTo(x, y);
      for (let i = 0; i < L; i++) {
        a += rnd(-0.5, 0.5);
        x += Math.cos(a) * 9;
        y += Math.sin(a) * 9;
        c.lineTo(x, y);
        if (d < 3 && Math.random() < 0.12) {
          c.stroke();
          bolt(x, y, a + rnd(-1, 1), L * 0.5, w * 0.6, d + 1);
          c.lineWidth = w;
          c.beginPath();
          c.moveTo(x, y);
        }
      }
      c.stroke();
    };
    c.strokeStyle = white(0.35);
    bolt(128, 10, Math.PI / 2, 26, 14, 0);
    c.strokeStyle = white(1);
    bolt(128, 10, Math.PI / 2, 26, 3.5, 0);
  }),
  warnR: () => paint((c) => {
    c.fillStyle = radial(c, 128, 128, [[0, white(0.55)], [0.7, white(0.25)], [0.86, white(0.9)], [0.93, white(0.3)], [1, white(0)]], 10);
    c.fillRect(0, 0, 256, 256);
    c.strokeStyle = c.fillStyle = white(1);
    c.lineWidth = 5;
    for (let k = 0; k < 8; k++) {
      const a = (k * Math.PI) / 4;
      c.beginPath();
      c.arc(128, 128, 96, a + 0.1, a + 0.55);
      c.stroke();
    }
    c.lineWidth = 4;
    c.beginPath();
    c.moveTo(128, 92);
    c.lineTo(128, 140);
    c.stroke();
    c.beginPath();
    c.arc(128, 160, 4, 0, TAU);
    c.fill();
  }),
  ion: () => paint((c) => {
    c.fillStyle = radial(c, 128, 128, [[0, white(0.5)], [0.6, white(0.15)], [1, white(0)]]);
    c.fillRect(0, 0, 256, 256);
    c.strokeStyle = "#fff";
    c.lineCap = "round";
    c.lineWidth = 3;
    c.beginPath();
    c.arc(128, 128, 110, 0, TAU);
    c.stroke();
    for (let k = 0; k < 16; k++) {
      let a = (k / 16) * TAU, r = 110;
      c.lineWidth = rnd(1.5, 3);
      c.beginPath();
      c.moveTo(128 + Math.cos(a) * r, 128 + Math.sin(a) * r);
      for (let j = 0; j < 6; j++) {
        r -= rnd(12, 20);
        a += rnd(-0.35, 0.35);
        c.lineTo(128 + Math.cos(a) * r, 128 + Math.sin(a) * r);
      }
      c.stroke();
    }
    c.lineWidth = 2;
    for (let k = 0; k < 3; k++) {
      c.beginPath();
      const s = rnd(0, 6);
      c.arc(128, 128, 30 + k * 24, s, s + 3);
      c.stroke();
    }
  }),
  iHeart: () => paint((c) => {
    c.fillStyle = "#ff3b5c";
    c.beginPath();
    c.moveTo(64, 108);
    c.bezierCurveTo(8, 70, 14, 22, 46, 22);
    c.bezierCurveTo(58, 22, 64, 34, 64, 40);
    c.bezierCurveTo(64, 34, 70, 22, 82, 22);
    c.bezierCurveTo(114, 22, 120, 70, 64, 108);
    c.fill();
    c.fillStyle = white(0.75);
    c.beginPath();
    c.ellipse(44, 42, 9, 6, -0.6, 0, TAU);
    c.fill();
  }, 128),
  iHelm: () => paint((c) => {
    const g = c.createLinearGradient(0, 20, 0, 100);
    g.addColorStop(0, "#ffe08a");
    g.addColorStop(1, "#b07a22");
    c.fillStyle = g;
    c.beginPath();
    c.moveTo(18, 84);
    c.quadraticCurveTo(18, 22, 64, 22);
    c.quadraticCurveTo(110, 22, 110, 84);
    c.lineTo(96, 84);
    c.lineTo(96, 98);
    c.lineTo(32, 98);
    c.lineTo(32, 84);
    c.closePath();
    c.fill();
    c.fillStyle = "#3a2a10";
    c.fillRect(34, 62, 60, 10);
    c.fillStyle = "#fff6";
    c.fillRect(56, 26, 10, 36);
  }, 128),
  iRod: () => paint((c) => {
    c.fillStyle = "#9aa7b8";
    c.fillRect(58, 34, 12, 82);
    c.fillStyle = "#cfd8e6";
    c.fillRect(60, 34, 4, 82);
    c.fillStyle = "#5d6878";
    c.fillRect(46, 108, 36, 10);
    const g = c.createRadialGradient(64, 26, 2, 64, 26, 20);
    g.addColorStop(0, "#fff");
    g.addColorStop(0.5, "#8fd0ff");
    g.addColorStop(1, "#2b6fd6");
    c.fillStyle = g;
    c.beginPath();
    c.arc(64, 26, 17, 0, TAU);
    c.fill();
    c.strokeStyle = "#e8f6ff";
    c.lineWidth = 3;
    c.beginPath();
    c.moveTo(88, 14);
    c.lineTo(80, 30);
    c.lineTo(92, 32);
    c.lineTo(82, 50);
    c.stroke();
  }, 128),
  pad: () => paint((c) => {
    c.translate(128, 128);
    const g = c.createRadialGradient(0, 0, 0, 0, 0, 128);
    g.addColorStop(0, white(0.35));
    g.addColorStop(0.75, white(0.12));
    g.addColorStop(1, white(0));
    c.fillStyle = g;
    c.fillRect(-128, -128, 256, 256);
    c.strokeStyle = "#fff";
    c.lineWidth = 5;
    c.beginPath();
    c.arc(0, 0, 112, 0, TAU);
    c.stroke();
    c.lineWidth = 2;
    c.beginPath();
    c.arc(0, 0, 96, 0, TAU);
    c.stroke();
    c.lineWidth = 9;
    c.lineCap = c.lineJoin = "round";
    for (let k = 0; k < 4; k++) {
      c.save();
      c.rotate((k * Math.PI) / 2);
      for (const r of [34, 62]) {
        c.beginPath();
        c.moveTo(-16, -r - 14);
        c.lineTo(0, -r);
        c.lineTo(16, -r - 14);
        c.stroke();
      }
      c.restore();
    }
  }),
  glowB: () => paint((c) => {
    const g = c.createLinearGradient(0, 0, 128, 0);
    g.addColorStop(0, white(1));
    g.addColorStop(0.35, white(0.4));
    g.addColorStop(1, white(0));
    c.fillStyle = g;
    c.fillRect(0, 0, 128, 128);
  }, 128),
  ring: () => paint((c) => {
    c.strokeStyle = "#fff";
    c.translate(128, 128);
    c.lineWidth = 5;
    c.beginPath();
    c.arc(0, 0, 118, 0, TAU);
    c.stroke();
    c.lineWidth = 2;
    c.beginPath();
    c.arc(0, 0, 98, 0, TAU);
    c.stroke();
    c.lineWidth = 3;
    for (let k = 0; k < 24; k++) {
      c.save();
      c.rotate((k / 24) * TAU);
      c.beginPath();
      if (k % 3 === 0) {
        c.moveTo(0, -98);
        c.lineTo(0, -118);
      } else {
        c.moveTo(-4, -104);
        c.lineTo(0, -112);
        c.lineTo(4, -104);
      }
      c.stroke();
      c.restore();
    }
  }),
  glow: () => paint((c) => {
    c.fillStyle = radial(c, 64, 64, [[0, white(1)], [0.25, white(0.5)], [1, white(0)]]);
    c.fillRect(0, 0, 128, 128);
  }, 128),
  spark: () => paint((c) => {
    c.fillStyle = radial(c, 32, 32, [[0, white(1)], [0.35, white(0.6)], [1, white(0)]]);
    c.fillRect(0, 0, 64, 64);
  }, 64),
  orb: () => paint((c) => {
    const g = c.createLinearGradient(0, 0, 0, 256);
    g.addColorStop(0, "#5a1d08");
    g.addColorStop(0.5, "#8a3410");
    g.addColorStop(1, "#5a1d08");
    c.fillStyle = g;
    c.fillRect(0, 0, 256, 256);
    c.lineCap = "round";
    for (let i = 0; i < 26; i++) {
      c.strokeStyle = `rgba(255,${rnd(170, 230) | 0},${rnd(60, 120) | 0},${rnd(0.6, 1)})`;
      c.lineWidth = rnd(1.5, 4.5);
      c.beginPath();
      let x = rnd(0, 256), y = rnd(20, 236);
      c.moveTo(x, y);
      for (let j = 0; j < 5; j++) {
        x += rnd(-26, 26);
        y += rnd(-20, 20);
        c.lineTo(x, y);
      }
      c.stroke();
    }
    c.fillStyle = "rgba(255,240,190,.9)";
    for (let i = 0; i < 40; i++) {
      c.beginPath();
      c.arc(rnd(0, 256), rnd(20, 236), rnd(1, 2.5), 0, TAU);
      c.fill();
    }
  }),
  mandala: () => paint(drawMandala, 512),
  jpad: () => paint((c) => {
    c.translate(128, 128);
    const g = c.createRadialGradient(0, 0, 0, 0, 0, 128);
    g.addColorStop(0, white(0.3));
    g.addColorStop(0.8, white(0.1));
    g.addColorStop(1, white(0));
    c.fillStyle = g;
    c.fillRect(-128, -128, 256, 256);
    c.strokeStyle = c.fillStyle = "#fff";
    c.lineWidth = 6;
    c.beginPath();
    c.arc(0, 0, 110, 0, TAU);
    c.stroke();
    c.lineWidth = 2;
    c.setLineDash([10, 8]);
    c.beginPath();
    c.arc(0, 0, 94, 0, TAU);
    c.stroke();
    c.setLineDash([]);
    c.beginPath();
    c.moveTo(78, 0);
    c.lineTo(10, -52);
    c.lineTo(10, -22);
    c.lineTo(-62, -22);
    c.lineTo(-62, 22);
    c.lineTo(10, 22);
    c.lineTo(10, 52);
    c.closePath();
    c.fill();
  }),
  pitrim: () => paint((c) => {
    for (let i = 0; i < 22; i++) {
      c.strokeStyle = white((1 - i / 22) ** 2);
      c.lineWidth = 2;
      c.strokeRect(4 + i * 2, 4 + i * 2, 248 - i * 4, 248 - i * 4);
    }
    c.fillStyle = "#fff";
    c.fillRect(0, 0, 256, 6);
    c.fillRect(0, 250, 256, 6);
    c.fillRect(0, 0, 6, 256);
    c.fillRect(250, 0, 6, 256);
  }),
  jchev: () => paint((c) => {
    c.strokeStyle = "#fff";
    c.lineWidth = 18;
    c.lineCap = c.lineJoin = "round";
    c.beginPath();
    c.moveTo(40, 30);
    c.lineTo(88, 64);
    c.lineTo(40, 98);
    c.stroke();
  }, 128),
} satisfies Record<string, () => HTMLCanvasElement>;

function drawMandala(c: Ctx) {
  c.strokeStyle = "#fff";
  c.translate(256, 256);
  for (const [r, w, a] of [[250, 5, 1], [236, 2, 0.8], [196, 4, 1], [150, 2, 0.7], [118, 3, 0.9], [60, 3, 1], [38, 2, 0.8]]) {
    c.globalAlpha = a;
    c.lineWidth = w;
    c.beginPath();
    c.arc(0, 0, r, 0, TAU);
    c.stroke();
  }
  c.globalAlpha = 0.9;
  c.lineWidth = 3;
  for (const off of [0, Math.PI / 4]) {
    c.beginPath();
    for (let k = 0; k < 4; k++) {
      const a = off + (k * Math.PI) / 2;
      c.lineTo(Math.cos(a) * 196, Math.sin(a) * 196);
    }
    c.closePath();
    c.stroke();
  }
  c.lineWidth = 2;
  for (let k = 0; k < 6; k++) {
    const a = (k * Math.PI) / 3;
    c.beginPath();
    c.arc(Math.cos(a) * 118, Math.sin(a) * 118, 32, 0, TAU);
    c.stroke();
  }
  c.globalAlpha = 0.85;
  c.lineWidth = 2.4;
  for (let k = 0; k < 36; k++) {
    c.save();
    c.rotate((k / 36) * TAU);
    c.translate(0, -216);
    c.beginPath();
    const t = k % 4;
    if (t === 0) {
      c.moveTo(-6, -7);
      c.lineTo(0, 7);
      c.lineTo(6, -7);
    } else if (t === 1) c.arc(0, 0, 6, 0, Math.PI);
    else if (t === 2) {
      c.moveTo(-6, 0);
      c.lineTo(6, 0);
      c.moveTo(0, -7);
      c.lineTo(0, 7);
    } else {
      c.moveTo(-5, -6);
      c.lineTo(5, 6);
      c.moveTo(5, -6);
      c.lineTo(-5, 6);
    }
    c.stroke();
    c.restore();
  }
  c.globalAlpha = 1;
  c.setTransform(1, 0, 0, 1, 0, 0);
}

/** The mandala with chunks torn out, for broken worlds. */
function brokenMandala(src: HTMLCanvasElement) {
  return paint((c) => {
    c.drawImage(src, 0, 0);
    c.globalCompositeOperation = "destination-out";
    for (let i = 0; i < 9; i++) {
      const a = rnd(0, TAU), w = rnd(0.15, 0.45), r0 = rnd(40, 180);
      c.beginPath();
      c.moveTo(256 + Math.cos(a) * r0, 256 + Math.sin(a) * r0);
      c.arc(256, 256, 260, a, a + w);
      c.closePath();
      c.fill();
    }
    c.lineWidth = 5;
    for (let i = 0; i < 14; i++) {
      c.beginPath();
      let x = rnd(0, 512), y = rnd(0, 512);
      c.moveTo(x, y);
      for (let j = 0; j < 5; j++) {
        x += rnd(-60, 60);
        y += rnd(-60, 60);
        c.lineTo(x, y);
      }
      c.stroke();
    }
    c.globalCompositeOperation = "source-over";
  }, 512);
}

export type TextureKey = keyof typeof SOURCES | "mandalaB";

/** Colour textures (sampled as sRGB) and tiling textures. */
const COLOR = new Set<TextureKey>(["stone", "iron", "gold", "capD", "orb", "iHeart", "iHelm", "iRod"]);
const TILING = new Set<TextureKey>(["stone", "iron", "capD", "gold", "barrier", "orb"]);

export class TextureBank {
  private readonly map = new Map<string, Texture>();
  private mipmaps = true;

  constructor(private readonly maxAnisotropy: number) {
    const mandala = SOURCES.mandala();
    for (const key of Object.keys(SOURCES) as (keyof typeof SOURCES)[])
      this.add(key, key === "mandala" ? mandala : SOURCES[key](), { color: COLOR.has(key), tile: TILING.has(key) });
    this.add("mandalaB", brokenMandala(mandala), {});
  }

  get(key: TextureKey) {
    return this.map.get(key)!;
  }

  /**
   * Dark marble with gold inlay per world; more cracks the more broken the world.
   * Also returns the crack-glow mask: B = intensity, R/B = position along the crack,
   * G/B = crack group. Ratios survive blur and mipmapping, so the shader can recover them.
   */
  floor(theme: Theme) {
    const key = `floor${theme.world}`, glowKey = `floorG${theme.world}`;
    if (!this.map.has(key)) {
      const [floor, glow] = paintFloor(theme);
      this.add(key, floor, { color: true, tile: true });
      this.add(glowKey, glow, { tile: true });
    }
    return { floor: this.map.get(key)!, glow: this.map.get(glowKey)! };
  }

  /** Trilinear + anisotropic filtering, or nearest (the comparison mode). */
  setMipmaps(on: boolean) {
    this.mipmaps = on;
    for (const t of this.map.values()) this.applyFilter(t);
  }

  dispose() {
    for (const t of this.map.values()) t.dispose();
    this.map.clear();
  }

  private add(key: string, canvas: HTMLCanvasElement, o: { color?: boolean; tile?: boolean }) {
    const t = new CanvasTexture(canvas);
    if (o.tile) t.wrapS = t.wrapT = RepeatWrapping;
    if (o.color) t.colorSpace = SRGBColorSpace;
    this.applyFilter(t);
    this.map.set(key, t);
  }

  private applyFilter(t: Texture) {
    t.minFilter = this.mipmaps ? LinearMipmapLinearFilter : NearestFilter;
    t.magFilter = this.mipmaps ? LinearFilter : NearestFilter;
    t.anisotropy = this.mipmaps ? Math.min(8, this.maxAnisotropy) : 1;
    t.needsUpdate = true;
  }
}

function paintFloor(Q: Theme): [HTMLCanvasElement, HTMLCanvasElement] {
  const cracks: [number, number][][] = [];
  const floor = paint((c) => {
    c.fillStyle = "#1b1926";
    c.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 26; i++) {
      c.strokeStyle = `rgba(${rnd(150, 200) | 0},${rnd(140, 180) | 0},${rnd(190, 230) | 0},${rnd(0.05, 0.16)})`;
      c.lineWidth = rnd(0.6, 2.2);
      c.beginPath();
      let x = rnd(0, 512), y = rnd(0, 512);
      c.moveTo(x, y);
      for (let j = 0; j < 8; j++) {
        x += rnd(-50, 50);
        y += rnd(-50, 50);
        c.lineTo(x, y);
      }
      c.stroke();
    }
    speckle(c, 9000, 0.05, 512);
    for (let ty = 0; ty < 2; ty++)
      for (let tx = 0; tx < 2; tx++) {
        c.save();
        c.translate(tx * 256, ty * 256);
        c.globalAlpha = 1 - Q.dmg * 0.45;
        c.strokeStyle = "#c99a3e";
        c.lineWidth = 3;
        c.strokeRect(1.5, 1.5, 253, 253);
        c.lineWidth = 1.6;
        c.beginPath();
        c.arc(128, 128, 70, 0, TAU);
        c.stroke();
        c.beginPath();
        c.moveTo(128, 40);
        c.lineTo(216, 128);
        c.lineTo(128, 216);
        c.lineTo(40, 128);
        c.closePath();
        c.stroke();
        c.restore();
      }
    c.globalAlpha = 1;
    const n = Math.round(4 + Q.dmg * 46), col = Q.rune.map((v) => Math.round(Math.min(255, v * 255 + 60)));
    for (let i = 0; i < n; i++) {
      let x = rnd(0, 512), y = rnd(0, 512), a = rnd(0, TAU);
      const pts: [number, number][] = [[x, y]];
      const steps = rnd(5, 14);
      for (let j = 0; j < steps; j++) {
        a += rnd(-0.7, 0.7);
        const L = rnd(10, 30);
        x += Math.cos(a) * L;
        y += Math.sin(a) * L;
        pts.push([x, y]);
      }
      const path = () => {
        c.beginPath();
        c.moveTo(...pts[0]);
        for (const p of pts) c.lineTo(...p);
      };
      c.strokeStyle = "rgba(0,0,0,.8)";
      c.lineWidth = rnd(2, 5) * (0.5 + Q.dmg);
      path();
      c.stroke();
      if (Q.glow > 0) {
        c.strokeStyle = `rgba(${(col[0] * 0.4) | 0},${(col[1] * 0.4) | 0},${(col[2] * 0.4) | 0},1)`;
        c.lineWidth = rnd(1, 1.8);
        path();
        c.stroke();
      }
      cracks.push(pts);
    }
  }, 512);

  const glow = paint((cg) => {
    cg.lineCap = cg.lineJoin = "round";
    cg.fillStyle = "#000";
    cg.fillRect(0, 0, 512, 512);
    cracks.forEach((pts, ci) => {
      const id = Math.round(((ci % 7) / 6) * 255);
      for (const [w, a, b] of [[16, 0.12, 0], [7, 0.35, 14], [2.2, 1, 6]])
        for (let j = 1; j < pts.length; j++) {
          const ph = Math.round(((j - 0.5) / (pts.length - 1)) * 255);
          cg.globalAlpha = a;
          cg.lineWidth = w;
          cg.strokeStyle = `rgb(${ph},${id},255)`;
          cg.shadowColor = `rgba(${ph},${id},255,.9)`;
          cg.shadowBlur = b;
          cg.beginPath();
          cg.moveTo(...pts[j - 1]);
          cg.lineTo(...pts[j]);
          cg.stroke();
        }
    });
    cg.globalAlpha = 1;
  }, 512);
  return [floor, glow];
}
