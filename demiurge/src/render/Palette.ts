import {
  BASE_COLORS,
  HIGHLIGHT,
  INK,
  KINGDOM_COLORS,
  RAMP_CHROMA_FALLOFF,
  RAMP_LIGHTNESS_STEP,
  RAMP_LIGHT_HUE,
  RAMP_LIGHT_TURN,
  RAMP_SHADOW_HUE,
  RAMP_SHADOW_TURN,
  RAMP_STEPS,
  SHADOW,
  SHADOW_ALPHA,
  SNOWFALL,
  type RampId,
} from '../engine/config';

/** Packed pixel for a Uint32Array view of ImageData: 0xAABBGGRR (little-endian). */
export type Pixel = number;

export interface Oklch {
  /** Lightness 0..1, chroma, hue in degrees. */
  l: number;
  c: number;
  h: number;
}

type Rgb = [number, number, number];

const toLinear = (v: number): number => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
const toGamma = (v: number): number => (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055);

function parseHex(hex: string): Rgb {
  const n = Number.parseInt(hex.slice(1), 16);
  return [(n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

/** sRGB → OKLab → cylindrical form (Björn Ottosson, 2020). */
export function hexToOklch(hex: string): Oklch {
  const [r, g, b] = parseHex(hex).map(toLinear) as Rgb;
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  const a = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
  const bb = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  return {
    l: 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    c: Math.hypot(a, bb),
    h: ((Math.atan2(bb, a) * 180) / Math.PI + 360) % 360,
  };
}

function oklchToLinear({ l, c, h }: Oklch): Rgb {
  const angle = (h * Math.PI) / 180;
  const a = c * Math.cos(angle);
  const b = c * Math.sin(angle);
  const l3 = (l + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m3 = (l - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s3 = (l - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [
    4.0767416621 * l3 - 3.3077115913 * m3 + 0.2309699292 * s3,
    -1.2684380046 * l3 + 2.6097574011 * m3 - 0.3413193965 * s3,
    -0.0041960863 * l3 - 0.7034186147 * m3 + 1.707614701 * s3,
  ];
}

const GAMUT_EPSILON = 0.0005;
const inGamut = (rgb: Rgb): boolean =>
  rgb.every((v) => v >= -GAMUT_EPSILON && v <= 1 + GAMUT_EPSILON);

/** Lowers chroma until the color fits sRGB, keeping lightness and hue (bisection). */
export function oklchToHex(color: Oklch): string {
  let rgb = oklchToLinear(color);
  if (!inGamut(rgb)) {
    let low = 0;
    let high = color.c;
    for (let i = 0; i < 18; i++) {
      const c = (low + high) / 2;
      rgb = oklchToLinear({ ...color, c });
      if (inGamut(rgb)) low = c;
      else high = c;
    }
    rgb = oklchToLinear({ ...color, c: low });
  }
  const byte = (v: number): string =>
    Math.round(Math.min(1, Math.max(0, toGamma(Math.max(0, v)))) * 255)
      .toString(16)
      .padStart(2, '0');
  return `#${byte(rgb[0])}${byte(rgb[1])}${byte(rgb[2])}`;
}

export function hexToPixel(hex: string, alpha = 255): Pixel {
  const n = Number.parseInt(hex.slice(1), 16);
  return ((alpha << 24) | ((n & 255) << 16) | (n & 0xff00) | (n >> 16)) >>> 0;
}

/** Turns `hue` toward `target` by at most `degrees`, along the shorter way. */
function turnHue(hue: number, target: number, degrees: number): number {
  const delta = ((target - hue + 540) % 360) - 180;
  return (hue + Math.sign(delta) * Math.min(Math.abs(delta), degrees) + 360) % 360;
}

export interface Ramp {
  /** Dark → light; index 2 is the base color. */
  readonly hex: readonly string[];
  readonly pixels: Uint32Array;
}

const MIN_L = hexToOklch(INK).l;
const MAX_L = hexToOklch(HIGHLIGHT).l;
const MIDDLE = (RAMP_STEPS - 1) / 2;

/**
 * Hue-shifted ramp: shadows turn cool and highlights turn warm. This, not plain darkening,
 * is what makes pixel art look painted.
 */
export function buildRamp(baseHex: string): Ramp {
  const base = hexToOklch(baseHex);
  const hex: string[] = [];
  for (let i = 0; i < RAMP_STEPS; i++) {
    const k = i - MIDDLE;
    if (k === 0) {
      hex.push(baseHex);
      continue;
    }
    hex.push(
      oklchToHex({
        l: Math.min(MAX_L, Math.max(MIN_L, base.l + RAMP_LIGHTNESS_STEP * k)),
        c: base.c * (1 - RAMP_CHROMA_FALLOFF * Math.abs(k)),
        h:
          k < 0
            ? turnHue(base.h, RAMP_SHADOW_HUE, RAMP_SHADOW_TURN * -k)
            : turnHue(base.h, RAMP_LIGHT_HUE, RAMP_LIGHT_TURN * k),
      }),
    );
  }
  return { hex, pixels: Uint32Array.from(hex, (h) => hexToPixel(h)) };
}

const cache = new Map<RampId, Ramp>();

export function ramp(id: RampId): Ramp {
  let found = cache.get(id);
  if (!found) {
    found = buildRamp(BASE_COLORS[id]);
    cache.set(id, found);
  }
  return found;
}

/** Fallen snow. */
export const SNOW: Ramp = { hex: SNOWFALL, pixels: Uint32Array.from(SNOWFALL, (hex) => hexToPixel(hex)) };

const GOLDEN_ANGLE = 137.508;
const banners: Ramp[] = [];

/** Color `n` of the kingdoms: hues a golden angle apart, so any two are easy to tell from each other. */
export function kingdomRamp(n: number): Ramp {
  const { firstHue, chroma, lightness } = KINGDOM_COLORS;
  for (let k = banners.length; k <= n; k++) {
    const sway = (k * 0.618) % 1;
    banners.push(buildRamp(oklchToHex({
      l: lightness[0] + (lightness[1] - lightness[0]) * sway,
      c: chroma[0] + (chroma[1] - chroma[0]) * ((k * 0.381) % 1),
      h: (firstHue + k * GOLDEN_ANGLE) % 360,
    })));
  }
  return banners[n];
}

export const INK_PIXEL = hexToPixel(INK);
export const HIGHLIGHT_PIXEL = hexToPixel(HIGHLIGHT);
export const SHADOW_PIXEL = hexToPixel(SHADOW, Math.round(SHADOW_ALPHA * 255));
export const SHADOW_EDGE_PIXEL = hexToPixel(SHADOW, Math.round(SHADOW_ALPHA * 127));

/** Puts a pixel over another one; `under` is opaque. */
export function blendPixel(over: Pixel, under: Pixel): Pixel {
  const a = over >>> 24;
  if (a === 255) return over;
  const mix = (shift: number): number => {
    const u = (under >>> shift) & 255;
    return (u + ((((over >>> shift) & 255) - u) * a) / 255) & 255;
  };
  return ((255 << 24) | (mix(16) << 16) | (mix(8) << 8) | mix(0)) >>> 0;
}

/** Mixes two colors in OKLab, where halfway also looks halfway. */
export function mixHex(from: string, to: string, t: number): string {
  const a = hexToOklch(from);
  const b = hexToOklch(to);
  const rad = Math.PI / 180;
  const x = a.c * Math.cos(a.h * rad) * (1 - t) + b.c * Math.cos(b.h * rad) * t;
  const y = a.c * Math.sin(a.h * rad) * (1 - t) + b.c * Math.sin(b.h * rad) * t;
  return oklchToHex({ l: a.l + (b.l - a.l) * t, c: Math.hypot(x, y), h: (Math.atan2(y, x) / rad + 360) % 360 });
}

/** Every step of a ramp on its way to the same step of another one. */
export function mixRamp(from: Ramp, to: Ramp, t: number): Ramp {
  const hex = from.hex.map((color, k) => mixHex(color, to.hex[k], t));
  return { hex, pixels: Uint32Array.from(hex, (color) => hexToPixel(color)) };
}
