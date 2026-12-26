/** How much each device draws: number of points and sharpness of the canvas. */
const TIERS = [
  { points: 16000, dpr: 2 },
  { points: 11000, dpr: 2 },
  { points: 8000, dpr: 2 },
  { points: 6000, dpr: 1.75 },
  { points: 4500, dpr: 1.5 },
  { points: 3500, dpr: 1.25 },
];
const KEY = 'luciernaga-pace-3';
const SLOW = 23; // ms between frames that already look choppy
const FAST = 18.5; // ms between frames when nothing is lost
const TRUST = 7 * 24 * 3600 * 1000; // a reading stays good for a week

export interface Pace {
  readonly points: number;
  readonly dpr: number;
  /** True on a first visit, while the page finds out what the device can hold. */
  readonly tuning: boolean;
  /** Reports a frame: time since the last one and time spent computing it, in ms. */
  report(gap: number, work: number): void;
}

/** Measures the device once, before the first figure, and later only steps down if it struggles. */
export function createPace(change: () => void, ready: () => void): Pace {
  // Touch devices start lighter: it is better to add points than to stutter first.
  const first = matchMedia('(pointer: coarse)').matches ? 2 : 0;
  let tier = first;
  let tuning = true;
  try {
    const [saved, when] = (localStorage.getItem(KEY) ?? '').split('@').map(Number);
    if (TIERS[saved] && Date.now() - when < TRUST) {
      tier = saved;
      tuning = false;
    }
  } catch { /* private mode */ }
  let frames = -12; // the first frames load fonts and code, so they say nothing
  let gaps = 0, works = 0, slowOnes = 0;
  let climbed = false, before = 0, useless = 0, settled = false;

  const save = () => {
    try { localStorage.setItem(KEY, `${tier}@${Date.now()}`); } catch { /* private mode */ }
  };
  const move = (to: number) => {
    tier = Math.max(0, Math.min(TIERS.length - 1, to));
    frames = -5;
    change();
    if (!tuning) save();
  };
  const finish = () => {
    if (!tuning) return;
    tuning = false;
    save();
    ready();
  };
  return {
    get points() { return TIERS[tier].points; },
    get dpr() { return Math.min(devicePixelRatio || 1, TIERS[tier].dpr); },
    get tuning() { return tuning; },
    report(gap, work) {
      if (settled || gap > 400) return; // hidden tabs and pauses are not slowness
      if (++frames <= 0) return;
      gaps += gap;
      works += work;
      if (frames < (tuning ? 18 : 45)) return;
      const pace = gaps / frames, load = works / frames;
      frames = gaps = works = 0;
      if (pace <= SLOW) {
        slowOnes = 0;
        if (tuning && pace < FAST && load < 5 && tier > 0 && !before) {
          climbed = true;
          move(tier - 1);
        } else finish();
        return;
      }
      // Later on, one slow moment is forgiven; two in a row are not.
      if (!tuning && ++slowOnes < 2) return;
      slowOnes = 0;
      // Some phones cap animation to save battery; if drawing less changes nothing, stop paying for it.
      useless = before && pace > before * 0.92 ? useless + 1 : 0;
      before = pace;
      if (useless >= 2 && load < 7) {
        settled = true;
        move(first);
        finish();
      } else if (tier === TIERS.length - 1) finish();
      else {
        move(tier + (pace > 42 && !climbed ? 2 : 1));
        if (climbed) finish();
      }
    },
  };
}
