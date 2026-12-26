import {
  COUNT, blueprintFrom, reshape, fieldFromBlueprint, lettersFrom, makeRandom,
  type Blueprint, type Field, type Point,
} from './shapes';
import { watchHand } from './hand';
import { painterFor, type Scene } from './paint';
import { cssRgb, hexToRgb, mix, type Rgb } from './color';
import { paletteFrom, rampOf, skyOf, type Palette } from './palette';

const INK: Rgb = [237, 236, 232];
const BACKGROUND: Rgb = [14, 18, 23];
const PALETTE = 12;
const MUTATE = 16_000; // ms at rest before the figure drifts into another
const RECENT = 6; // families that may not lead again yet

export interface Cloud {
  /** Points travel toward the shape produced by this seed. */
  form(seed: string): void;
  /** Points arrange themselves to spell text. */
  write(title: string): void;
  /** Changes the cloud presence from 0 to 1. */
  fade(value: number): void;
  /** Live response while typing: colors, size, and intricacy follow the input. */
  type(value: string, strokes?: number, corrections?: number): void;
  /** Restores the initial shape and theme colors, even mid-title. */
  reset(): void;
}

/** The diary's mass (layers and total grain) sets how intricate the cloud rests. */
function textureLevel(source: unknown): number {
  const rows = Array.isArray(source) ? source : [source];
  let mass = 0;
  for (const row of rows) {
    const r = row as Record<string, unknown>;
    mass += String(r.grain ?? '').length + String(r.phase ?? '').length;
  }
  return Math.min(1, (mass / 18000) * 0.8 + (rows.length / 8) * 0.2);
}

/** Families and color seen lately, kept between visits so a refresh never opens with the same ones. */
const memory = {
  hue(): number {
    try { return Number(localStorage.getItem('luciernaga-hue') ?? Math.random() * 360) || 0; } catch { return Math.random() * 360; }
  },
  read(): string[] {
    try {
      const list: unknown = JSON.parse(localStorage.getItem('luciernaga') ?? '[]');
      return Array.isArray(list) ? list.filter((k) => typeof k === 'string').slice(-RECENT) : [];
    } catch { return []; }
  },
  write(list: string[], hue: number) {
    try {
      localStorage.setItem('luciernaga', JSON.stringify(list));
      localStorage.setItem('luciernaga-hue', String(Math.round(hue)));
    } catch { /* private mode */ }
  },
};

export function createCloud(canvas: HTMLCanvasElement, source: unknown): Cloud {
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  // The texture plus a fresh session nonce: every visit breathes its own cloud.
  // Each visit opens with its own figure.
  const root = JSON.stringify(source) + '|' + Math.random().toString(36).slice(2);
  const baseHeat = textureLevel(source);
  let recent = memory.read();
  let palette: Palette = { hue: memory.hue(), span: 0, chroma: 0, spark: null };
  /** A new lineage that no recent figure led. */
  const renew = (seed: string, level: number, mother?: Blueprint): Blueprint => {
    const next = blueprintFrom(root + '|' + seed, level, recent, mother?.parents[0]);
    recent = [...recent, next.parents[0]].slice(-RECENT);
    palette = paletteFrom(makeRandom(root + '|' + seed + '|color'), palette.hue);
    memory.write(recent, palette.hue);
    return next;
  };
  let baseBlueprint = renew('', baseHeat);
  let basePalette = palette;
  let blueprint: Blueprint = baseBlueprint;
  let field: Field = fieldFromBlueprint(baseBlueprint);
  let target: Point[] = field.points;
  let title = '';
  let typed = '';
  const current = field.points.map(([x, y, z]) => [x * 2, y * 2, z * 2]);
  const speed = current.map(() => 0.035 + Math.random() * 0.06);
  const scene: Scene = {
    count: COUNT,
    x: new Float32Array(COUNT), y: new Float32Array(COUNT),
    size: new Float32Array(COUNT), alpha: new Float32Array(COUNT),
    shade: new Uint8Array(COUNT), star: new Uint8Array(COUNT),
    tailX: new Float32Array(COUNT), tailY: new Float32Array(COUNT),
    links: [], linkAlpha: new Float32Array(COUNT), palette: [], additive: true,
  };
  let placed = false; // false until there is a previous frame to draw trails from
  // Points touched by the hand drift on their own until the figure calls them back.
  const drifting = new Float32Array(COUNT * 3);
  const loose = new Float32Array(COUNT);
  // Grain sizes are stable across shapes: crisp fine dust with occasional stars.
  const grains = (() => {
    const r = makeRandom('grains');
    return Float32Array.from({ length: COUNT }, () => {
      const v = r();
      return 0.6 + v * v * 0.75 + (v > 0.99 ? 1.1 : 0);
    });
  })();
  let ink = INK;
  let dark = true;
  const paletteNow: Rgb[] = rampOf(palette, PALETTE, true);
  let paletteTarget: Rgb[] = rampOf(palette, PALETTE, true);
  let colorReady = false;
  let spread = 1, targetSpread = 1;
  let dotScale = 1, targetDot = 1;
  let spin = 1, targetSpin = 1;
  let energy = 0, heat = baseHeat, targetHeat = baseHeat;
  let scatter = 0, lastCorrections = 0;
  let width = 0, height = 0, scale = 1, dpr = 1;
  let yaw = 0, pitch = 0.25, phase = 0;
  let presence = 1, targetPresence = 1;
  let pointer = [0, 0];
  let restless = 0, generation = 0;
  let lastTime = 0, queued = false;

  const queue = () => {
    if (queued) return;
    queued = true;
    requestAnimationFrame(frame);
  };
  const hand = watchHand(queue);
  const painter = painterFor(canvas, queue);
  const paintSky = () => {
    const { glow, edge } = skyOf(palette, dark);
    document.documentElement.style.setProperty('--luz', cssRgb(glow));
    document.documentElement.style.setProperty('--cielo', cssRgb(edge));
  };
  const applyMood = (value: string, level: number) => {
    const r = makeRandom(root + '|' + value);
    paintSky();
    // Each keystroke leans the palette a little; a new form brings its own.
    paletteTarget = rampOf(palette, PALETTE, dark, (r() - 0.5) * (14 + level * 16));
    targetSpread = 0.9 + r() * 0.16 + level * 0.1;
    targetDot = 0.92 + r() * (0.16 + level * 0.16);
    targetSpin = 0.7 + r() * (0.5 + level * 0.6);
    energy = 1;
  };
  const resetMood = () => {
    paintSky();
    paletteTarget = rampOf(palette, PALETTE, dark);
    // Titles are written in ink with just a breath of the current color.
    if (title) paletteTarget = paletteTarget.map((c) => mix(ink, c, 0.3));
    targetSpread = 1;
    targetDot = 1;
    targetSpin = 1;
    energy = 0;
  };
  /** Longer, more varied input and corrections make the field more intricate. */
  const levelOf = (value: string, strokes: number, corrections: number) => {
    if (!value) return 0;
    const length = Math.min(1, value.length / 42);
    const variety = Math.min(1, new Set([...value]).size / 18);
    const edits = Math.min(1, (strokes + corrections * 2) / 60);
    return Math.min(1, length * 0.55 + variety * 0.25 + edits * 0.25);
  };
  const readColors = () => {
    const style = getComputedStyle(document.documentElement);
    ink = hexToRgb(style.getPropertyValue('--punto'), INK);
    const background = hexToRgb(style.getPropertyValue('--fondo'), BACKGROUND);
    dark = background[0] + background[1] + background[2] < 384;
    if (typed) applyMood(typed, targetHeat);
    else resetMood();
    if (!colorReady) {
      paletteTarget.forEach((c, i) => (paletteNow[i] = [...c] as Rgb));
      colorReady = true;
    }
    queue();
  };
  const layout = () => {
    const font = getComputedStyle(document.documentElement).getPropertyValue('--serif');
    target = lettersFrom(title, Math.min(width * 0.86, 1100), height * 0.6, scale, font);
  };
  const measure = () => {
    const d = Math.min(devicePixelRatio || 1, 2);
    dpr = d;
    width = innerWidth;
    height = innerHeight;
    scale = Math.min(width * 0.4, height * 0.39);
    painter.resize(width, height, dpr);
    placed = false;
    if (title) layout();
    queue();
  };

  /** Left alone, the figure keeps evolving. */
  const drift = () => {
    baseBlueprint = blueprint = renew('drift' + ++generation, baseHeat, blueprint);
    field = fieldFromBlueprint(blueprint);
    target = field.points;
    basePalette = palette;
    resetMood();
  };

  function frame(time: number) {
    queued = false;
    const still = reducedMotion.matches;
    const busy = still || title || typed || hand.held || targetPresence < 1;
    if (busy || !restless) restless = time;
    else if (time - restless > MUTATE) {
      restless = time;
      drift();
    }
    const step = Math.min(3, (time - lastTime) / 16.7 || 1);
    lastTime = time;
    const ease = (v: number) => (still ? 1 : 1 - Math.pow(1 - v, step));

    spread += (targetSpread - spread) * ease(0.08);
    dotScale += (targetDot - dotScale) * ease(0.08);
    spin += (targetSpin - spin) * ease(0.08);
    energy += (0 - energy) * ease(0.06);
    heat += (targetHeat - heat) * ease(0.08);
    scatter += (0 - scatter) * ease(0.05);
    for (let k = 0; k < paletteNow.length; k++) {
      for (let c = 0; c < 3; c++) paletteNow[k][c] += (paletteTarget[k][c] - paletteNow[k][c]) * ease(0.08);
    }

    // When writing, face the cloud forward so the text is readable.
    phase += still ? 0 : 0.003 * step * spin * (1 + energy * (1.2 + heat));
    const targetYaw = title ? pointer[0] * 0.08 : Math.sin(phase) * 1.1 + pointer[0] * 0.25;
    const targetPitch = title ? pointer[1] * 0.06 : 0.3 + pointer[1] * 0.18;
    yaw += (targetYaw - yaw) * ease(0.05);
    pitch += (targetPitch - pitch) * ease(0.05);
    presence += (targetPresence - presence) * ease(0.04);

    hand.settle(step, !!title);
    const [ya, pa] = [yaw + hand.yaw, pitch + hand.pitch];
    const [cy, sy, cp, sp] = [Math.cos(ya), Math.sin(ya), Math.cos(pa), Math.sin(pa)];
    const [cr, sr] = [Math.cos(hand.roll), Math.sin(hand.roll)];
    // The hand blows points away like dust; a press bursts them outward.
    const reach = Math.min(width, height) * (0.17 + hand.burst * 0.13);
    const gust = still ? 0 : (hand.force * (hand.held ? 0.6 : 1) + hand.burst * 1.6) * step;
    const speedNow = Math.hypot(hand.vx, hand.vy) || 1;
    const lead = Math.min(1, speedNow / 14) / speedNow;
    const air = Math.pow(0.955, step);
    const dot = (width > 700 ? 1.15 : 0.95) * dotScale * (1 + energy * 0.25);
    const ripple = still ? 0 : energy * (0.5 + heat * 0.6) + scatter * 0.5;
    const wobble = still ? 0 : energy * (0.04 + heat * 0.05) + scatter * 0.05;
    const burst = still ? 0 : 1 + energy * (0.08 + heat * 0.16) + scatter * 0.25;
    const size = title ? 1 : spread;
    const isText = !!title;
    const clock = still ? 0 : time * 0.00035;
    const { motion } = field;
    const turn = still || isText ? 0 : clock * motion.spin;
    const [ct, st] = [Math.cos(turn), Math.sin(turn)];
    const flap = still ? 0 : motion.flap * (0.6 + 0.8 * Math.sin(time * 0.0016));

    const strength = presence;
    const memory = Math.pow(0.6, step);
    for (let i = 0; i < COUNT; i++) {
      const p = current[i], to = target[i], v = ease(Math.min(1, speed[i] + energy * 0.14)) * (1 - loose[i]) ** 3;
      let dx = to[0] * size * burst, dy = to[1] * size * burst, dz = to[2] * size * burst;
      if (!isText) {
        if (flap) dz += Math.abs(dx) * flap;
        const swell = still ? 1 : 1 + motion.pulse * Math.sin(time * 0.0013 - to[5] * Math.PI * 2);
        const rx = dx * ct - dz * st;
        dz = (dx * st + dz * ct) * swell;
        dx = rx * swell;
        dy *= swell;
        // Undulation travels along each strand instead of jittering point by point.
        if (wobble) {
          const wave = Math.sin(time * 0.0012 - to[5] * Math.PI * 2 + phase);
          const breathe = 1 + wobble * wave * 0.7;
          dx *= breathe;
          dy *= breathe;
          dz *= breathe;
        }
        if (ripple) {
          const wave = Math.sin(time * 0.0025 - to[5] * Math.PI * 4) * ripple * 0.07;
          dx *= 1 + wave;
          dy *= 1 + wave;
          dz *= 1 + wave;
        }
      }
      p[0] += (dx - p[0]) * v;
      p[1] += (dy - p[1]) * v;
      p[2] += (dz - p[2]) * v;
      if (gust > 0.02) {
        const away = scene.x[i] - hand.x, down = scene.y[i] - hand.y;
        const gap = Math.hypot(away, down);
        if (gap < reach) {
          // Uneven kicks: some points barely stir and others fly far.
          const luck = Math.random();
          const kick = (1 - gap / reach) * gust * 0.011 * (0.25 + luck * luck * 2.2);
          const mx = kick * ((away / (gap || 1)) * 0.7 + hand.vx * lead + Math.random() - 0.5);
          const my = -kick * ((down / (gap || 1)) * 0.7 + hand.vy * lead + Math.random() - 0.5);
          const mz = kick * (Math.random() - 0.5) * 1.6;
          // Back from the screen to the figure's own axes.
          const ax = mx * cr - my * sr, ay = mx * sr + my * cr;
          drifting[i * 3] += ax * cy + ay * sy * sp - mz * sy * cp;
          drifting[i * 3 + 1] += ay * cp + mz * sp;
          drifting[i * 3 + 2] += ax * sy - ay * cy * sp + mz * cy * cp;
          loose[i] = Math.min(isText ? 0.6 : 1, loose[i] + kick * 60);
        }
      }
      if (loose[i] > 0.004) {
        p[0] += drifting[i * 3] * step;
        p[1] += drifting[i * 3 + 1] * step;
        p[2] += drifting[i * 3 + 2] * step;
        for (let k = i * 3; k < i * 3 + 3; k++) drifting[k] *= air;
        // Each point returns in its own time, so the form gathers grain by grain.
        loose[i] *= 1 - (0.006 + speed[i] * 0.16) * step;
      } else if (loose[i]) {
        loose[i] = 0;
        drifting.fill(0, i * 3, i * 3 + 3);
      }
      const x0 = p[0] * cy + p[2] * sy;
      const depth = p[2] * cy - p[0] * sy;
      const y0 = p[1] * cp - depth * sp;
      const x = x0 * cr + y0 * sr, y = y0 * cr - x0 * sr;
      const z = depth * cp + p[1] * sp;
      const lens = 4.2 / Math.max(1, 4.2 - z);
      const near = isText ? 1 : Math.max(0, Math.min(1, (z + 1.15) * 0.52));
      const sx = width / 2 + x * scale * lens, sy2 = height / 2 - y * scale * lens;
      // Trails follow the average speed of the last moments, so they last the same at any frame rate.
      const [dx2, dy2] = placed && !still ? [(sx - scene.x[i]) / step, (sy2 - scene.y[i]) / step] : [0, 0];
      const stretch = Math.min(1, 14 / (Math.hypot(dx2, dy2) || 1)) * 3.2;
      scene.tailX[i] = scene.tailX[i] * memory + dx2 * stretch * (1 - memory);
      scene.tailY[i] = scene.tailY[i] * memory + dy2 * stretch * (1 - memory);
      scene.x[i] = sx;
      scene.y[i] = sy2;
      scene.size[i] = Math.max(0.7, dot * grains[i] * (0.55 + to[4] * 0.45) * Math.min(lens, 1.7) * 1.35);
      scene.alpha[i] = strength * (0.28 + 0.72 * near ** 0.8);
      scene.shade[i] = Math.max(0, Math.min(PALETTE - 1, Math.floor(to[3] * PALETTE)));
      scene.star[i] = !isText && to[4] > 1 && near > 0.4 ? 1 : 0;
    }
    placed = true;
    scene.links = isText ? [] : field.links;
    const thread = presence * (0.42 + energy * 0.08 + heat * 0.05);
    scene.links.forEach(([a, b], i) => {
      // Threads thin out as their ends scatter or stretch, instead of snapping.
      const far = Math.hypot(scene.x[a] - scene.x[b], scene.y[a] - scene.y[b]) / (scale * 0.22);
      const calm = Math.max(0, 1 - (loose[a] + loose[b]) * 1.4) * Math.max(0, 1 - far);
      scene.linkAlpha[i] = thread * calm * calm;
    });
    scene.palette = paletteNow;
    // Behind the revealed text the glow turns off to keep it readable.
    scene.additive = dark && !isText && targetPresence > 0.5;
    painter.draw(scene);
    if (!still && !document.hidden) queue();
  }

  addEventListener('resize', measure);
  addEventListener('pointermove', (e) => {
    if (e.pointerType === 'mouse') pointer = [(e.clientX / width) * 2 - 1, (e.clientY / height) * 2 - 1];
  });
  document.addEventListener('visibilitychange', queue);
  matchMedia('(prefers-color-scheme: light)').addEventListener('change', readColors);
  readColors();
  measure();

  return {
    form(next) {
      title = '';
      // A pause settles the input into a different lineage.
      blueprint = renew(next, targetHeat, blueprint);
      field = fieldFromBlueprint(blueprint);
      target = field.points;
      if (typed) applyMood(typed, targetHeat);
      else resetMood();
      queue();
    },
    write(next) {
      title = next;
      typed = '';
      targetHeat = 0;
      resetMood();
      layout();
      // Everything adrift comes back at once to spell the title.
      loose.fill(0);
      drifting.fill(0);
      queue();
    },
    fade(value) { targetPresence = value; queue(); },
    reset() {
      title = '';
      typed = '';
      targetHeat = baseHeat;
      heat = baseHeat;
      scatter = 0;
      lastCorrections = 0;
      palette = basePalette;
      resetMood();
      blueprint = baseBlueprint;
      field = fieldFromBlueprint(baseBlueprint);
      target = field.points;
      queue();
    },
    type(value, strokes = 0, corrections = 0) {
      if (title) return; // don't disturb the title while it is being spelled
      typed = value;
      if (corrections > lastCorrections) scatter = Math.min(0.7, scatter + 0.3 + targetHeat * 0.25);
      lastCorrections = corrections;
      targetHeat = value ? Math.max(baseHeat, levelOf(value, strokes, corrections)) : baseHeat;
      // Each keystroke reshapes the current figure; longer or messier input makes it denser.
      blueprint = value
        ? reshape(blueprint, root + '|' + value, targetHeat)
        : baseBlueprint;
      field = fieldFromBlueprint(blueprint);
      target = field.points;
      if (!value) palette = basePalette;
      if (value) applyMood(value, targetHeat);
      else resetMood();
      queue();
    },
  };
}
