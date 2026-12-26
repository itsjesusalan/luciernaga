import { KINDS, type Kind, type Motion, type Random } from './figures';
import { PORTRAITS, crossFor, express, type Cross } from './genome';

/** A point in space; tone is a 0..1 position on the color ramp, weight its luminance, flow its place along the strand. */
export type Point = [x: number, y: number, z: number, tone: number, weight: number, flow: number];

/** Most points any device draws; slower ones ask for fewer. */
export const COUNT = 16000;
/** Numbers stored per point, in the order of `Point`. */
export const STRIDE = 6;
const TAU = Math.PI * 2;

export interface Field {
  /** Points packed as plain numbers, quick to read and free to hand between threads. */
  points: Float32Array;
  motion: Motion;
  /** Sparse edges that draw each strand as a fine thread. */
  links: Uint16Array;
}

/** Recipe for a field: its lineage, the seed of its proportions and mutations, and how intricate it is. */
export interface Blueprint {
  parents: Kind[];
  /** How each further parent joins the first. */
  crosses: Cross[];
  seed: string;
  heat: number;
}

/** Pseudo-random generator: the same seed always produces the same sequence. */
export function makeRandom(seed: string): Random {
  let h = 2166136261;
  for (const char of seed) h = Math.imul(h ^ char.codePointAt(0)!, 16777619);
  return () => {
    h = (h + 0x6d2b79f5) | 0;
    let t = Math.imul(h ^ (h >>> 15), 1 | h);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const normal = (r: Random) => Math.sqrt(-2 * Math.log(r() + 1e-9)) * Math.cos(TAU * r());
const clamp01 = (v: number) => Math.max(0, Math.min(1, v));

/**
 * Chooses a lineage from the seed; families in `avoid` never lead it, so the change is visible.
 * With a `mother`, the new form is her child: she stays recognizable inside it.
 * Small screens ask for `simple` lineages, which read well at a glance.
 */
export function blueprintFrom(seed: string, heat = 0, avoid: readonly string[] = [], mother?: Kind, simple = false): Blueprint {
  const r = makeRandom(seed + '|lineage');
  const choose = (list: Kind[]) => list[Math.floor(r() * list.length)];
  // Recognizable figures lead more often than abstract ones, and stay alone more often too.
  const free = KINDS.filter((k) => !avoid.includes(k));
  const portraits = free.filter((k) => PORTRAITS.includes(k)), others = free.filter((k) => !PORTRAITS.includes(k));
  const first = choose(r() < 0.65 && portraits.length || !others.length ? portraits : others);
  const portrait = PORTRAITS.includes(first);
  const parents = [first];
  if (r() < (portrait ? 0.4 : simple ? 0.55 : 0.88)) parents.push(mother && mother !== first ? mother : choose(KINDS.filter((k) => k !== first)));
  if (!simple && !portrait && parents.length > 1 && r() < 0.2) parents.push(choose(KINDS.filter((k) => !parents.includes(k))));
  const crosses = parents.slice(1).map((kind) => crossFor(r, first, kind, simple));
  return { parents, crosses, seed, heat: clamp01(heat) };
}

/** Keeps the lineage while the new seed reshapes its proportions. */
export function reshape(base: Blueprint, seed: string, heat: number): Blueprint {
  return { parents: base.parents, crosses: base.crosses, seed, heat: clamp01(heat) };
}

/** Centers a figure and scales it to the unit sphere, ignoring the farthest stray points. */
function fit(points: Point[]) {
  const every = points.filter((_, i) => i % 8 === 0);
  const center = [0, 1, 2].map((axis) => {
    const sorted = every.map((p) => p[axis]).sort((a, b) => a - b);
    return (sorted[Math.floor(sorted.length * 0.02)] + sorted[Math.floor(sorted.length * 0.98)]) / 2;
  });
  const reach = every
    .map((p) => Math.hypot(p[0] - center[0], p[1] - center[1], p[2] - center[2]))
    .sort((a, b) => a - b)[Math.floor(every.length * 0.98)] || 1;
  for (const p of points) {
    for (let axis = 0; axis < 3; axis++) p[axis] = (p[axis] - center[axis]) / reach;
  }
}

function pack(points: Point[]): Float32Array {
  const flat = new Float32Array(points.length * STRIDE);
  points.forEach((p, i) => flat.set(p, i * STRIDE));
  return flat;
}

/** Turns a recipe into points laid along the figure's strands, wrapped in thin stardust. */
export function fieldFromBlueprint({ parents, crosses, seed, heat }: Blueprint, amount = COUNT): Field {
  const r = makeRandom(seed + '|' + parents.join('+'));
  const { strands, pose, motion } = express(parents, crosses, r, heat);
  const hue = (r() - 0.5) * 0.5;
  const grain = makeRandom('sampling');

  // Longer strands receive more points, so density stays even across the figure.
  const shares = strands.map(({ at, density = 1 }) => {
    let length = 0;
    let [x, y, z] = at(0);
    for (let i = 1; i <= 24; i++) {
      const [a, b, c] = at(i / 24);
      length += Math.hypot(a - x, b - y, c - z);
      [x, y, z] = [a, b, c];
    }
    return length * density;
  });
  const total = shares.reduce((a, b) => a + b, 0);
  const body = Math.floor(amount * 0.94);
  const points: Point[] = [];
  const softness: number[] = [];
  const links: number[] = [];
  let sum = 0;
  // With fewer points, threads join closer neighbors: the lines are what makes a figure recognizable.
  const reach = amount > 12000 ? 4 : amount > 9000 ? 3 : amount > 6000 ? 2 : 1;
  strands.forEach(({ at, fuzz = 0.005 }, index) => {
    const start = points.length;
    sum += shares[index];
    const count = Math.round((sum / total) * body) - start;
    for (let i = 0; i < count; i++) {
      const u = (i + 0.5 + (grain() - 0.5) * 0.7) / count;
      const [x, y, z, tone, light] = at(u);
      const star = grain() > 0.991 ? 0.4 : 0;
      points.push([x, y, z, (((tone + hue) % 1) + 1) % 1, light + star, u]);
      softness.push(fuzz);
      if (i % reach === 0 && i + 1 < count) links.push(start + i, start + Math.min(i + reach, count - 1));
    }
  });
  fit(points);

  const [cx, sx, cz, sz] = [Math.cos(pose[0]), Math.sin(pose[0]), Math.cos(pose[1]), Math.sin(pose[1])];
  points.forEach((p, i) => {
    const soft = softness[i];
    const x = p[0] + normal(grain) * soft;
    const y = p[1] + normal(grain) * soft;
    const z = p[2] + normal(grain) * soft;
    const [y1, z1] = [y * cx - z * sx, y * sx + z * cx];
    p[0] = x * cz - y1 * sz;
    p[1] = x * sz + y1 * cz;
    p[2] = z1;
  });

  // Half the dust clings to the figure; the rest floats around it and gives depth.
  const solid = points.length;
  while (points.length < amount) {
    const from = points[Math.floor(grain() * solid)];
    const loose = grain() < 0.5;
    const drift = loose ? 0 : 0.07;
    const [a, h, far] = [grain() * TAU, grain() * 2 - 1, 0.7 + grain() * 0.9];
    const flat = Math.sqrt(1 - h * h);
    points.push([
      loose ? Math.cos(a) * flat * far : from[0] + normal(grain) * drift,
      loose ? h * far : from[1] + normal(grain) * drift,
      loose ? Math.sin(a) * flat * far : from[2] + normal(grain) * drift,
      from[3], 0.08 + grain() * 0.25, grain(),
    ]);
  }
  return { points: pack(points), motion, links: Uint16Array.from(links) };
}

/** Distributes points over letters. Sizes are in pixels; `scale` maps them to cloud units. */
export function lettersFrom(text: string, width: number, height: number, scale: number, font: string, amount = COUNT): Float32Array {
  const canvas = document.createElement('canvas');
  canvas.width = Math.ceil(width);
  canvas.height = Math.ceil(height);
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  const wrap = (size: number) => {
    ctx.font = `500 ${size}px ${font}`;
    const lines: string[] = [];
    for (const word of text.split(/\s+/)) {
      const joined = lines.length ? `${lines.at(-1)} ${word}` : word;
      if (lines.length && ctx.measureText(joined).width <= width) lines[lines.length - 1] = joined;
      else lines.push(word);
    }
    return lines;
  };
  let size = Math.min(150, height * 0.5);
  let lines = wrap(size);
  while (size > 18 && (lines.length * size * 1.05 > height || lines.some((l) => ctx.measureText(l).width > width))) {
    size -= 4;
    lines = wrap(size);
  }
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  lines.forEach((line, i) => ctx.fillText(line, width / 2, height / 2 + (i - (lines.length - 1) / 2) * size * 1.05));

  const { data } = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const ink: number[] = [];
  for (let i = 3; i < data.length; i += 4) if (data[i] > 128) ink.push((i - 3) / 4);
  if (!ink.length) return fieldFromBlueprint(blueprintFrom(text), amount).points;
  return pack(Array.from({ length: amount }, (): Point => {
    const k = ink[Math.floor(Math.random() * ink.length)];
    const x = (k % canvas.width) + Math.random() - width / 2;
    const y = Math.floor(k / canvas.width) + Math.random() - height / 2;
    const v = Math.random();
    return [x / scale, -y / scale, 0, v < 0.08 ? 0.92 : v * 0.2, 0.6 + Math.random() * 0.4, 0.5];
  }));
}
