import {
  COUNT, STRIDE, blueprintFrom, lettersFrom, makeRandom, type Blueprint, type Field,
} from './shapes';
import { createGrower } from './grower';
import { createPace } from './pace';
import { watchHand } from './hand';
import { painterFor, type Scene } from './paint';
import { cssRgb, hexToRgb, mix, type Rgb } from './color';
import { paletteFrom, rampOf, skyOf, type Palette } from './palette';

const INK: Rgb = [237, 236, 232];
const BACKGROUND: Rgb = [14, 18, 23];
const PALETTE = 12;
const MUTATE = 40_000; // ms at rest before the figure drifts into another
const WELCOME = 2400; // ms that the fireflies float before the first figure
const NONE = new Uint16Array(0);
const RECENT = 6; // families that may not lead again yet

export interface Cloud {
  /** Points travel toward the shape produced by this seed. */
  form(seed: string): void;
  /** Points arrange themselves to spell text. */
  write(title: string): void;
  /** Changes the cloud presence from 0 to 1. */
  fade(value: number): void;
  /** Live response while typing: colors, size, and movement follow the input. */
  type(value: string, strokes?: number, corrections?: number): void;
  /** A shiver that answers at once, while a phrase is being checked. */
  stir(): void;
  /** Turns the figure into another one. */
  next(value: string): void;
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

export function createCloud(canvas: HTMLCanvasElement, source: unknown, onGather?: () => void): Cloud {
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  // The texture plus a fresh session nonce: every visit breathes its own cloud.
  // Each visit opens with its own figure.
  const root = JSON.stringify(source) + '|' + Math.random().toString(36).slice(2);
  const baseHeat = textureLevel(source);
  let recent = memory.read();
  let palette: Palette = { hue: memory.hue(), span: 0, chroma: 0, spark: null };
  /** A new lineage that no recent figure led. */
  const renew = (seed: string, level: number, mother?: Blueprint): Blueprint => {
    const next = blueprintFrom(root + '|' + seed, level, recent, mother?.parents[0], Math.min(innerWidth, innerHeight) < 520);
    recent = [...recent, next.parents[0]].slice(-RECENT);
    palette = paletteFrom(makeRandom(root + '|' + seed + '|color'), palette.hue);
    memory.write(recent, palette.hue);
    return next;
  };
  let baseBlueprint = renew('', baseHeat);
  let basePalette = palette;
  let blueprint: Blueprint = baseBlueprint;
  let field: Field | null = null; // the first figure is still growing
  let title = '';
  let typed = '';
  // Points start as loose dust around the screen and gather into the first figure.
  const current = Float32Array.from({ length: COUNT * 3 }, () => (Math.random() + Math.random() - 1) * 2.4);
  const dust = new Float32Array(COUNT * STRIDE);
  for (let i = 0; i < COUNT; i++) dust.set([current[i * 3], current[i * 3 + 1], current[i * 3 + 2], i / COUNT, 0.4, 0.5], i * STRIDE);
  let target: Float32Array = dust;
  const speed = Float32Array.from({ length: COUNT }, () => 0.035 + Math.random() * 0.06);
  const scene: Scene = {
    count: COUNT,
    x: new Float32Array(COUNT), y: new Float32Array(COUNT),
    size: new Float32Array(COUNT), alpha: new Float32Array(COUNT),
    shade: new Uint8Array(COUNT), star: new Uint8Array(COUNT),
    tailX: new Float32Array(COUNT), tailY: new Float32Array(COUNT),
    links: new Uint16Array(0), linkAlpha: new Float32Array(COUNT), palette: [], additive: true,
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
  let targetScale = 1, middle = 0, targetMiddle = 0;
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
  /** Quiet changes let the old threads fade, then move slowly; typing answers right away. */
  let calm = 1, weave = 0, quiet = false;
  let arriving: Field | null = null;
  const settleInto = (next: Field) => {
    field = next;
    arriving = null;
    weave = 0;
    calm = quiet ? 0.08 : 0.4;
    if (!title) target = next.points;
  };
  const deliver = createGrower((next) => {
    if (quiet && field && !title) arriving = next;
    else settleInto(next);
    queue();
  });
  const grow = (recipe: Blueprint, amount: number, softly = false) => {
    quiet = softly;
    arriving = null;
    deliver(recipe, amount);
  };
  /** Every visit opens with loose fireflies; on the first one the device is measured meanwhile. */
  let floating = false;
  let blink = 0;
  const opened = performance.now();
  const gather = () => {
    if (!floating) return;
    const left = WELCOME - (performance.now() - opened);
    if (left > 0) {
      setTimeout(gather, left);
      return;
    }
    floating = false;
    onGather?.();
    grow(blueprint, pace.points);
  };
  const pace = createPace(() => {
    measure();
    if (floating) target = dust.subarray(0, pace.points * STRIDE);
    else grow(blueprint, pace.points, true);
  }, gather);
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
    target = lettersFrom(title, Math.min(width * 0.86, 1100), height * 0.6 * (targetScale / Math.min(width * 0.45, height * 0.39) < 0.9 ? 0.6 : 1), targetScale, font, pace.points);
  };
  /** Fits the figure in the part of the screen that the keyboard leaves free. */
  const frameUp = () => {
    const view = window.visualViewport;
    const keyboard = !!view && view.scale < 1.05 && height - view.height > 120;
    const free = keyboard ? view.height - 64 : height; // room for the typed line
    // Upright phones let the figure use almost the whole width.
    targetScale = Math.min(width * (width < height ? 0.45 : 0.4), free * 0.39);
    targetMiddle = (keyboard ? view.offsetTop : 0) + free / 2;
  };
  const measure = () => {
    dpr = pace.dpr;
    width = innerWidth;
    height = innerHeight;
    frameUp();
    if (!placed) [scale, middle] = [targetScale, targetMiddle];
    painter.resize(width, height, dpr);
    placed = false;
    if (title) layout();
    queue();
  };

  /** Until someone types, the figure keeps evolving; one found by typing is theirs to keep. */
  const drift = () => {
    baseBlueprint = blueprint = renew('drift' + ++generation, baseHeat, blueprint);
    grow(blueprint, pace.points, true);
    basePalette = palette;
    resetMood();
  };

  function frame(time: number) {
    queued = false;
    const began = performance.now();
    const still = reducedMotion.matches;
    const busy = still || floating || title || typed || hand.held || targetPresence < 1;
    // Someone turning a figure is looking at it, so it waits longer before moving on.
    if (hand.held) restless = time + MUTATE * 2;
    else if (busy || !restless) restless = Math.max(restless, time);
    else if (time - restless > MUTATE) {
      restless = time;
      drift();
    }
    const step = Math.min(3, (time - lastTime) / 16.7 || 1);
    const gap = time - lastTime;
    lastTime = time;
    const ease = (v: number) => (still ? 1 : 1 - Math.pow(1 - v, step));

    if (arriving && weave < 0.05) settleInto(arriving);
    weave += ((arriving ? 0 : 1) - weave) * ease(quiet ? (arriving ? 0.06 : 0.014) : 0.09);
    calm += (1 - calm) * ease(0.012);
    scale += (targetScale - scale) * ease(0.1);
    middle += (targetMiddle - middle) * ease(0.1);
    spread += (targetSpread - spread) * ease(0.08);
    dotScale += (targetDot - dotScale) * ease(0.08);
    spin += (targetSpin - spin) * ease(0.08);
    energy += (0 - energy) * ease(0.06);
    heat += (targetHeat - heat) * ease(0.08);
    scatter += (0 - scatter) * ease(0.05);
    for (let k = 0; k < paletteNow.length; k++) {
      for (let c = 0; c < 3; c++) paletteNow[k][c] += (paletteTarget[k][c] - paletteNow[k][c]) * ease(quiet ? 0.015 : 0.06);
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
    const count = scene.count = target.length / STRIDE;
    const dot = (COUNT / count) ** 0.12 * (width > 700 ? 1.15 : 0.95) * dotScale * (1 + energy * 0.25);
    const ripple = still ? 0 : energy * (0.5 + heat * 0.6) + scatter * 0.5;
    const wobble = still ? 0 : energy * (0.04 + heat * 0.05) + scatter * 0.05;
    const burst = still ? 0 : 1 + energy * (0.08 + heat * 0.16) + scatter * 0.25;
    const size = title ? 1 : spread;
    const isText = !!title;
    const clock = still ? 0 : time * 0.00035;
    const motion = field?.motion ?? { pulse: 0, flap: 0, spin: 0, beat: 0 };
    const turn = still || isText ? 0 : clock * motion.spin;
    const [ct, st] = [Math.cos(turn), Math.sin(turn)];
    const flap = still ? 0 : motion.flap * (0.6 + 0.8 * Math.sin(time * 0.0016));

    const strength = presence;
    blink += ((floating ? 1 : 0) - blink) * ease(0.05);
    const memory = Math.pow(0.6, step);
    const { x: atX, y: atY, tailX, tailY } = scene;
    // Two quick thumps and a rest, about once a second.
    const pulse = (time % 1050) / 1050;
    const thump = still || isText || !motion.beat ? 0
      : motion.beat * (Math.exp(-(((pulse - 0.12) / 0.055) ** 2)) + 0.6 * Math.exp(-(((pulse - 0.36) / 0.065) ** 2)));
    const grownBy = size * burst * (1 + thump), trails = placed && !still, beat = time * 0.0013, round = Math.PI * 2;
    const middleX = width / 2, middleY = middle;
    for (let i = 0; i < count; i++) {
      const c = i * 3, t = i * STRIDE;
      let px = current[c], py = current[c + 1], pz = current[c + 2];
      const flow = target[t + 5];
      let dx = target[t] * grownBy, dy = target[t + 1] * grownBy, dz = target[t + 2] * grownBy;
      if (!isText) {
        if (flap) dz += Math.abs(dx) * flap;
        let swell = still ? 1 : 1 + motion.pulse * Math.sin(beat - flow * round);
        // Undulation travels along each strand instead of jittering point by point.
        if (wobble > 0.001) swell *= 1 + wobble * 0.7 * Math.sin(time * 0.0012 - flow * round + phase);
        if (ripple > 0.01) swell *= 1 + ripple * 0.07 * Math.sin(time * 0.0025 - flow * round * 2);
        const rx = dx * ct - dz * st;
        dz = (dx * st + dz * ct) * swell;
        dx = rx * swell;
        dy *= swell;
      }
      // Close to 1 - (1 - pull) ^ step, without a power for every point.
      const pull = Math.min(1, speed[i] * calm + energy * 0.05);
      const free = 1 - loose[i];
      const v = still ? 1 : Math.min(1, pull * step * (1 - pull * (step - 1) * 0.5)) * free * free * free;
      px += (dx - px) * v;
      py += (dy - py) * v;
      pz += (dz - pz) * v;
      if (gust > 0.02) {
        const away = atX[i] - hand.x, down = atY[i] - hand.y;
        const apart = away * away + down * down;
        if (apart < reach * reach) {
          const gap = Math.sqrt(apart);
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
        px += drifting[c] * step;
        py += drifting[c + 1] * step;
        pz += drifting[c + 2] * step;
        drifting[c] *= air;
        drifting[c + 1] *= air;
        drifting[c + 2] *= air;
        // Each point returns in its own time, so the form gathers grain by grain.
        loose[i] *= 1 - (0.006 + speed[i] * 0.16) * step;
      } else if (loose[i]) {
        loose[i] = 0;
        drifting[c] = drifting[c + 1] = drifting[c + 2] = 0;
      }
      current[c] = px;
      current[c + 1] = py;
      current[c + 2] = pz;
      const x0 = px * cy + pz * sy;
      const depth = pz * cy - px * sy;
      const y0 = py * cp - depth * sp;
      const z = depth * cp + py * sp;
      const lens = 4.2 / Math.max(1, 4.2 - z);
      const sx = middleX + (x0 * cr + y0 * sr) * scale * lens;
      const sy2 = middleY - (y0 * cr - x0 * sr) * scale * lens;
      // Trails follow the average speed of the last moments, so they last the same at any frame rate.
      if (trails) {
        const mx = (sx - atX[i]) / step, my = (sy2 - atY[i]) / step;
        const fast = Math.sqrt(mx * mx + my * my);
        const stretch = (fast > 14 ? 14 / fast : 1) * 3.2 * (1 - memory);
        tailX[i] = tailX[i] * memory + mx * stretch;
        tailY[i] = tailY[i] * memory + my * stretch;
      } else tailX[i] = tailY[i] = 0;
      atX[i] = sx;
      atY[i] = sy2;
      const near = isText ? 1 : Math.max(0, Math.min(1, (z + 1.15) * 0.52));
      const weight = target[t + 4];
      scene.size[i] = Math.max(0.7, dot * grains[i] * (0.55 + weight * 0.45) * Math.min(lens, 1.7) * 1.35);
      scene.alpha[i] = strength * (0.3 + 0.7 * near);
      // Each firefly keeps its own slow rhythm.
      if (blink > 0.01) scene.alpha[i] *= 1 - blink * (0.55 + 0.45 * Math.sin(time * 0.0011 * (0.6 + speed[i] * 14) + i * 2.4));
      scene.shade[i] = Math.max(0, Math.min(PALETTE - 1, Math.floor(target[t + 3] * PALETTE)));
      scene.star[i] = !isText && weight > 1 && near > 0.4 ? 1 : 0;
    }
    placed = true;
    // While a new amount of points grows, threads of the previous figure may point outside it.
    const links = scene.links = isText || !field || field.points !== target ? NONE : field.links;
    // Threads carry the figure when points are few: they grow stronger and may reach farther.
    const sparse = Math.sqrt(COUNT / count);
    const thread = presence * weave * Math.min(0.95, (0.42 + energy * 0.08 + heat * 0.05) * sparse);
    const longest = scale * 0.22 * sparse;
    for (let i = 0; i < links.length; i += 2) {
      // Threads thin out as their ends scatter or stretch, instead of snapping.
      const a = links[i], b = links[i + 1];
      const lx = atX[a] - atX[b], ly = atY[a] - atY[b];
      const firm = Math.max(0, 1 - (loose[a] + loose[b]) * 1.4) * Math.max(0, 1 - Math.sqrt(lx * lx + ly * ly) / longest);
      scene.linkAlpha[i >> 1] = thread * firm * firm;
    }
    scene.palette = paletteNow;
    // Behind the revealed text the glow turns off to keep it readable.
    scene.additive = dark && !isText && targetPresence > 0.5;
    painter.draw(scene);
    if (!still) pace.report(gap, performance.now() - began);
    if (!still && !document.hidden) queue();
  }

  addEventListener('resize', measure);
  window.visualViewport?.addEventListener('resize', () => {
    frameUp();
    if (title) layout();
    queue();
  });
  addEventListener('pointermove', (e) => {
    if (e.pointerType === 'mouse') pointer = [(e.clientX / width) * 2 - 1, (e.clientY / height) * 2 - 1];
  });
  document.addEventListener('visibilitychange', queue);
  matchMedia('(prefers-color-scheme: light)').addEventListener('change', readColors);
  readColors();
  measure();
  floating = !reducedMotion.matches;
  if (floating) {
    target = dust.subarray(0, pace.points * STRIDE);
    if (!pace.tuning) gather();
    setTimeout(gather, 5000); // never keeps anyone waiting longer than this
  } else {
    onGather?.();
    grow(blueprint, pace.points);
  }

  return {
    form(next) {
      title = '';
      blueprint = renew(next, targetHeat, blueprint);
      grow(blueprint, pace.points);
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
      grow(baseBlueprint, pace.points);
      queue();
    },
    type(value, strokes = 0, corrections = 0) {
      if (title) return; // don't disturb the title while it is being spelled
      const erasing = corrections > lastCorrections;
      if (erasing) scatter = Math.min(0.7, scatter + 0.3 + targetHeat * 0.25);
      lastCorrections = corrections;
      if (!value) return;
      if (floating) {
        floating = false;
        onGather?.();
        grow(blueprint, pace.points);
      }
      // Keys only tint and ripple the figure; it stays until someone asks for another.
      typed = value;
      targetHeat = Math.max(baseHeat, levelOf(value, strokes, corrections));
      applyMood(value, targetHeat);
      queue();
    },
    stir() {
      energy = 1;
      scatter = Math.max(scatter, 0.35);
      queue();
    },
    next(value) {
      if (title || floating) return;
      typed = value || typed || ' ';
      blueprint = renew(`${value}|${++generation}`, targetHeat, blueprint);
      grow(blueprint, pace.points);
      applyMood(value, targetHeat);
      queue();
    },
  };
}
