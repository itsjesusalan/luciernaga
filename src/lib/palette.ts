import { oklch, type Rgb } from './color';
import type { Random } from './figures';

/** Colors of one form: a shadow that opens into light, with an optional spark of contrast. */
export interface Palette {
  hue: number;
  /** Hue distance traveled from shadow to light. */
  span: number;
  chroma: number;
  /** Hue of the spark, or null for a single-family palette. */
  spark: number | null;
}

/** Acid yellow-greens glare on black and turn muddy on white: hues inside this band are never used. */
const [ACID, CLEAR] = [84, 142];
const turn = (h: number) => ((h % 360) + 360) % 360;
const steer = (h: number) => {
  const t = turn(h);
  return t <= ACID || t >= CLEAR ? t : t < (ACID + CLEAR) / 2 ? ACID : CLEAR;
};

/** Invents a palette whose hue lands far from the previous one. */
export function paletteFrom(r: Random, last: number): Palette {
  const hue = steer(last + 95 + r() * 170);
  const kind = r();
  // Travels toward whichever side stays clear of the acid band.
  const toAcid = turn(ACID - hue), fromAcid = turn(hue - CLEAR);
  const way = toAcid < 95 ? -1 : fromAcid < 95 ? 1 : r() < 0.5 ? -1 : 1;
  // Nearly monochrome, neighboring hues, or neighbors plus a contrasting spark.
  if (kind < 0.12) return { hue, span: way * 20, chroma: 0.08 + r() * 0.03, spark: steer(hue + 180) };
  if (kind < 0.6) return { hue, span: way * (50 + r() * 45), chroma: 0.15 + r() * 0.05, spark: null };
  return { hue, span: way * (35 + r() * 40), chroma: 0.14 + r() * 0.05, spark: steer(hue - way * (130 + r() * 60)) };
}

/** Spreads a palette over the cyclic tone ramp: shadow, light, and back. */
export function rampOf({ hue, span, chroma, spark }: Palette, size: number, dark: boolean, shift = 0): Rgb[] {
  return Array.from({ length: size }, (_, i) => {
    const t = 1 - Math.abs((i / size) * 2 - 1);
    if (spark !== null && i >= size - 2) return dark ? oklch(0.8, 0.15, spark + shift) : oklch(0.55, 0.17, spark + shift);
    const light = dark ? 0.52 + 0.29 * t ** 1.1 : 0.3 + 0.36 * t;
    // Color is fullest in the middle; the lightest tones calm down instead of glaring.
    const strength = chroma * (0.85 + 0.4 * Math.sin(Math.PI * Math.min(1, t * 0.75 + 0.1)));
    return oklch(light, strength, hue + shift + span * t);
  });
}

/** Two calm tones for the sky, in the same family as the figure's shadow. */
export function skyOf({ hue, span }: Palette, dark: boolean): { glow: Rgb; edge: Rgb } {
  const near = turn(hue - Math.sign(span || 1) * 18);
  // Warm shadows look like mud when they are this dark, and so do olive ones, so they rest on indigo or plum.
  const warm = turn(near + 20);
  const night = warm < 165 ? 325 - (warm / 165) * 65 : near;
  return dark
    ? { glow: oklch(0.31, 0.056, night), edge: oklch(0.18, 0.036, night) }
    : { glow: oklch(0.982, 0.008, near), edge: oklch(0.915, 0.022, near) };
}
