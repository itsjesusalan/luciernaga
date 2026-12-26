import { FIGURES, type Figure, type Kind, type Random, type Sample, type Strand, type Vec } from './figures';

/**
 * Heredity: families are only raw material. Each form crosses up to three of them and then
 * bends the result with continuous mutations, so there is no closed list of figures.
 */
const TAU = Math.PI * 2;
const { sin, cos, hypot } = Math;
const between = (r: Random, a: number, b: number) => a + r() * (b - a);

/** Rescales a figure to the unit sphere so that two of them can be combined. */
function normalized({ strands }: Figure): Strand[] {
  const probe: Sample[] = [];
  for (const s of strands) for (const u of [0.05, 0.35, 0.65, 0.95]) probe.push(s.at(u));
  const middle = [0, 1, 2].map((k) => {
    const v = probe.map((p) => p[k]).sort((a, b) => a - b);
    return (v[Math.floor(v.length * 0.03)] + v[Math.floor(v.length * 0.97)]) / 2;
  });
  const far = probe.map((p) => hypot(p[0] - middle[0], p[1] - middle[1], p[2] - middle[2])).sort((a, b) => a - b);
  const reach = far[Math.floor(far.length * 0.97)] || 1;
  return strands.map((s) => ({
    ...s,
    fuzz: s.fuzz,
    at(u) {
      const [x, y, z, tone, light] = s.at(u);
      return [(x - middle[0]) / reach, (y - middle[1]) / reach, (z - middle[2]) / reach, tone, light];
    },
  }));
}

/** Threads begin as one parent and end as the other. */
function graft(r: Random, a: Strand[], b: Strand[]): Strand[] {
  const flip = r() < 0.5;
  const from = between(r, 0.1, 0.4), to = from + between(r, 0.3, 0.6);
  const depth = between(r, 0.35, 0.65);
  return a.map((s, i) => {
    const mate = b[Math.floor((i / a.length) * b.length)];
    return {
      density: s.density,
      fuzz: s.fuzz,
      at(u) {
        const t = Math.max(0, Math.min(1, ((flip ? 1 - u : u) - from) / (to - from)));
        const w = t * t * (3 - 2 * t) * depth;
        const p = s.at(u), q = mate.at(u);
        return [0, 1, 2, 3, 4].map((k) => p[k] + (q[k] - p[k]) * w) as Sample;
      },
    };
  });
}

/** One parent lives inside the other. */
function nest(r: Random, a: Strand[], b: Strand[]): Strand[] {
  const size = between(r, 0.38, 0.55), tilt = r() * TAU, tint = between(r, 0.3, 0.6);
  const [c, s] = [cos(tilt), sin(tilt)];
  return [...a, ...b.map((strand): Strand => ({
    ...strand,
    density: (strand.density ?? 1) * 0.5,
    at(u) {
      const [x, y, z, tone, light] = strand.at(u);
      return [x * size, (y * c - z * s) * size, (y * s + z * c) * size, tone + tint, light];
    },
  }))];
}

/** Copies strands into another place, size, and tone; `keep` thins them out evenly. */
function planted(strands: Strand[], size: number, move: Vec, tint: number, density: number, lean = 0, keep = Infinity): Strand[] {
  const every = Math.max(1, Math.ceil(strands.length / keep));
  const [c, s] = [cos(lean), sin(lean)];
  return strands.filter((_, i) => i % every === 0).map((strand) => ({
    ...strand,
    fuzz: (strand.fuzz ?? 0.005) * 0.7,
    density: (strand.density ?? 1) * density,
    at(u) {
      const [x, y, z, tone, light] = strand.at(u);
      return [(x * c - y * s) * size + move[0], (x * s + y * c) * size + move[1], z * size + move[2], tone + tint, light];
    },
  }));
}

/** A chimera: one parent above, the other growing from underneath. */
function stack(r: Random, a: Strand[], b: Strand[]): Strand[] {
  const share = between(r, 0.55, 0.72);
  return [
    ...planted(a, share, [0, 1 - share - 0.1, 0], 0, 1),
    ...planted(b, 1.2 - share, [0, share - 1.1, 0], between(r, 0.2, 0.5), 1, r() < 0.5 ? Math.PI : 0),
  ];
}

/** Small offspring of one parent circle the other. */
function court(r: Random, a: Strand[], b: Strand[]): Strand[] {
  const count = 3 + Math.floor(r() * 5);
  const size = between(r, 0.2, 0.3), far = between(r, 0.85, 1.05);
  const wave = between(r, 0, 0.35), turns = 1 + Math.floor(r() * 3), tint = between(r, 0.2, 0.5);
  const ring = Array.from({ length: count }, (_, i) => {
    const t = (i / count) * TAU;
    return planted(b, size, [cos(t) * far, sin(t * turns) * wave, sin(t) * far], tint, 0.7, 0, 260 / count);
  });
  return [...planted(a, 0.68, [0, 0, 0], 0, 0.9), ...ring.flat()];
}

const CROSSES = { graft, nest, stack, court };
export type Cross = keyof typeof CROSSES;

/** Families worth recognizing at a glance: they lead more often and are seldom bent. */
export const PORTRAITS: Kind[] = [
  'butterfly', 'medusa', 'hand', 'eye', 'nose', 'dinosaur', 'duck', 'hockey', 'heart',
  'galaxy', 'coral', 'current', 'pod',
];

/** Families that tangle or lose their face when grafted, so they combine in other ways. */
const LOOSE: Kind[] = [...PORTRAITS.filter((kind) => kind !== 'medusa' && kind !== 'pod'), 'attractor'];

/** Ways in which two families can combine. */
export function crossFor(r: Random, a: Kind, b: Kind, simple = false): Cross {
  const ways: Cross[] = [a, b].some((kind) => LOOSE.includes(kind))
    ? ['nest', 'stack', 'court']
    : ['graft', 'graft', 'nest', 'stack', 'court'];
  // Tiny satellites turn into specks on a small screen.
  const fit = simple ? ways.filter((way) => way !== 'court') : ways;
  return fit[Math.floor(r() * fit.length)];
}

type Warp = (p: Vec) => Vec;

const WARPS: ((r: Random) => Warp)[] = [
  // Twist around the vertical axis.
  (r) => {
    const k = between(r, 0.5, 1.7) * (r() < 0.5 ? -1 : 1);
    return ([x, y, z]) => [x * cos(k * y) - z * sin(k * y), y, x * sin(k * y) + z * cos(k * y)];
  },
  // Whirl: the outside lags behind the center.
  (r) => {
    const k = between(r, 0.5, 1.5) * (r() < 0.5 ? -1 : 1);
    return ([x, y, z]) => {
      const a = k * hypot(x, z);
      return [x * cos(a) - z * sin(a), y, x * sin(a) + z * cos(a)];
    };
  },
  // Ripples that run over the surface.
  (r) => {
    const [n, amp, f] = [between(r, 3, 8), between(r, 0.04, 0.11), r() * TAU];
    return ([x, y, z]) => {
      const w = 1 + amp * (sin(n * x + f) + sin(n * y - f) + sin(n * z));
      return [x * w, y * w, z * w];
    };
  },
  // Lobes pinched around the axis.
  (r) => {
    const [n, amp] = [2 + Math.floor(r() * 6), between(r, 0.12, 0.35)];
    return ([x, y, z]) => {
      const w = 1 + amp * cos(n * Math.atan2(z, x));
      return [x * w, y, z * w];
    };
  },
  // Hourglass or drop.
  (r) => {
    const [k, bias] = [between(r, 0.35, 0.8), between(r, -0.6, 0.6)];
    return ([x, y, z]) => {
      const w = 1 - k + k * Math.min(1.6, (y - bias) ** 2 * 1.4 + 0.25);
      return [x * w, y * 1.1, z * w];
    };
  },
  // Bends like a stem in the wind.
  (r) => {
    const k = between(r, 0.3, 0.7), a = r() * TAU;
    return ([x, y, z]) => [x + cos(a) * k * (y * y - 0.3), y, z + sin(a) * k * (y * y - 0.3)];
  },
];

/** Builds the strands that a lineage and a seed describe. */
export function express(parents: Kind[], crosses: Cross[], r: Random, heat: number): Figure {
  const [first, ...others] = parents.map((kind) => FIGURES[kind](r, heat));
  let strands = normalized(first);
  let motion = first.motion;
  others.forEach((other, i) => {
    strands = CROSSES[crosses[i]](r, strands, normalized(other));
    // Combined forms no longer share one pair of wings.
    motion = { ...motion, flap: motion.flap * 0.3 };
    if (i + 1 < others.length) strands = normalized({ strands, pose: first.pose, motion });
  });
  // Portraits stay true to life; abstract families enjoy being bent.
  const portrait = parents.some((kind) => PORTRAITS.includes(kind));
  const amount = r() < (portrait ? 0.92 : 0.25) ? 0 : portrait || r() < 0.7 ? 1 : 2;
  const warps = Array.from({ length: amount }, () => WARPS[Math.floor(r() * WARPS.length)](r));
  if (warps.length) {
    strands = strands.map((s) => ({
      ...s,
      at(u) {
        const [x, y, z, tone, light] = s.at(u);
        const p = warps.reduce<Vec>((v, warp) => warp(v), [x, y, z]);
        return [p[0], p[1], p[2], tone, light];
      },
    }));
  }
  return { strands, pose: first.pose, motion };
}
