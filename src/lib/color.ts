export type Rgb = [number, number, number];

/** Reads a #rgb or #rrggbb CSS custom property as RGB. */
export function hexToRgb(value: string, fallback: Rgb): Rgb {
  let hex = value.trim().replace('#', '');
  if (/^[0-9a-f]{3}$/i.test(hex)) hex = hex.replace(/(.)/g, '$1$1');
  if (!/^[0-9a-f]{6}$/i.test(hex)) return fallback;
  return [parseInt(hex.slice(0, 2), 16), parseInt(hex.slice(2, 4), 16), parseInt(hex.slice(4, 6), 16)];
}

/** OKLCH to RGB: equal lightness steps look equal in every hue. Chroma shrinks until the color fits the screen. */
export function oklch(l: number, chroma: number, hue: number): Rgb {
  const h = (hue * Math.PI) / 180;
  for (let c = chroma; ; c -= 0.01) {
    const a = Math.max(0, c) * Math.cos(h), b = Math.max(0, c) * Math.sin(h);
    const x = (l + 0.3963377774 * a + 0.2158037573 * b) ** 3;
    const y = (l - 0.1055613458 * a - 0.0638541728 * b) ** 3;
    const z = (l - 0.0894841775 * a - 1.291485548 * b) ** 3;
    const linear = [
      4.0767416621 * x - 3.3077115913 * y + 0.2309699292 * z,
      -1.2684380046 * x + 2.6097574011 * y - 0.3413193965 * z,
      -0.0041960863 * x - 0.7034186147 * y + 1.707614701 * z,
    ];
    if (c <= 0 || linear.every((v) => v >= -0.001 && v <= 1.001)) {
      return linear.map((v) => {
        const w = Math.max(0, Math.min(1, v));
        return Math.round(255 * (w <= 0.0031308 ? 12.92 * w : 1.055 * w ** (1 / 2.4) - 0.055));
      }) as Rgb;
    }
  }
}

export function mix(a: Rgb, b: Rgb, amount: number): Rgb {
  return [0, 1, 2].map((i) => Math.round(a[i] + (b[i] - a[i]) * amount)) as Rgb;
}

export function cssRgb([r, g, b]: Rgb): string {
  return `rgb(${r},${g},${b})`;
}
