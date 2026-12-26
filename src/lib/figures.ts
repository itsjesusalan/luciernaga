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
  /** Strength of a heartbeat, for the figures that have one. */
  beat?: number;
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

type Tube = {
  /** Centers of the limb; the curve passes through all of them. */
  path: Vec[];
  /** Half width at each center, and how deep the limb is compared with its width. */
  width: number[];
  depth?: number;
  lines?: number;
  hoops?: number;
  tone?: number;
  /** A direction the limb never points to; keeps its skin from twisting. */
  side?: Vec;
};

/** Surface of a limb along a smooth path of changing thickness: `u` runs its length, `seat` goes around. */
function skinOf({ path, width, depth = 1, tone = 0, side = [0, 0, 1] }: Tube) {
  const last = path.length - 1;
  const blend = (get: (i: number) => number, u: number) => {
    const t = max(0, min(0.9999, u)) * last, i = Math.floor(t), f = t - i;
    const [a, b, c, d] = [get(max(0, i - 1)), get(i), get(min(last, i + 1)), get(min(last, i + 2))];
    return b + 0.5 * f * (c - a + f * (2 * a - 5 * b + 4 * c - d + f * (3 * (b - c) + d - a)));
  };
  const center = (u: number): Vec => [0, 1, 2].map((k) => blend((i) => path[i][k], u)) as Vec;
  const cross = (a: Vec, b: Vec): Vec => {
    const v: Vec = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
    const n = hypot(...v) || 1;
    return [v[0] / n, v[1] / n, v[2] / n];
  };
  return (u: number, seat: number, light: number): Sample => {
    const [p, a, b] = [center(u), center(max(0, u - 0.01)), center(min(1, u + 0.01))];
    const along: Vec = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    const across = cross(along, side), up = cross(across, along);
    const w = max(0.004, blend((i) => width[i], u));
    const c = cos(seat) * w, d = sin(seat) * w * depth;
    return [
      p[0] + across[0] * c + up[0] * d, p[1] + across[1] * c + up[1] * d, p[2] + across[2] * c + up[2] * d,
      tone + u * 0.3, light,
    ];
  };
}

/** Draws a limb with long threads plus hoops. */
function tube(limb: Tube): Strand[] {
  const { lines = 10, hoops = 12 } = limb;
  const place = skinOf(limb);
  return [
    ...range(lines, (i): Strand => ({ fuzz: 0.003, at: (u) => place(u, (i / lines) * TAU, 0.6) })),
    ...range(hoops, (i): Strand => ({ fuzz: 0.003, density: 0.8, at: (u) => place((i + 0.5) / hoops, u * TAU, 0.45) })),
  ];
}

const ring = (x: number, y: number, z: number, rx: number, ry: number, tone: number, density = 2): Strand => ({
  density, fuzz: 0.002, at: (u) => [x + cos(u * TAU) * rx, y + sin(u * TAU) * ry, z, tone, 0.95],
});

/** A hand that opens, rests, points, or makes a sign. */
const hand: Maker = (r) => {
  const curls = pick(r, [
    [0.06, 0.04, 0.06, 0.1], [0.3, 0.36, 0.42, 0.5], [0.05, 0.05, 1.25, 1.3], [0.04, 1.25, 1.3, 1.3], [0.05, 1.25, 1.25, 0.08],
  ]);
  const flip = r() < 0.5 ? -1 : 1;
  const spread = between(r, 0.1, 0.24);
  const strands = tube({
    path: [[0, -1.02, 0], [0, -0.72, 0], [-0.02, -0.42, 0], [-0.01, -0.08, 0.01], [0, 0.17, 0], [0, 0.25, 0]],
    width: [0.19, 0.18, 0.29, 0.36, 0.37, 0.3], depth: 0.42, lines: 18, hoops: 16,
  });
  const lengths = [0.62, 0.7, 0.65, 0.5];
  lengths.forEach((length, f) => {
    let [x, y, z] = [-0.27 + f * 0.18, 0.17 - abs(f - 1.3) * 0.035, 0];
    const path: Vec[] = [[x, y - 0.06, 0], [x, y, z]];
    const lean = (f - 1.4) * spread;
    let bend = curls[f] * 0.5;
    for (const part of [0.42, 0.32, 0.22, 0.04]) {
      const step = length * part;
      x += sin(lean) * cos(bend) * step;
      y += cos(lean) * cos(bend) * step;
      z += sin(bend) * step;
      path.push([x, y, z]);
      bend += curls[f] * 1.1;
    }
    strands.push(...tube({
      path, width: [0.075, 0.085, 0.078, 0.07, 0.05, 0.008], depth: 0.9, lines: 9, hoops: 13, tone: 0.3, side: [1, 0, 0],
    }));
  });
  const tuck = curls[2] > 1 ? 0.75 : 0;
  strands.push(...tube({
    path: [[-0.2, -0.45, 0.03], [-0.36, -0.24, 0.07], [-0.52 + tuck * 0.18, -0.05, 0.1 + tuck * 0.12], [-0.64 + tuck * 0.5, 0.12, 0.11 + tuck * 0.22], [-0.7 + tuck * 0.62, 0.2, 0.11 + tuck * 0.24]],
    width: [0.1, 0.11, 0.09, 0.07, 0.008], depth: 0.85, lines: 9, hoops: 13, tone: 0.3,
  }));
  // The lines of the palm.
  for (const [a, b, c] of [[0.02, 0.1, 0.05], [-0.12, 0.06, -0.02], [-0.2, -0.3, 0.12]]) {
    strands.push({ density: 1.5, at: (u) => [-0.27 + u * 0.52, a + (b - a) * u + c * sin(PI * u), 0.16, 0.75, 0.9] });
  }
  for (const strand of strands) {
    const at = strand.at;
    strand.at = (u) => { const p = at(u); p[0] *= flip; return p; };
  }
  return { strands, pose: [between(r, -0.35, -0.15), between(r, -0.3, 0.3)], motion: still(0, 0.012) };
};

/** An eye with a woven iris, lashes, and sometimes a raised brow. */
const eye: Maker = (r, h) => {
  const open = between(r, 0.42, 0.6);
  const tilt = between(r, -0.05, 0.12);
  const look = between(r, -0.18, 0.18);
  const iris = between(r, 0.34, 0.4), pupil = iris * between(r, 0.32, 0.5);
  const upper = (x: number) => open * pow(max(0, 1 - x * x), 0.72) + tilt * x;
  const lower = (x: number) => -open * 0.72 * pow(max(0, 1 - x * x), 0.85) + tilt * x;
  const bulge = (x: number, y: number) => 0.32 * sqrt(max(0, 1 - x * x * 0.9 - y * y * 0.6));
  const strands: Strand[] = [];
  const lid = (fold: number, light: number, top: boolean): Strand => ({
    density: fold ? 1 : 2.6, fuzz: 0.003,
    at(u) {
      const x = u * 2 - 1, y = top ? upper(x) + fold * (1 - x * x * 0.8) : lower(x) - fold * (1 - x * x);
      return [x * (1 + fold * 0.3), y, bulge(x, y) + 0.03, 0.1 + fold, light];
    },
  });
  for (const f of [0, 0.02, 0.1, 0.16]) strands.push(lid(f, f < 0.05 ? 1 : 0.5, true));
  for (const f of [0, 0.02, 0.09]) strands.push(lid(f, f < 0.05 ? 0.9 : 0.4, false));
  // Everything inside the eye hides behind the lids.
  const inside = (x: number, y: number, tone: number, light: number): Sample => {
    const cut = min(upper(x), max(lower(x), y));
    return [x, cut, bulge(x, cut), tone, light];
  };
  const fibers = 90 + round(h * 40);
  for (let i = 0; i < fibers; i++) {
    const a = (i / fibers) * TAU, own = r() * TAU, end = between(r, 0.86, 1);
    strands.push({
      density: 1.1, fuzz: 0.002,
      at(u) {
        const rad = pupil + (iris * end - pupil) * u, turn = a + 0.05 * sin(u * 7 + own);
        return inside(look + cos(turn) * rad, sin(turn) * rad + 0.02, 0.45 + u * 0.35, 0.45 + 0.5 * sin(PI * u));
      },
    });
  }
  for (const [rad, density] of [[pupil, 3], [pupil * 1.06, 2], [iris * 0.98, 2.4], [iris * 1.03, 2.4]]) {
    strands.push({ density, fuzz: 0.002, at: (u) => inside(look + cos(u * TAU) * rad, sin(u * TAU) * rad + 0.02, 0.85, 0.9) });
  }
  strands.push(ring(look + pupil * 0.55, pupil * 0.7, 0.36, 0.045, 0.055, 0.5, 5));
  const lashes = 26;
  for (let i = 0; i < lashes; i++) {
    const x = -0.92 + (i / (lashes - 1)) * 1.86, long = 0.13 + 0.13 * (0.5 + 0.5 * x) + r() * 0.04;
    strands.push({
      density: 1.4, fuzz: 0.002,
      at: (u) => [x + x * long * 0.9 * u, upper(x) + long * (u * 1.3 - u * u * 0.3), bulge(x, upper(x)) + 0.05 + u * 0.16, 0.12, 0.85 - u * 0.4],
    });
    if (i % 2) strands.push({
      density: 1, fuzz: 0.002,
      at: (u) => [x + x * 0.08 * u, lower(x) - 0.09 * u, bulge(x, lower(x)) + 0.03 + u * 0.05, 0.12, 0.6 - u * 0.3],
    });
  }
  if (r() < 0.65) {
    const arch = between(r, 0.12, 0.26);
    for (let i = 0; i < 70; i++) {
      const x = -0.95 + (i / 69) * 1.95, y = 0.82 + arch * (1 - (x - 0.25) ** 2) + (r() - 0.5) * 0.09 * (1.1 - x * 0.5);
      strands.push({ density: 0.9, fuzz: 0.002, at: (u) => [x + 0.13 * u, y + 0.05 * u, 0.2, 0.05, 0.7] });
    }
  }
  return { strands, pose: [between(r, -0.35, -0.2), between(r, -0.15, 0.15)], motion: still(0, 0.02) };
};

/** A nose in relief; once in a while it wears a mustache. */
const nose: Maker = (r) => {
  const bridge = between(r, 0.2, 0.42), tip = between(r, 0.28, 0.5), wings = between(r, 0.13, 0.22);
  const hump = between(r, -0.06, 0.14), wide = between(r, 0.26, 0.36), lift = between(r, -0.06, 0.08);
  const bump = (x: number, y: number, cx: number, cy: number, s: number, t = s) =>
    exp(-(((x - cx) / s) ** 2) - ((y - cy) / t) ** 2);
  const half = (y: number) => 0.1 + (wide + 0.13) / (1 + exp((y + 0.3) * 8)) + 0.12 * exp((y - 0.62) * 7);
  const relief = (x: number, y: number) => {
    const slope = 1 / (1 + exp((y - 0.75) * 5)), under = 1 / (1 + exp(-(y + 0.72 - lift) * 22));
    const ridge = (bridge * (0.55 + 0.45 * slope) + hump * bump(0, y, 0, 0.3, 0.25)) * exp(-((x / (0.13 + 0.1 * slope)) ** 2));
    return under * (ridge + tip * bump(x, y, 0, -0.5 + lift, 0.2, 0.26)
      + wings * 1.5 * (bump(x, y, wide, -0.58, 0.13, 0.16) + bump(x, y, -wide, -0.58, 0.13, 0.16)));
  };
  const at = (x: number, y: number, light: number): Sample => {
    const z = relief(x, y);
    return [x, y, z * 1.5, 0.1 + z * 0.9, light + z * 0.5];
  };
  const strands: Strand[] = [
    ...range(44, (i): Strand => {
      const y = 0.6 - (i / 43) * 1.4;
      return { fuzz: 0.002, at: (u) => at((u * 2 - 1) * half(y), y, 0.3) };
    }),
    ...range(15, (i): Strand => {
      const s = (i / 14) * 2 - 1;
      return { fuzz: 0.002, density: s === 0 || abs(s) === 1 ? 2 : 0.7, at: (u) => at(s * half(0.6 - u * 1.4), 0.6 - u * 1.4, 0.4) };
    }),
  ];
  for (const side of [-1, 1]) {
    for (const k of [1, 0.8, 0.55]) strands.push({
      density: 3, fuzz: 0.002,
      at: (u) => [side * (wide * 0.56 + cos(u * TAU) * 0.105 * k), -0.74 + lift + sin(u * TAU) * 0.05 * k, 0.3 + 0.1 * cos(u * TAU + side), 0.8, 0.95],
    });
    // The wing's crease, from the cheek around the nostril.
    strands.push({
      density: 3, fuzz: 0.002,
      at: (u) => [side * (wide + 0.02 + 0.15 * sin(u * PI * 0.95)), -0.36 - u * 0.4, 0.16, 0.7, 0.85],
    });
  }
  // Brows flow out of the bridge and lips close below: the face around it says "nose" at once.
  for (const side of [-1, 1]) for (let i = 0; i < 9; i++) strands.push({
    density: 1.3, fuzz: 0.003,
    at: (u) => [side * (0.17 + u * 0.62), 0.55 + 0.022 * i + 0.24 * sin(u * PI * 0.72) - 0.1 * u, 0.12 - 0.22 * u * u, 0.05, 0.85 - i * 0.05],
  });
  const wears = r() < 0.35;
  if (!wears) for (let i = 0; i < 9; i++) {
    const k = i / 8;
    strands.push({
      density: i === 4 ? 3 : 1.4, fuzz: 0.002,
      at(u) {
        const x = u * 2 - 1, fade = 1 - x * x;
        const top = 0.11 * pow(fade, 0.8) - 0.045 * exp(-((x / 0.13) ** 2)), low = -0.13 * pow(fade, 0.7);
        return [x * 0.42, -1.1 + (k < 0.5 ? top * (1 - k * 2) : low * (k * 2 - 1)), 0.24 * fade + 0.05 * sin(k * TAU) * fade, 0.9, i === 4 ? 1 : 0.6];
      },
    });
  }
  if (wears) {
    const curl = between(r, 0.1, 0.4);
    for (const side of [-1, 1]) for (let i = 0; i < 26; i++) {
      const k = i / 25;
      strands.push({
        density: 1.1, fuzz: 0.003,
        at: (u) => [
          side * (0.03 + u * (0.85 - 0.12 * k)), -0.93 - 0.17 * sin(PI * u) * k - 0.12 * u + curl * u ** 3 + (1 - u) * (0.07 - 0.1 * k),
          0.34 * (1 - u * u) + 0.05 * sin(k * PI), 0.95, 0.75,
        ],
      });
    }
  }
  return { strands, pose: [between(r, -0.3, -0.1), between(r, -0.12, 0.12)], motion: still(0, 0.012) };
};

/** Four old friends: long neck, tyrant, plates, and three horns. */
const dinosaur: Maker = (r) => {
  const strands: Strand[] = [];
  const kind = pick(r, ['longneck', 'tyrant', 'plates', 'horns'] as const);
  const flip = r() < 0.5 ? -1 : 1;
  const add = (t: Tube) => strands.push(...tube(t));
  const spike = (from: Vec, to: Vec, wide: number, tone = 0.8) =>
    add({ path: [from, [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2, (from[2] + to[2]) / 2], to], width: [wide, wide * 0.55, 0.004], lines: 6, hoops: 5, tone });
  const legs = (spots: [number, number][], ground: number, wide: number) => {
    for (const [x, y] of spots) for (const z of [-0.17, 0.17]) {
      const stride = (z > 0 ? 1 : -1) * (x > 0 ? 0.07 : -0.07);
      add({
        path: [[x, y, z], [x + stride * 0.4, (y + ground) / 2, z], [x + stride, ground + 0.05, z], [x + stride + 0.03, ground, z]],
        width: [wide * 1.4, wide, wide * 0.8, wide], lines: 9, hoops: 8, tone: 0.35,
      });
    }
  };
  const gaze = (x: number, y: number, z: number) => {
    for (const s of [-1, 1]) strands.push(ring(x, y, z * s, 0.026, 0.026, 0.7, 6));
  };
  const wag = between(r, -0.12, 0.25);
  if (kind === 'longneck') {
    const rise = between(r, -0.1, 0.18);
    add({
      path: [[-1.75, 0.02 + wag, 0.12], [-1.25, 0.06 + wag * 0.4, 0.05], [-0.75, 0.2, 0], [-0.3, 0.32, 0], [0.12, 0.32, 0], [0.48, 0.36, 0], [0.74, 0.66 + rise * 0.4, 0], [0.88, 1.02 + rise, 0], [1.02, 1.28 + rise, 0]],
      width: [0.008, 0.045, 0.14, 0.29, 0.31, 0.2, 0.105, 0.075, 0.065], depth: 0.85, lines: 16, hoops: 46,
    });
    add({ path: [[0.96, 1.28 + rise, 0], [1.1, 1.31 + rise, 0], [1.25, 1.25 + rise, 0], [1.33, 1.21 + rise, 0]], width: [0.05, 0.088, 0.06, 0.012], lines: 10, hoops: 8, tone: 0.3 });
    gaze(1.11, 1.34 + rise, 0.08);
    legs([[-0.32, 0.12], [0.3, 0.14]], -0.52, 0.1);
  } else if (kind === 'tyrant') {
    const roar = between(r, 0.06, 0.2);
    add({
      path: [[-1.55, 0.3 + wag, 0.1], [-1.1, 0.24 + wag * 0.4, 0.04], [-0.65, 0.22, 0], [-0.25, 0.25, 0], [0.08, 0.36, 0], [0.3, 0.6, 0], [0.42, 0.86, 0]],
      width: [0.008, 0.06, 0.14, 0.25, 0.25, 0.17, 0.15], depth: 0.8, lines: 16, hoops: 36,
    });
    add({ path: [[0.3, 0.92, 0], [0.52, 1.02, 0], [0.8, 0.98, 0], [1.02, 0.92, 0], [1.07, 0.89, 0]], width: [0.1, 0.16, 0.125, 0.09, 0.02], depth: 0.75, lines: 13, hoops: 14, tone: 0.3 });
    add({ path: [[0.42, 0.82, 0], [0.62, 0.8 - roar * 0.4, 0], [0.85, 0.78 - roar, 0], [0.98, 0.79 - roar, 0]], width: [0.06, 0.07, 0.055, 0.012], depth: 1.1, lines: 9, hoops: 10, tone: 0.3 });
    for (const z of [-0.07, 0.07]) {
      strands.push({ density: 2, fuzz: 0.002, at: (u) => [0.62 + u * 0.4, 0.875 - 0.055 * abs(sin(u * PI * 7)), z, 0.6, 1] });
      strands.push({ density: 2, fuzz: 0.002, at: (u) => [0.62 + u * 0.33, 0.85 - roar * (0.4 + u * 0.6) + 0.045 * abs(sin(u * PI * 6)), z, 0.6, 1] });
    }
    gaze(0.55, 1.09, 0.11);
    for (const z of [-0.17, 0.17]) {
      const s = z > 0 ? 0.16 : -0.1;
      add({ path: [[-0.22, 0.2, z], [-0.05 + s, -0.08, z], [-0.24 + s, -0.36, z], [-0.17 + s, -0.55, z], [0.08 + s, -0.58, z]], width: [0.2, 0.14, 0.065, 0.055, 0.03], depth: 0.7, lines: 10, hoops: 15, tone: 0.35 });
      add({ path: [[0.24, 0.42, z * 0.8], [0.36, 0.3, z], [0.47, 0.35, z], [0.52, 0.32, z]], width: [0.045, 0.034, 0.024, 0.006], lines: 6, hoops: 7, tone: 0.35 });
    }
  } else if (kind === 'plates') {
    const back: Vec[] = [[-1.5, 0.18 + wag, 0], [-1.05, 0.08 + wag * 0.4, 0], [-0.6, 0.24, 0], [-0.2, 0.4, 0], [0.2, 0.34, 0], [0.55, 0.12, 0], [0.82, 0, 0]];
    const wide = [0.012, 0.075, 0.2, 0.32, 0.3, 0.16, 0.09];
    add({ path: back, width: wide, depth: 0.75, lines: 16, hoops: 36 });
    add({ path: [[0.78, 0, 0], [0.92, 0.01, 0], [1.1, -0.05, 0], [1.16, -0.07, 0]], width: [0.075, 0.08, 0.05, 0.012], lines: 9, hoops: 8, tone: 0.3 });
    gaze(0.95, 0.04, 0.07);
    for (let i = 0; i < 11; i++) {
      const t = 0.12 + (i / 10) * 0.8, k = t * 6, a = Math.floor(k), f = k - a, z = i % 2 ? 0.06 : -0.06;
      const [p, q] = [back[a], back[min(6, a + 1)]];
      const x = p[0] + (q[0] - p[0]) * f, y = p[1] + (q[1] - p[1]) * f + (wide[a] + (wide[min(6, a + 1)] - wide[a]) * f) * 0.95;
      const tall = 0.1 + 0.27 * sin(PI * ((i + 0.6) / 11.2)), lean = (0.45 - t) * 0.35;
      for (const s of [1, 0.72, 0.45, 0.2]) strands.push({
        density: s === 1 ? 2.2 : 0.9, fuzz: 0.002,
        at(u) {
          const c = u * TAU, up = 0.5 - 0.5 * cos(c), side = sin(c) * (1 - up * 0.35);
          return [x + side * tall * 0.42 * s + lean * up * tall, y - 0.02 + (up * s + (1 - s) * 0.35) * tall * 1.15, z, 0.65 + s * 0.2, s === 1 ? 0.95 : 0.55];
        },
      });
    }
    for (const [x, z] of [[-1.42, 1], [-1.42, -1], [-1.27, 1], [-1.27, -1]]) spike([x, 0.14 + wag * 0.85, 0], [x - 0.14, 0.38 + wag, z * 0.16], 0.028);
    legs([[-0.38, 0.16], [0.36, 0.1]], -0.42, 0.09);
  } else {
    add({
      path: [[-1.3, -0.05 + wag * 0.6, 0.06], [-0.95, 0.04, 0.02], [-0.55, 0.2, 0], [-0.1, 0.28, 0], [0.3, 0.24, 0], [0.55, 0.24, 0]],
      width: [0.01, 0.08, 0.25, 0.34, 0.28, 0.17], depth: 0.8, lines: 16, hoops: 32,
    });
    add({ path: [[0.55, 0.26, 0], [0.78, 0.26, 0], [1.0, 0.14, 0], [1.16, 0.05, 0], [1.2, -0.03, 0]], width: [0.17, 0.18, 0.12, 0.07, 0.01], depth: 0.8, lines: 13, hoops: 14, tone: 0.3 });
    // The frill: a scalloped fan behind the head.
    for (const s of [1, 0.93, 0.78, 0.62, 0.46]) strands.push({
      density: s > 0.9 ? 2 : 1, fuzz: 0.002,
      at(u) {
        const a = -0.35 + u * (PI + 0.7), rad = 0.47 * s * (1 + (s > 0.9 ? 0.05 * abs(sin(a * 6)) : 0));
        return [0.6 - sin(a) * rad * 0.42, 0.34 + sin(a) * rad * 0.95, cos(a) * rad, 0.75, s > 0.9 ? 0.95 : 0.55];
      },
    });
    for (let i = 0; i < 19; i++) {
      const a = -0.35 + (i / 18) * (PI + 0.7);
      strands.push({ density: 0.9, fuzz: 0.002, at: (u) => [0.6 - sin(a) * 0.47 * 0.42 * (0.3 + 0.7 * u), 0.34 + sin(a) * 0.45 * (0.3 + 0.7 * u), cos(a) * 0.47 * (0.3 + 0.7 * u), 0.7, 0.5] });
    }
    for (const z of [-0.1, 0.1]) spike([0.8, 0.4, z], [1.24, 0.74, z * 1.7], 0.05);
    spike([1.06, 0.2, 0], [1.2, 0.36, 0], 0.035);
    gaze(0.87, 0.31, 0.13);
    legs([[-0.42, 0.08], [0.28, 0.06]], -0.42, 0.1);
  }
  for (const strand of strands) {
    const at = strand.at;
    strand.at = (u) => { const p = at(u); p[0] *= flip; return p; };
  }
  return { strands, pose: [between(r, -0.3, -0.1), between(r, -0.1, 0.1)], motion: still(0, 0.01) };
};

/** A duck afloat, with its ripples. */
const duck: Maker = (r) => {
  const strands: Strand[] = [];
  const add = (t: Tube) => strands.push(...tube(t));
  const flip = r() < 0.5 ? -1 : 1;
  const proud = between(r, -0.05, 0.14), plump = between(r, 0.9, 1.12);
  add({
    path: [[-1.0, 0.36, 0], [-0.82, 0.18, 0], [-0.5, 0.02, 0], [-0.05, -0.04, 0], [0.35, 0.02, 0], [0.58, 0.14, 0], [0.66, 0.22, 0]],
    width: [0.012, 0.12, 0.27 * plump, 0.36 * plump, 0.33 * plump, 0.2, 0.05], depth: 1, lines: 20, hoops: 26,
  });
  add({ path: [[0.36, 0.12, 0], [0.47, 0.36, 0], [0.5, 0.58 + proud, 0], [0.52, 0.7 + proud, 0]], width: [0.22, 0.15, 0.13, 0.15], lines: 14, hoops: 9, tone: 0.2 });
  add({ path: [[0.31, 0.8 + proud, 0], [0.4, 0.85 + proud, 0], [0.55, 0.87 + proud, 0], [0.7, 0.83 + proud, 0], [0.78, 0.8 + proud, 0]], width: [0.02, 0.16, 0.205, 0.15, 0.05], depth: 0.92, lines: 16, hoops: 13, tone: 0.35 });
  // A flat bill: thin from the side, wide from the front.
  add({ path: [[0.7, 0.8 + proud, 0], [0.86, 0.77 + proud, 0], [1.0, 0.765 + proud, 0], [1.08, 0.78 + proud, 0]], width: [0.055, 0.035, 0.03, 0.006], depth: 2.9, lines: 12, hoops: 8, tone: 0.7 });
  add({ path: [[0.7, 0.74 + proud, 0], [0.85, 0.715 + proud, 0], [0.98, 0.72 + proud, 0]], width: [0.035, 0.022, 0.005], depth: 3.2, lines: 8, hoops: 5, tone: 0.7 });
  for (const z of [-1, 1]) {
    for (const k of [0.03, 0.018, 0.007]) strands.push(ring(0.63, 0.92 + proud, 0.165 * z, k, k, 0.9, 6));
    // Folded wing: overlapping feathers that end in a point.
    for (let i = 0; i < 11; i++) {
      const k = i / 10;
      strands.push({
        density: 1.7, fuzz: 0.002,
        at(u) {
          const x = 0.24 - u * (0.98 - k * 0.42), y = 0.17 - k * 0.27 + 0.1 * sin(PI * u) * (0.6 - k) + u * u * (0.13 + k * 0.1);
          return [x, y, z * (0.345 * plump * sqrt(max(0.02, 1 - ((x + 0.02) / 0.95) ** 2)) + 0.03), 0.5 + k * 0.2, 0.85];
        },
      });
    }
  }
  for (const [size, light] of [[1.0, 0.7], [1.2, 0.5], [1.42, 0.3]]) strands.push({
    density: 1.3, fuzz: 0.006,
    at: (u) => [-0.05 + cos(u * TAU) * size, -0.2 + 0.012 * sin(u * TAU * 9), sin(u * TAU) * size * 0.62, 0.95, light],
  });
  for (const strand of strands) {
    const at = strand.at;
    strand.at = (u) => { const p = at(u); p[0] *= flip; return p; };
  }
  return { strands, pose: [between(r, -0.15, 0.05), between(r, -0.08, 0.08)], motion: still(0, 0.014) };
};

/** Crossed sticks over a puck, or a net with a puck inside. */
const hockey: Maker = (r) => {
  const strands: Strand[] = [];
  const puck = (x: number, y: number, z: number, size: number, tip: number) => {
    const [c, s] = [cos(tip), sin(tip)];
    const place = (a: number, rad: number, up: number, light: number): Sample => {
      const px = cos(a) * rad * size, pz = sin(a) * rad * size, py = up * size;
      return [x + px, y + py * c - pz * s, z + py * s + pz * c, 0.6 + rad * 0.2, light];
    };
    for (const up of [-0.2, -0.1, 0, 0.1, 0.2]) strands.push({ density: 2.2, fuzz: 0.002, at: (u) => place(u * TAU, 1, up, 0.9) });
    for (const rad of [0.8, 0.6, 0.4, 0.2]) for (const up of [-0.2, 0.2]) strands.push({ density: 1.5, fuzz: 0.002, at: (u) => place(u * TAU, rad, up, 0.6) });
    for (let i = 0; i < 36; i++) strands.push({ density: 1.5, fuzz: 0.002, at: (u) => place((i / 36) * TAU, 1, -0.2 + u * 0.4, 0.6) });
  };
  const stick = (side: number, z: number, lean: number) => {
    const [tx, ty, hx, hy] = [-0.72 - lean, 1.05, 0.5, -0.72];
    const put = (x: number, y: number, dz: number, tone: number, light: number): Sample => [side * x, y, z + dz, tone, light];
    const [lx, ly] = [hx - tx, hy - ty], n = hypot(lx, ly), [nx, ny] = [-ly / n, lx / n];
    const shaft = (u: number, seat: number, light: number): Sample => {
      const a = (seat + 0.125) * TAU, w = 0.045;
      return put(tx + lx * u + nx * cos(a) * w, ty + ly * u + ny * cos(a) * w, sin(a) * w * 0.8, 0.1 + u * 0.35, light);
    };
    for (let i = 0; i < 8; i++) strands.push({ density: 1.1, fuzz: 0.002, at: (u) => shaft(u, i / 8, 0.7) });
    // Grip tape at the top, wound close together.
    for (let i = 0; i < 34; i++) {
      const u0 = i < 16 ? i * 0.012 : 0.22 + (i - 16) * 0.042;
      strands.push({ density: i < 16 ? 1.6 : 0.8, fuzz: 0.002, at: (u) => shaft(u0, u, i < 16 ? 0.95 : 0.4) });
    }
    const blade = (u: number, v: number, light: number): Sample => {
      const tall = 0.115 * (1 - 0.35 * u ** 6);
      return put(hx - 0.02 + u * 0.5, hy - 0.02 - 0.05 * u + (v - 0.5) * 2 * tall, 0.1 * u * u, 0.55 + u * 0.2, light);
    };
    for (let i = 0; i < 7; i++) strands.push({ density: 1.5, fuzz: 0.002, at: (u) => blade(u, i / 6, i % 6 ? 0.5 : 1) });
    for (let i = 0; i <= 18; i++) strands.push({ density: 1.5, fuzz: 0.002, at: (u) => blade(i / 18, u, i % 18 ? 0.65 : 1) });
  };
  if (r() < 0.65) {
    const lean = between(r, -0.12, 0.12);
    stick(1, 0.06, lean);
    stick(-1, -0.06, lean);
    puck(0, -0.92 + between(r, 0, 0.1), 0.15, between(r, 0.21, 0.27), between(r, 0.2, 0.7));
  } else {
    const [w, t, deep] = [0.95, 0.72, 0.62];
    const bar = (path: Vec[]) => strands.push(...tube({ path, width: path.map(() => 0.032), lines: 7, hoops: 22, tone: 0.75, side: [0.3, 0.2, 1] }));
    bar([[-w, -0.55, 0], [-w, 0.1, 0], [-w, t - 0.05, 0]]);
    bar([[w, -0.55, 0], [w, 0.1, 0], [w, t - 0.05, 0]]);
    bar([[-w, t - 0.03, 0], [0, t, 0], [w, t - 0.03, 0]]);
    // The netting sags toward the back.
    const net = (a: number, v: number, light: number): Sample => {
      const x = (a * 2 - 1) * w, back = pow(1 - (a * 2 - 1) ** 6, 0.6);
      const y = t - v * (t + 0.55), z = -deep * back * (0.35 + 0.65 * min(1, v * 1.5)) - 0.05 * sin(PI * v) * back;
      return [x * (1 - 0.06 * back), y, z, 0.2 + v * 0.2, light];
    };
    for (let i = 0; i <= 26; i++) strands.push({ density: 0.9, fuzz: 0.002, at: (u) => net(i / 26 * 0.98 + 0.01, u, 0.5) });
    for (let i = 0; i <= 15; i++) strands.push({ density: 0.9, fuzz: 0.002, at: (u) => net(0.01 + u * 0.98, i / 15, i === 15 ? 0.9 : 0.5) });
    puck(between(r, -0.45, 0.45), between(r, -0.35, 0.2), 0.12, 0.17, between(r, 0.5, 1.3));
  }
  return { strands, pose: [between(r, -0.3, -0.05), between(r, -0.08, 0.08)], motion: still(0, 0.008) };
};

/** A human heart: ventricles, atria, great vessels, and coronary arteries. It beats. */
const heart: Maker = (r, h) => {
  const strands: Strand[] = [];
  const add = (t: Tube) => strands.push(...tube(t));
  const body: Tube = {
    path: [[-0.06, 0.36, 0], [-0.05, 0.22, 0.02], [0, -0.04, 0.03], [0.09, -0.34, 0.05], [0.22, -0.64, 0.07], [0.34, -0.86, 0.08], [0.39, -0.93, 0.08]],
    width: [0.2, 0.41, 0.52, 0.47, 0.31, 0.12, 0.01], depth: 0.82, lines: 26, hoops: 24, tone: 0,
  };
  add(body);
  const skin = skinOf({ ...body, width: body.width.map((w) => w * 1.03 + 0.008) });
  // Right atrium and the small left auricle.
  add({ path: [[-0.4, 0.44, 0.02], [-0.47, 0.25, 0.05], [-0.49, 0, 0.05], [-0.38, -0.22, 0.02]], width: [0.08, 0.19, 0.2, 0.05], lines: 13, hoops: 11, tone: 0.3 });
  add({ path: [[0.3, 0.36, 0.05], [0.43, 0.27, 0.12], [0.49, 0.12, 0.17], [0.46, 0.02, 0.19]], width: [0.07, 0.115, 0.09, 0.02], lines: 10, hoops: 9, tone: 0.3 });
  // Aorta: up, over, and behind, with the three branches of the arch.
  add({ path: [[-0.04, 0.22, 0.12], [-0.13, 0.55, 0.12], [-0.08, 0.88, 0.04], [0.12, 1.01, -0.06], [0.31, 0.86, -0.18], [0.35, 0.55, -0.27], [0.34, 0.2, -0.32]], width: [0.14, 0.15, 0.135, 0.13, 0.12, 0.11, 0.1], lines: 13, hoops: 30, tone: 0.5 });
  for (const [x, y, z, lean] of [[-0.05, 1.03, 0.02, -0.12], [0.1, 1.1, -0.05, 0], [0.23, 1.03, -0.12, 0.1]]) {
    add({ path: [[x, y, z], [x + lean * 0.5, y + 0.13, z], [x + lean, y + 0.27, z]], width: [0.055, 0.046, 0.044], lines: 8, hoops: 7, tone: 0.55 });
  }
  // Pulmonary trunk crosses in front and divides.
  add({ path: [[0.09, 0.12, 0.36], [0.13, 0.4, 0.33], [0.23, 0.62, 0.2], [0.46, 0.7, 0.02], [0.76, 0.72, -0.08]], width: [0.15, 0.14, 0.13, 0.105, 0.09], lines: 12, hoops: 22, tone: 0.75 });
  add({ path: [[0.1, 0.58, 0.02], [-0.2, 0.6, -0.1], [-0.5, 0.58, -0.14], [-0.78, 0.56, -0.12]], width: [0.1, 0.095, 0.085, 0.075], lines: 10, hoops: 15, tone: 0.75 });
  // Venae cavae.
  add({ path: [[-0.42, 1.08, -0.02], [-0.42, 0.75, -0.02], [-0.42, 0.4, 0]], width: [0.1, 0.105, 0.11], lines: 11, hoops: 15, tone: 0.35 });
  add({ path: [[-0.38, -0.15, -0.12], [-0.38, -0.45, -0.17], [-0.37, -0.72, -0.18]], width: [0.11, 0.1, 0.1], lines: 11, hoops: 11, tone: 0.35 });
  for (const y of [0.4, 0.22]) add({ path: [[0.45, y, -0.2], [0.65, y + 0.03, -0.24], [0.84, y + 0.05, -0.25]], width: [0.07, 0.06, 0.055], lines: 8, hoops: 7, tone: 0.65 });
  // Coronary arteries wander over the surface and fork as they go down.
  const vessel = (from: [number, number], to: [number, number], wave: number, light: number): ((u: number) => [number, number]) => {
    const own = r() * TAU;
    const way = (u: number): [number, number] => [
      from[0] + (to[0] - from[0]) * u, from[1] + (to[1] - from[1]) * u + wave * sin(u * 9 + own) * u,
    ];
    for (const shift of [-0.012, 0, 0.012]) strands.push({ density: 3.2, fuzz: 0.002, at: (u) => { const [a, b] = way(u); const p = skin(a, b + shift * (1 - u * 0.7), light); p[3] = 0.9; return p; } });
    return way;
  };
  const front = PI / 2;
  const trunks = [
    vessel([0.2, front + 0.5], [0.93, front + 0.25], 0.05, 1),
    vessel([0.16, front - 0.35], [0.62, front - 1.75], 0.06, 0.95),
    vessel([0.2, front + 0.65], [0.7, front + 1.75], 0.06, 0.9),
  ];
  const forks = 5 + round(h * 3);
  trunks.forEach((way, k) => {
    for (let i = 0; i < forks; i++) {
      const [a, b] = way(0.18 + (i / forks) * 0.7), turn = (k === 0 ? (i % 2 ? 1 : -1) : k === 1 ? 1 : -1) * between(r, 0.4, 0.85);
      vessel([a, b], [min(0.95, a + between(r, 0.14, 0.27)), b + turn], 0.05, 0.75);
    }
  });
  return { strands, pose: [between(r, -0.35, -0.2), between(r, -0.12, 0.12)], motion: { ...still(0, 0.004), beat: 0.075 } };
};

export const FIGURES = {
  flower, medusa, attractor, knot, harmonic, shell, galaxy, rings, current, butterfly,
  sweep, pod, pendulum, coral,
  hand, eye, nose, dinosaur, duck, hockey, heart,
} satisfies Record<string, Maker>;

export type Kind = keyof typeof FIGURES;
export const KINDS = Object.keys(FIGURES) as Kind[];
