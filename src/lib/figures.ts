/** The repertoire: every figure is a bundle of strands, so one form can flow into any other. */
export type Random = () => number;
export type Vec = [number, number, number];
/** Position plus tone (cyclic position on the color ramp) and luminance (0..1). */
export type Sample = [x: number, y: number, z: number, tone: number, light: number];

export interface Strand {
  at(u: number): Sample;
  /** Relative density: 1 spreads points evenly by length. */
  density?: number;
  /** Softness around the line, in cloud units. */
  fuzz?: number;
}

export interface Motion {
  /** Swell that travels along the strands. */
  pulse: number;
  /** Folding of both sides around the vertical axis, like wings. */
  flap: number;
  /** Continuous turn around the vertical axis. */
  spin: number;
}

export interface Figure {
  strands: Strand[];
  /** Resting pose: rotation around x, then around z. */
  pose: [number, number];
  motion: Motion;
}

type Maker = (r: Random, heat: number) => Figure;

const PI = Math.PI;
const TAU = PI * 2;
const { sin, cos, abs, sqrt, pow, exp, log, max, min, hypot, round } = Math;

const range = <T>(n: number, make: (i: number) => T): T[] => Array.from({ length: n }, (_, i) => make(i));
const between = (r: Random, a: number, b: number) => a + r() * (b - a);
const int = (r: Random, a: number, b: number) => a + Math.floor(r() * (b - a + 1));
const pick = <T>(r: Random, list: readonly T[]): T => list[Math.floor(r() * list.length)];
const still = (spin = 0, pulse = 0.012): Motion => ({ pulse, flap: 0, spin });

/** Nested whorls of veined petals that close toward the center, with stamens. */
const flower: Maker = (r, h) => {
  const petals = int(r, 6, 10);
  const whorls = 4 + round(h * 2);
  const curl = between(r, 0.1, 0.65);
  const cup = between(r, 0.1, 0.3);
  const point = between(r, 0.55, 1.1);
  const veins = 9;
  const strands: Strand[] = [];
  for (let w = 0; w < whorls; w++) {
    const k = w / (whorls - 1);
    const length = 1 - k * 0.5;
    const open = 1.3 - k * 1.0;
    const wide = (PI / petals) * (1.25 + k * 0.3) * length;
    for (let p = 0; p < petals; p++) {
      const a = ((p + w * 0.5) / petals) * TAU + w * 0.13;
      const [ca, sa] = [cos(a), sin(a)];
      for (let j = 0; j < veins; j++) {
        const v = (j / (veins - 1)) * 2 - 1;
        const rim = abs(v) === 1;
        strands.push({
          density: rim ? 1.5 : 0.8,
          at(u) {
            const lean = open + curl * u * u;
            const out = length * u * sin(lean) + 0.05;
            const side = v * wide * pow(max(0, sin(PI * pow(u, point))), 0.7) * 0.8;
            const y = length * u * cos(lean) + cup * v * v * sin(PI * u) + 0.03 * sin(u * 9 + p) * v;
            return [ca * out - sa * side, y, sa * out + ca * side, 0.28 + k * 0.35 + u * 0.3, rim ? 0.85 : 0.35 + u * 0.35];
          },
        });
      }
    }
  }
  const stamens = 14 + round(h * 12);
  for (let i = 0; i < stamens; i++) {
    const a = i * 2.39996;
    const lean = 0.12 + 0.45 * sqrt(i / stamens);
    strands.push({
      density: 1.4,
      at: (u) => [
        cos(a) * sin(lean) * u * 0.6, u * 0.62 * cos(lean) + 0.05, sin(a) * sin(lean) * u * 0.6,
        0.8, u > 0.9 ? 1 : 0.4,
      ],
    });
  }
  return { strands, pose: [between(r, 0.35, 0.8), between(r, -0.3, 0.3)], motion: still(0.16, 0.02) };
};

/** A ribbed bell, frilled arms, and trailing tentacles. */
const medusa: Maker = (r, h) => {
  const lobes = int(r, 6, 12);
  const dome = between(r, 0.65, 0.95);
  const drift = between(r, 0.08, 0.2);
  const phase = r() * TAU;
  const bell = (theta: number, a: number, size: number): Vec => {
    const rim = pow(theta / 1.85, 4);
    const rad = size * sin(theta) * (1 + rim * 0.1 * cos(a * lobes));
    return [cos(a) * rad, size * dome * cos(theta) - rim * 0.06 * cos(a * lobes), sin(a) * rad];
  };
  const strands: Strand[] = [];
  const ribs = lobes * 4;
  for (let i = 0; i < ribs; i++) {
    const a = (i / ribs) * TAU;
    strands.push({
      density: i % 4 ? 0.7 : 1.4,
      at: (u) => [...bell(0.04 + u * 1.81, a, 0.72), 0.55 + u * 0.3, i % 4 ? 0.4 : 0.8],
    });
  }
  for (const theta of [1.1, 1.5, 1.85]) {
    strands.push({ density: 1.8, at: (u) => [...bell(theta, u * TAU, 0.72), 0.85, 0.85] });
  }
  for (let i = 0; i < 18; i++) {
    const a = (i / 18) * TAU;
    strands.push({ at: (u) => [...bell(0.05 + u * 1.3, a, 0.42), 0.3, 0.75] });
  }
  const tentacles = lobes * 2 + round(h * 14);
  for (let i = 0; i < tentacles; i++) {
    const a = ((i + 0.5) / tentacles) * TAU;
    const long = between(r, 0.8, 1.7);
    const own = r() * 1.2;
    strands.push({
      density: 0.75,
      at(u) {
        const [x, y, z] = bell(1.85, a, 0.72);
        const taper = 1 - u * 0.35;
        const sway = u * drift;
        return [
          x * taper + sin(u * 7 + own + phase) * sway,
          y - u * long,
          z * taper + cos(u * 6 + own) * sway,
          0.85 + u * 0.45, 0.8 - u * 0.5,
        ];
      },
    });
  }
  const arms = int(r, 4, 6);
  for (let i = 0; i < arms; i++) {
    for (let j = 0; j < 5; j++) {
      const a = (i / arms) * TAU + phase;
      const v = j / 2 - 1;
      strands.push({
        density: 0.9,
        at(u) {
          const twist = a + u * 2.2 + v * 0.5;
          const rad = 0.1 + 0.1 * sin(PI * u) + v * 0.05 * sin(u * 26 + i);
          return [cos(twist) * rad, 0.25 - u * 1.25, sin(twist) * rad, 0.35 + u * 0.15, 0.75 - u * 0.3];
        },
      });
    }
  }
  return { strands, pose: [between(r, -0.35, 0.05), between(r, -0.4, 0.4)], motion: still(0.1, 0.055) };
};

type Flow = (x: number, y: number, z: number) => Vec;

/** Follows a flow from a starting point; the path is stored so it can be sampled smoothly. */
function trace(flow: Flow, from: Vec, dt: number, steps: number, skip = 0): Vec[] {
  let [x, y, z] = from;
  const path: Vec[] = [];
  for (let i = -skip; i < steps; i++) {
    const [ax, ay, az] = flow(x, y, z);
    const [bx, by, bz] = flow(x + ax * dt / 2, y + ay * dt / 2, z + az * dt / 2);
    x += bx * dt;
    y += by * dt;
    z += bz * dt;
    if (i >= 0) path.push([x, y, z]);
  }
  return path;
}

function along(path: Vec[], u: number): Vec {
  const t = max(0, min(0.99999, u)) * (path.length - 1);
  const i = Math.floor(t), f = t - i;
  const a = path[i], b = path[i + 1];
  return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f];
}

/** Chaotic orbits: the same rule never closes on itself. */
const attractor: Maker = (r, h) => {
  const kinds: { flow: Flow; dt: number; from: number; reach: number }[] = [
    (() => {
      const f = between(r, 0.08, 0.12);
      return {
        flow: ((x, y, z) => [
          (z - 0.7) * x - 3.5 * y, 3.5 * x + (z - 0.7) * y,
          0.6 + 0.95 * z - z ** 3 / 3 - (x * x + y * y) * (1 + 0.25 * z) + f * z * x ** 3,
        ]) as Flow, dt: 0.014, from: 0.1, reach: 1.6,
      };
    })(),
    (() => {
      const b = between(r, 0.17, 0.2);
      return {
        flow: ((x, y, z) => [sin(y) - b * x, sin(z) - b * y, sin(x) - b * z]) as Flow,
        dt: 0.09, from: 1, reach: 5,
      };
    })(),
    (() => {
      const a = between(r, 1.36, 1.46);
      return {
        flow: ((x, y, z) => [
          -a * x - 4 * y - 4 * z - y * y, -a * y - 4 * z - 4 * x - z * z, -a * z - 4 * x - 4 * y - x * x,
        ]) as Flow, dt: 0.006, from: 1, reach: 10,
      };
    })(),
    (() => {
      const rho = between(r, 32, 40);
      return {
        flow: ((x, y, z) => [10 * (y - x), x * (rho - z) - y, x * y - (8 / 3) * z]) as Flow,
        dt: 0.006, from: 1, reach: 40,
      };
    })(),
  ];
  const { flow, dt, from, reach } = pick(r, kinds);
  const strands = range(7 + round(h * 4), (i): Strand => {
    const start: Vec = [from * between(r, 0.4, 1.1), from * between(r, -0.5, 0.5), from * between(r, 0, 0.6)];
    const path = trace(flow, start, dt, 1900, 2200);
    return {
      fuzz: 0.003,
      at(u) {
        const [x, y, z] = along(path, u);
        // Tone follows the place in space, so neighboring orbits share color.
        return [x, z, y, 0.15 + (hypot(x, y) / reach) * 0.6 + i * 0.01, 0.35 + 0.45 * abs(sin(u * PI * 6 + i))];
      },
    };
  });
  return { strands, pose: [between(r, -0.4, 0.5), between(r, -0.6, 0.6)], motion: still(0.2, 0.01) };
};

/** A braided cable tied into a torus knot. */
const knot: Maker = (r, h) => {
  const simple = [[2, 3], [2, 5], [3, 4], [3, 2], [5, 2]];
  const intricate = [[3, 5], [3, 7], [4, 5], [2, 7], [5, 3]];
  const [p, q] = pick(r, h > 0.5 ? intricate : simple);
  const thick = between(r, 0.13, 0.22) * (h > 0.5 ? 0.8 : 1);
  const turns = int(r, 2, 6) * (r() < 0.5 ? -1 : 1);
  const inner = between(r, 0.36, 0.48);
  const count = 16 + round(h * 8);
  const strands = range(count, (i): Strand => {
    const seat = (i / count) * TAU;
    return {
      at(u) {
        const t = u * TAU, a = p * t, b = q * t;
        const twist = seat + turns * t;
        const beat = thick * (1 + 0.28 * sin(3 * t + seat));
        // Offsets live in the torus's own directions, so the cable closes seamlessly.
        const rad = 1 + (inner + beat * cos(twist)) * cos(b);
        const lift = (inner + beat * cos(twist)) * sin(b);
        const side = beat * sin(twist);
        return [
          cos(a) * rad - sin(a) * side, lift, sin(a) * rad + cos(a) * side,
          u + (i / count) * 0.15, 0.4 + 0.5 * pow(0.5 + 0.5 * cos(twist), 2),
        ];
      },
    };
  });
  return { strands, pose: [between(r, 0.7, 1.35), between(r, -0.4, 0.4)], motion: still(0.12, 0.02) };
};

/** A vibrating sphere drawn with parallels and meridians around a small nucleus. */
const harmonic: Maker = (r, h) => {
  const m = int(r, 2, 5) + round(h * 3);
  const n = int(r, 2, 4) + round(h);
  const lobes = between(r, 0.28, 0.5);
  const waves = between(r, 0.15, 0.35);
  const twist = between(r, -1.4, 1.4);
  const radius = (theta: number, a: number) => 0.7
    + lobes * pow(sin(theta), 2) * cos(m * (a + twist * cos(theta)))
    + waves * cos(2 * n * theta);
  const place = (theta: number, a: number, size: number): Sample => {
    const rad = radius(theta, a);
    return [
      size * rad * sin(theta) * cos(a), size * rad * cos(theta), size * rad * sin(theta) * sin(a),
      0.1 + rad * 0.55, 0.25 + 0.55 * min(1, rad),
    ];
  };
  const strands: Strand[] = [
    ...range(38, (i): Strand => ({ at: (u) => place(((i + 0.5) / 38) * PI, u * TAU, 1) })),
    ...range(m * 6, (i): Strand => ({
      density: i % 6 ? 0.5 : 1.3, at: (u) => place(0.02 + u * (PI - 0.04), (i / (m * 6)) * TAU, 1),
    })),
    ...range(16, (i): Strand => ({
      density: 1.2,
      at(u) {
        const [x, y, z] = place(((i + 0.5) / 16) * PI, u * TAU, 0.3);
        return [x, y, z, 0.85, 0.9];
      },
    })),
  ];
  return { strands, pose: [between(r, -0.5, 0.7), between(r, -0.6, 0.6)], motion: still(0.18, 0.025) };
};

/** A spiral shell: threads wind toward the apex, ribs mark its growth. */
const shell: Maker = (r, h) => {
  const seed = between(r, 0.03, 0.06);
  const turns = between(r, 2.6, 4.2);
  const tall = between(r, 0.2, 1.9);
  const oval = between(r, 0.8, 1.2);
  const flute = int(r, 5, 11);
  const ridge = between(r, 0.03, 0.1);
  const hand = r() < 0.5 ? -1 : 1;
  const place = (g: number, s: number, light: number): Sample => {
    const a = hand * TAU * turns * (log(g / seed) / log(1 / seed));
    const mouth = 0.5 * g * (1 + ridge * cos(flute * s));
    const rad = 0.52 * g + mouth * cos(s);
    return [
      cos(a) * rad, -tall * g + mouth * oval * sin(s), sin(a) * rad,
      0.1 + g * 0.5 + 0.1 * sin(s), light,
    ];
  };
  const threads = 22 + round(h * 10);
  const ribs = 60 + round(h * 30);
  const strands: Strand[] = [
    ...range(threads, (i): Strand => ({
      at: (u) => place(seed + (1 - seed) * u, (i / threads) * TAU, 0.4 + 0.35 * u),
    })),
    ...range(ribs, (i): Strand => {
      const g = seed * exp(log(1 / seed) * ((i + 1) / ribs));
      const last = i === ribs - 1;
      return { density: last ? 4 : i % 5 ? 0.45 : 1.3, at: (u) => place(g, u * TAU, last ? 1 : i % 5 ? 0.35 : 0.8) };
    }),
  ];
  return { strands, pose: [between(r, 0.1, 0.9), between(r, -0.7, 0.7)], motion: still(0.16, 0.015) };
};

/** Spiral arms around a warm bulge. */
const galaxy: Maker = (r, h) => {
  const arms = int(r, 2, 4) + round(h);
  const wind = between(r, 3.2, 5.4) * (r() < 0.5 ? -1 : 1);
  const warp = between(r, 0, 0.22);
  const phase = r() * TAU;
  const strands: Strand[] = [];
  const lanes = Math.floor(84 / arms);
  for (let i = 0; i < arms; i++) {
    for (let j = 0; j < lanes; j++) {
      const off = (r() + r() + r()) / 1.5 - 1;
      const from = between(r, 0.1, 0.35), to = between(r, 0.7, 1.12);
      const lift = (r() - 0.5) * 0.09;
      strands.push({
        density: 1.3 - abs(off),
        fuzz: 0.008 + abs(off) * 0.035,
        at(u) {
          const rad = from + (to - from) * u;
          const a = (i / arms) * TAU + wind * log(rad / 0.1) / 2.4 + off * 0.95;
          return [
            cos(a) * rad, lift * (1.2 - rad) + warp * rad * rad * sin(a + phase), sin(a) * rad,
            0.32 + rad * 0.42 + off * 0.08, 0.85 - abs(off) * 0.5 - u * 0.15,
          ];
        },
      });
    }
  }
  for (let i = 0; i < 26; i++) {
    const rad = 0.04 + 0.2 * pow(r(), 0.8), lean = (r() - 0.5) * 2, node = r() * TAU;
    strands.push({
      density: 1.5,
      fuzz: 0.012,
      at(u) {
        const a = u * TAU + node;
        return [cos(a) * rad, sin(u * TAU) * rad * lean * 0.7, sin(a) * rad, 0.24, 0.9];
      },
    });
  }
  return { strands, pose: [between(r, 0.15, 0.75), between(r, -0.45, 0.45)], motion: still(wind > 0 ? -0.35 : 0.35, 0.01) };
};

/** Hopf fibration: every ring is linked with every other ring. */
const rings: Maker = (r, h) => {
  const shells = 3 + round(h * 2);
  const cover = pick(r, [0.6, 0.75, 1]);
  const strands: Strand[] = [];
  for (let k = 0; k < shells; k++) {
    const eta = 0.3 + (k / (shells - 1)) * between(r, 0.5, 0.62);
    const count = 12 + k * 5 + round(h * 5);
    const from = k * 0.8;
    for (let i = 0; i < count; i++) {
      const shift = from + (i / count) * TAU * cover;
      strands.push({
        density: 1 / (0.7 + k * 0.35),
        at(u) {
          const t = u * TAU;
          const w = 1 / (1 - sin(eta) * sin(t));
          return [
            cos(eta) * cos(t + shift) * w, sin(eta) * cos(t) * w, cos(eta) * sin(t + shift) * w,
            k / shells + (i / count) * 0.28, 0.4 + 0.45 * (0.5 + 0.5 * sin(t)),
          ];
        },
      });
    }
  }
  return { strands, pose: [between(r, 0.2, 1.1), between(r, -0.6, 0.6)], motion: still(0.2, 0.015) };
};

/** Threads combed by a swirling current over nested spheres. */
const current: Maker = (r, h) => {
  const [a, b, c] = [between(r, 0.7, 1.3), between(r, 0.6, 1.2), between(r, 0.4, 1)];
  const k = between(r, 1.8, 3) + h;
  const phase = r() * TAU;
  // Only the part of the current that slides along the surface moves the thread.
  const flow: Flow = (x, y, z) => {
    const fx = a * sin(k * z + phase) + c * cos(k * y);
    const fy = b * sin(k * x) + a * cos(k * z + phase);
    const fz = c * sin(k * y) + b * cos(k * x);
    const lift = (fx * x + fy * y + fz * z) / (x * x + y * y + z * z);
    return [fx - x * lift, fy - y * lift, fz - z * lift];
  };
  const outer = 130 + round(h * 50), inner = 40;
  const strands = range(outer + inner, (i): Strand => {
    const core = i >= outer;
    const n = core ? inner : outer, j = core ? i - outer : i;
    const y = 1 - (2 * (j + 0.5)) / n, a0 = j * 2.39996, flat = sqrt(1 - y * y);
    const path = trace(flow, [cos(a0) * flat, y, sin(a0) * flat], 0.01, 70 + Math.floor(r() * 90));
    const size = core ? 0.42 : 1 + (r() - 0.5) * 0.12;
    return {
      fuzz: 0.003,
      density: core ? 1.6 : 1,
      at(u) {
        const [px, py, pz] = along(path, u);
        const rise = size * (1 + (core ? 0 : 0.1) * u * u);
        return [
          px * rise, py * rise, pz * rise,
          core ? 0.3 : 0.55 + 0.25 * py + u * 0.15, 0.2 + 0.7 * u,
        ];
      },
    };
  });
  return { strands, pose: [between(r, -0.5, 0.5), between(r, -0.5, 0.5)], motion: still(0.2, 0.03) };
};

/** Mirrored, veined wings that beat slowly. */
const butterfly: Maker = (r, h) => {
  const reach = between(r, 0.95, 1.15);
  const lower = between(r, 0.62, 0.85);
  const tail = between(r, 0, 0.4);
  const scallops = int(r, 4, 7);
  const hollow = between(r, 0.02, 0.06);
  const spot = between(r, 0.62, 0.78);
  const upperEdge = (q: number) => reach * pow(max(0, sin(PI * (0.06 + 0.88 * q))), 0.4)
    * (0.72 + 0.36 * q) * (1 - hollow * abs(sin(scallops * PI * q)));
  const lowerEdge = (q: number) => lower * pow(max(0, sin(PI * (0.08 + 0.86 * q))), 0.35)
    * (1 + tail * exp(-(((q - 0.3) / 0.09) ** 2))) * (1 - hollow * 1.6 * abs(sin(scallops * PI * q)));
  const wing = (side: number, top: boolean, q: number, s: number, light: number): Sample => {
    const a = top ? -0.02 + q * 1.12 : -1.32 + q * 1.22;
    const rad = (top ? upperEdge(q) : lowerEdge(q)) * s;
    return [
      side * (0.035 + cos(a) * rad), 0.06 + sin(a) * rad, (top ? 0.02 : -0.02) + 0.12 * s * s,
      (top ? 0.2 : 0.55) + s * 0.4, light,
    ];
  };
  const strands: Strand[] = [];
  const bands = [0.3, 0.42, 0.54, 0.66, 0.76, 0.84, 0.9, 0.95, 1];
  const veins = 13 + round(h * 8);
  for (const side of [-1, 1]) {
    for (const top of [true, false]) {
      for (const s of bands) {
        strands.push({ density: s > 0.88 ? 1.6 : 0.6, at: (u) => wing(side, top, u, s, s > 0.88 ? 0.85 : 0.4) });
      }
      for (let i = 0; i <= veins; i++) {
        strands.push({ density: 1.1, at: (u) => wing(side, top, i / veins, 0.06 + u * 0.94, 0.4 + u * 0.35) });
      }
      for (const size of [0.035, 0.065, 0.09]) {
        const [cx, cy, cz] = wing(side, top, top ? 0.62 : 0.55, spot, 1);
        strands.push({
          density: 2, at: (u) => [cx + cos(u * TAU) * size, cy + sin(u * TAU) * size, cz, size > 0.05 ? 0.95 : 0.35, 0.95],
        });
      }
    }
    strands.push({
      density: 2,
      at: (u) => [side * (0.01 + 0.24 * u * u), 0.2 + 0.42 * sin(u * 1.45), 0.05 + 0.1 * u, 0.1, u > 0.94 ? 1 : 0.6],
    });
  }
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * TAU;
    strands.push({
      density: 1.4,
      at(u) {
        const rad = 0.045 * pow(sin(PI * min(1, u * 0.97 + 0.02)), 0.5) * (1 + 0.25 * sin(u * 24));
        return [cos(a) * rad, 0.26 - u * 0.72, sin(a) * rad, 0.05, 0.8];
      },
    });
  }
  return { strands, pose: [between(r, -0.55, -0.2), between(r, -0.4, 0.4)], motion: { pulse: 0.008, flap: 0.5, spin: 0 } };
};

/** Superformula radius: one equation whose exponents range from stars to soft pebbles. */
const superRadius = (a: number, m: number, n1: number, n2: number, n3: number) =>
  min(2.2, pow(pow(abs(cos((m * a) / 4)), n2) + pow(abs(sin((m * a) / 4)), n3), -1 / n1));

/** A tube with an invented cross-section, swept along an invented closed curve. */
const sweep: Maker = (r, h) => {
  const laps = int(r, 1, 3);
  let folds = int(r, 2, 7);
  if (folds % laps === 0 && laps > 1) folds++;
  const [a1, a2, b1, b2] = [between(r, 0.1, 0.45), between(r, -0.2, 0.2), between(r, 0.15, 0.6), between(r, -0.25, 0.25)];
  const [f1, f2] = [r() * TAU, r() * TAU];
  const sides = int(r, 2, 6);
  const sharp = between(r, 0.6, 3);
  const twist = int(r, -5, 5);
  const beads = int(r, 0, 9);
  const swell = between(r, 0.1, 0.6);
  const thick = between(r, 0.12, 0.34) / sqrt(laps);
  const place = (u: number, seat: number, light: number): Sample => {
    const t = u * TAU, w = folds * t;
    const angle = laps * t;
    const rad = 1 + a1 * cos(w) + a2 * cos(2 * w + f1);
    const y = b1 * sin(w + f2) + b2 * sin(2 * w);
    const size = thick * (1 + swell * cos(beads * t)) * superRadius(seat, sides, sharp, 1.7, 1.7);
    const c = cos(seat + twist * t) * size, d = sin(seat + twist * t) * size;
    return [cos(angle) * (rad + c), y + d, sin(angle) * (rad + c), u + 0.12 * cos(seat), light];
  };
  const threads = 20 + round(h * 10), hoops = 70;
  return {
    strands: [
      ...range(threads, (i): Strand => ({ at: (u) => place(u, (i / threads) * TAU, 0.35 + 0.4 * (i % 2)) })),
      ...range(hoops, (i): Strand => ({ density: 0.5, at: (u) => place(i / hoops, u * TAU, 0.45) })),
    ],
    pose: [between(r, 0.3, 1.3), between(r, -0.6, 0.6)], motion: still(0.16, 0.02),
  };
};

/** Nested bodies grown from two superformulas, each layer turned a little further. */
const pod: Maker = (r, h) => {
  const [m1, m2] = [int(r, 2, 11), int(r, 1, 6)];
  const [p, q] = [between(r, 0.5, 4), between(r, 0.5, 3)];
  const [e1, e2] = [between(r, 0.6, 2.4), between(r, 0.6, 2.4)];
  const swirl = between(r, -1.6, 1.6);
  const layers = int(r, 2, 4);
  const shrink = between(r, 0.5, 0.72);
  const flat = between(r, 0.6, 1.4);
  const place = (theta: number, a: number, k: number): Sample => {
    const wide = superRadius(a, m1, p, e1, e2), high = superRadius(theta - PI / 2, m2, q, e2, e1);
    const size = pow(shrink, k), turn = a + swirl * cos(theta) + k * 0.5;
    const rad = wide * sin(theta) * high * size;
    return [cos(turn) * rad, flat * cos(theta) * high * size, sin(turn) * rad, 0.2 + k * 0.22 + wide * 0.2, 0.35 + k * 0.15];
  };
  const strands: Strand[] = [];
  for (let k = 0; k < layers; k++) {
    const lines = round((44 + h * 16) * pow(0.75, k));
    for (let i = 0; i < lines; i++) strands.push({ at: (u) => place(0.03 + u * (PI - 0.06), (i / lines) * TAU, k) });
    for (let i = 1; i < 14; i++) strands.push({ density: 0.7, at: (u) => place((i / 14) * PI, u * TAU, k) });
  }
  return { strands, pose: [between(r, -0.4, 0.9), between(r, -0.6, 0.6)], motion: still(0.18, 0.025) };
};

/** A harmonograph: pendulums that slowly fall out of step. */
const pendulum: Maker = (r, h) => {
  const [a, b, c] = [int(r, 1, 5), int(r, 1, 6), int(r, 1, 4)];
  const [d, e] = [int(r, 2, 9), int(r, 2, 9)];
  const [f1, f2, f3] = [r() * TAU, r() * TAU, r() * TAU];
  const minor = between(r, 0.1, 0.4);
  const slip = between(r, 0.5, 1.6);
  const calm = between(r, 0.2, 0.7);
  const count = 34 + round(h * 16);
  return {
    strands: range(count, (i): Strand => {
      const k = i / (count - 1), size = 1 - k * calm, late = k * slip;
      return {
        at(u) {
          const t = u * TAU;
          return [
            size * (sin(a * t + f1 + late) + minor * sin(d * t + late)),
            size * (sin(b * t + f2) + minor * cos(e * t - late)),
            size * (sin(c * t + f3 - late * 0.6) + minor * sin(d * t + f1)),
            0.15 + k * 0.65, 0.35 + 0.45 * (1 - k),
          ];
        },
      };
    }),
    pose: [between(r, -0.6, 0.6), between(r, -0.6, 0.6)], motion: still(0.18, 0.015),
  };
};

/** A coral that forks by its own rules. */
const coral: Maker = (r) => {
  const forks = int(r, 2, 3);
  const depth = forks === 3 ? 5 : 7;
  const spread = between(r, 0.35, 0.85);
  const decay = between(r, 0.7, 0.86);
  const roots = int(r, 1, 6);
  const curl = between(r, -1.2, 1.2);
  const fibers = 6;
  const strands: Strand[] = [];
  const unit = (v: Vec): Vec => {
    const n = hypot(...v) || 1;
    return [v[0] / n, v[1] / n, v[2] / n];
  };
  const grow = (from: Vec, dir: Vec, length: number, level: number) => {
    const side = unit([dir[1] - dir[2] + 0.01, dir[2] - dir[0], dir[0] - dir[1]]);
    const up: Vec = [
      dir[1] * side[2] - dir[2] * side[1], dir[2] * side[0] - dir[0] * side[2], dir[0] * side[1] - dir[1] * side[0],
    ];
    const bow = curl * length * 0.25;
    const at = (u: number): Vec => [0, 1, 2].map((k) => from[k] + dir[k] * length * u + side[k] * bow * u * u) as Vec;
    const thick = 0.13 * pow(0.74, level);
    for (let f = 0; f < fibers; f++) {
      const seat = (f / fibers) * TAU;
      strands.push({
        density: 0.8 + level * 0.08,
        fuzz: 0.008,
        at(u) {
          const p = at(u), c = cos(seat + u * 3) * thick, d = sin(seat + u * 3) * thick;
          return [
            p[0] + side[0] * c + up[0] * d, p[1] + side[1] * c + up[1] * d, p[2] + side[2] * c + up[2] * d,
            0.1 + ((level + u) / depth) * 0.75, level === depth - 1 && u > 0.85 ? 1 : 0.4 + (level / depth) * 0.4,
          ];
        },
      });
    }
    if (level + 1 >= depth) return;
    const tip = at(1), spin = r() * TAU;
    for (let i = 0; i < forks; i++) {
      const a = spin + (i / forks) * TAU, s = spread * between(r, 0.7, 1.25);
      grow(tip, unit([0, 1, 2].map((k) => dir[k] * cos(s) + (side[k] * cos(a) + up[k] * sin(a)) * sin(s)) as Vec),
        length * decay * between(r, 0.8, 1.1), level + 1);
    }
  };
  const trunks = roots > 3 ? roots : 1;
  for (let i = 0; i < trunks; i++) {
    const a = (i / trunks) * TAU;
    const dir: Vec = trunks === 1 ? [0, 1, 0] : unit([cos(a), between(r, -0.4, 0.9), sin(a)]);
    if (trunks === 1) grow([0, 0, 0], dir, 1, 0);
    else grow([0, 0, 0], dir, 1, forks === 3 ? 2 : 3);
  }
  return { strands, pose: [between(r, -0.2, 0.4), between(r, -0.3, 0.3)], motion: still(0.16, 0.02) };
};

export const FIGURES = {
  flower, medusa, attractor, knot, harmonic, shell, galaxy, rings, current, butterfly,
  sweep, pod, pendulum, coral,
} satisfies Record<string, Maker>;

export type Kind = keyof typeof FIGURES;
export const KINDS = Object.keys(FIGURES) as Kind[];
