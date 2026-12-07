// Pure procedural background, mesh gradient, geometric pattern, noise texture,
// and pure-CSS background pattern engine.

import { clampByte, hexToRgb } from "./image-pixels";

export type PatternKind =
  | "dots"
  | "grid"
  | "stripes"
  | "diagonal"
  | "checker"
  | "waves"
  | "hex"
  | "triangles";

export interface MeshColorStop {
  hex: string;
  x: number; // 0..1
  y: number; // 0..1
  radius: number; // 0.2..1.0
}

export const MESH_PRESETS: Record<string, { label: string; baseHex: string; stops: MeshColorStop[] }> = {
  aurora: {
    label: "Aurora",
    baseHex: "#0B1120",
    stops: [
      { hex: "#06B6D4", x: 0.18, y: 0.22, radius: 0.62 },
      { hex: "#6366F1", x: 0.82, y: 0.25, radius: 0.65 },
      { hex: "#10B981", x: 0.55, y: 0.82, radius: 0.68 },
      { hex: "#EC4899", x: 0.16, y: 0.84, radius: 0.52 },
    ],
  },
  sunset: {
    label: "Sunset",
    baseHex: "#1E1B4B",
    stops: [
      { hex: "#F97316", x: 0.22, y: 0.24, radius: 0.65 },
      { hex: "#EC4899", x: 0.78, y: 0.32, radius: 0.66 },
      { hex: "#FACC15", x: 0.45, y: 0.82, radius: 0.58 },
      { hex: "#8B5CF6", x: 0.85, y: 0.85, radius: 0.55 },
    ],
  },
  mint: {
    label: "Mint Studio",
    baseHex: "#F0FDF4",
    stops: [
      { hex: "#34D399", x: 0.2, y: 0.25, radius: 0.6 },
      { hex: "#38BDF8", x: 0.82, y: 0.3, radius: 0.65 },
      { hex: "#A7F3D0", x: 0.5, y: 0.82, radius: 0.7 },
    ],
  },
  obsidian: {
    label: "Obsidian Gold",
    baseHex: "#09090B",
    stops: [
      { hex: "#D97706", x: 0.25, y: 0.28, radius: 0.58 },
      { hex: "#3F3F46", x: 0.78, y: 0.35, radius: 0.68 },
      { hex: "#B45309", x: 0.62, y: 0.84, radius: 0.52 },
    ],
  },
};

/**
 * Renders a smooth multi-point mesh gradient onto a Canvas 2D context.
 */
export function renderMeshGradientToCanvas(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  baseHex: string,
  stops: MeshColorStop[],
): void {
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, width, height);

  const diag = Math.max(width, height);
  for (const stop of stops) {
    const cx = stop.x * width;
    const cy = stop.y * height;
    const r = Math.max(20, stop.radius * diag);
    const [red, green, blue] = hexToRgb(stop.hex);
    const grad = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
    grad.addColorStop(0, `rgba(${red}, ${green}, ${blue}, 0.92)`);
    grad.addColorStop(0.55, `rgba(${red}, ${green}, ${blue}, 0.35)`);
    grad.addColorStop(1, `rgba(${red}, ${green}, ${blue}, 0)`);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);
  }
}

/**
 * Generates deterministic tileable noise texture RGBA pixels.
 */
export function generateNoiseRgba(
  width: number,
  height: number,
  options: {
    baseHex?: string;
    intensity?: number; // 5..120
    monochrome?: boolean;
    grainScale?: number; // 1..8
    seed?: number;
  } = {},
): Uint8ClampedArray {
  const [br, bg, bb] = hexToRgb(options.baseHex ?? "#18181B");
  const amp = Math.max(2, Math.min(125, options.intensity ?? 36)) * 2;
  const mono = options.monochrome ?? true;
  const scale = Math.max(1, Math.min(8, Math.round(options.grainScale ?? 1)));

  let state = (options.seed ?? 1337) >>> 0;
  const nextRand = () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296 - 0.5;
  };

  const out = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y += scale) {
    for (let x = 0; x < width; x += scale) {
      let nr: number;
      let ng: number;
      let nb: number;
      if (mono) {
        const d = nextRand() * amp;
        nr = clampByte(br + d);
        ng = clampByte(bg + d);
        nb = clampByte(bb + d);
      } else {
        nr = clampByte(br + nextRand() * amp);
        ng = clampByte(bg + nextRand() * amp);
        nb = clampByte(bb + nextRand() * amp);
      }
      const yEnd = Math.min(height, y + scale);
      const xEnd = Math.min(width, x + scale);
      for (let py = y; py < yEnd; py++) {
        for (let px = x; px < xEnd; px++) {
          const idx = (py * width + px) * 4;
          out[idx] = nr;
          out[idx + 1] = ng;
          out[idx + 2] = nb;
          out[idx + 3] = 255;
        }
      }
    }
  }
  return out;
}

/**
 * Renders geometric seamless patterns directly onto a Canvas 2D context.
 */
export function renderPatternToCanvas(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  options: {
    pattern: PatternKind;
    bgHex: string;
    fgHex: string;
    scale?: number; // tile size px
    strokeWidth?: number;
    opacity?: number;
  },
): void {
  const step = Math.max(10, Math.min(160, Math.round(options.scale ?? 32)));
  const stroke = Math.max(1, Math.min(20, options.strokeWidth ?? 2));
  const opacity = Math.max(0.05, Math.min(1, options.opacity ?? 0.55));
  const [fr, fg, fb] = hexToRgb(options.fgHex);
  const fgRgba = `rgba(${fr}, ${fg}, ${fb}, ${opacity})`;

  ctx.fillStyle = options.bgHex;
  ctx.fillRect(0, 0, width, height);
  ctx.fillStyle = fgRgba;
  ctx.strokeStyle = fgRgba;
  ctx.lineWidth = stroke;

  if (options.pattern === "dots") {
    const r = Math.max(1.5, stroke * 1.3);
    for (let y = step / 2; y < height + step; y += step) {
      for (let x = step / 2; x < width + step; x += step) {
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  } else if (options.pattern === "grid") {
    for (let x = 0; x <= width; x += step) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, height);
      ctx.stroke();
    }
    for (let y = 0; y <= height; y += step) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(width, y);
      ctx.stroke();
    }
  } else if (options.pattern === "stripes") {
    for (let x = 0; x < width; x += step * 2) {
      ctx.fillRect(x, 0, step, height);
    }
  } else if (options.pattern === "diagonal") {
    for (let i = -height; i < width + height; i += step) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i + height, height);
      ctx.stroke();
    }
  } else if (options.pattern === "checker") {
    for (let y = 0; y < height; y += step) {
      for (let x = 0; x < width; x += step) {
        if (((Math.floor(x / step) + Math.floor(y / step)) & 1) === 0) {
          ctx.fillRect(x, y, step, step);
        }
      }
    }
  } else if (options.pattern === "waves") {
    for (let y = step / 2; y < height + step; y += step) {
      ctx.beginPath();
      for (let x = 0; x <= width; x += 4) {
        const wy = y + Math.sin((x / step) * Math.PI) * (step * 0.25);
        if (x === 0) ctx.moveTo(x, wy);
        else ctx.lineTo(x, wy);
      }
      ctx.stroke();
    }
  } else if (options.pattern === "triangles") {
    for (let y = 0; y < height + step; y += step) {
      for (let x = 0; x < width + step; x += step) {
        ctx.beginPath();
        ctx.moveTo(x + step / 2, y);
        ctx.lineTo(x + step, y + step);
        ctx.lineTo(x, y + step);
        ctx.closePath();
        ctx.stroke();
      }
    }
  } else if (options.pattern === "hex") {
    const r = step * 0.55;
    const dx = r * 1.5;
    const dy = r * Math.sqrt(3);
    for (let col = -1; col * dx < width + step; col++) {
      for (let row = -1; row * dy < height + step; row++) {
        const cx = col * dx;
        const cy = row * dy + (col & 1 ? dy / 2 : 0);
        ctx.beginPath();
        for (let a = 0; a < 6; a++) {
          const ang = (Math.PI / 3) * a;
          const px = cx + r * Math.cos(ang);
          const py = cy + r * Math.sin(ang);
          if (a === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.stroke();
      }
    }
  }
}

export interface CssPatternOutput {
  cssCode: string;
  backgroundColor: string;
  backgroundImage: string;
  backgroundSize: string;
  backgroundPosition?: string;
}

/**
 * Generates copy-ready pure CSS background patterns with zero image assets.
 */
export function buildCssPattern(options: {
  pattern: "dots" | "grid" | "stripes" | "diagonal" | "checker" | "polka";
  bgHex: string;
  fgHex: string;
  size?: number;
  thickness?: number;
  opacity?: number;
}): CssPatternOutput {
  const size = Math.max(8, Math.min(120, Math.round(options.size ?? 24)));
  const thickness = Math.max(1, Math.min(24, Math.round(options.thickness ?? 2)));
  const opacity = Math.max(0.05, Math.min(1, options.opacity ?? 0.45));
  const [fr, fg, fb] = hexToRgb(options.fgHex);
  const color = `rgba(${fr}, ${fg}, ${fb}, ${opacity})`;

  let backgroundImage = "";
  let backgroundSize = `${size}px ${size}px`;
  let backgroundPosition: string | undefined;

  if (options.pattern === "dots") {
    backgroundImage = `radial-gradient(${color} ${thickness}px, transparent ${thickness}px)`;
  } else if (options.pattern === "polka") {
    backgroundImage = `radial-gradient(${color} ${thickness}px, transparent ${thickness}px), radial-gradient(${color} ${thickness}px, ${options.bgHex} ${thickness}px)`;
    backgroundPosition = `0 0, ${Math.round(size / 2)}px ${Math.round(size / 2)}px`;
  } else if (options.pattern === "grid") {
    backgroundImage = `linear-gradient(to right, ${color} ${thickness}px, transparent ${thickness}px), linear-gradient(to bottom, ${color} ${thickness}px, transparent ${thickness}px)`;
  } else if (options.pattern === "stripes") {
    backgroundImage = `repeating-linear-gradient(90deg, ${color}, ${color} ${thickness}px, transparent ${thickness}px, transparent ${size}px)`;
    backgroundSize = `${size}px ${size}px`;
  } else if (options.pattern === "diagonal") {
    backgroundImage = `repeating-linear-gradient(45deg, ${color}, ${color} ${thickness}px, transparent ${thickness}px, transparent ${size}px)`;
    backgroundSize = `${size * 2}px ${size * 2}px`;
  } else {
    // checker
    backgroundImage = `linear-gradient(45deg, ${color} 25%, transparent 25%), linear-gradient(-45deg, ${color} 25%, transparent 25%), linear-gradient(45deg, transparent 75%, ${color} 75%), linear-gradient(-45deg, transparent 75%, ${color} 75%)`;
    backgroundPosition = `0 0, 0 ${Math.round(size / 2)}px, ${Math.round(size / 2)}px -${Math.round(size / 2)}px, -${Math.round(size / 2)}px 0`;
  }

  const lines = [
    `.pattern-bg {`,
    `  background-color: ${options.bgHex};`,
    `  background-image: ${backgroundImage};`,
    `  background-size: ${backgroundSize};`,
    ...(backgroundPosition ? [`  background-position: ${backgroundPosition};`] : []),
    `}`,
  ];

  return {
    cssCode: lines.join("\n"),
    backgroundColor: options.bgHex,
    backgroundImage,
    backgroundSize,
    backgroundPosition,
  };
}
