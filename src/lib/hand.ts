/** The visitor's hand: passing stirs the points, dragging turns the figure, two fingers roll it. */
export interface Hand {
  /** Pointer position in pixels and its recent velocity, in pixels per frame. */
  x: number;
  y: number;
  vx: number;
  vy: number;
  /** How strongly points react, from 0 to 1; rises with movement and settles by itself. */
  force: number;
  /** Turn gathered by dragging, in radians. */
  yaw: number;
  pitch: number;
  roll: number;
  held: boolean;
  /** Fresh press, from 1 down to 0. */
  burst: number;
  /** Advances inertia by one step; `home` brings the figure back to face forward. */
  settle(step: number, home: boolean): void;
}

export function watchHand(wake: () => void): Hand {
  const fingers = new Map<number, { x: number; y: number }>();
  let spinYaw = 0, spinPitch = 0, spinRoll = 0;
  let lastMove = 0;
  const reach = () => Math.min(innerWidth, innerHeight) * 0.4;

  const hand: Hand = {
    x: -9999, y: -9999, vx: 0, vy: 0, force: 0, yaw: 0, pitch: 0, roll: 0, held: false, burst: 0,
    settle(step, home) {
      hand.force *= Math.pow(0.9, step);
      hand.burst *= Math.pow(0.8, step);
      hand.vx *= Math.pow(0.82, step);
      hand.vy *= Math.pow(0.82, step);
      if (!hand.held) {
        hand.yaw += spinYaw * step;
        hand.pitch += spinPitch * step;
        hand.roll += spinRoll * step;
      }
      const drag = Math.pow(hand.held ? 0.7 : 0.96, step);
      spinYaw *= drag;
      spinPitch *= drag;
      spinRoll *= drag;
      if (home) {
        // Whole turns are dropped first, so the way back is always the short one.
        const back = Math.pow(0.9, step);
        const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a)) * back;
        [hand.yaw, hand.pitch, hand.roll] = [wrap(hand.yaw), wrap(hand.pitch), wrap(hand.roll)];
        spinYaw = spinPitch = spinRoll = 0;
      }
    },
  };

  const release = (e: PointerEvent) => {
    fingers.delete(e.pointerId);
    hand.held = fingers.size > 0;
    // A pause before letting go leaves the figure where it was put.
    if (!hand.held && e.timeStamp - lastMove > 90) spinYaw = spinPitch = spinRoll = 0;
  };

  addEventListener('pointerdown', (e) => {
    [hand.x, hand.y, hand.vx, hand.vy] = [e.clientX, e.clientY, 0, 0];
    // Revealed text keeps its own gestures: scrolling and selecting.
    if (e.button !== 0 || (e.target as Element | null)?.closest?.('#panel, button')) return;
    fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    hand.held = true;
    hand.burst = 1;
    spinYaw = spinPitch = spinRoll = 0;
    wake();
  });
  addEventListener('pointermove', (e) => {
    if (hand.x > -9999) {
      hand.vx += (e.clientX - hand.x) * 0.4;
      hand.vy += (e.clientY - hand.y) * 0.4;
      hand.force = Math.min(1, hand.force + Math.hypot(e.clientX - hand.x, e.clientY - hand.y) / 60);
    }
    [hand.x, hand.y] = [e.clientX, e.clientY];
    const finger = fingers.get(e.pointerId);
    if (finger && e.pointerType === 'mouse' && !e.buttons) release(e);
    else if (finger) {
      lastMove = e.timeStamp;
      const [dx, dy] = [e.clientX - finger.x, e.clientY - finger.y];
      const turn = 1 / (reach() * fingers.size);
      const other = [...fingers].find(([id]) => id !== e.pointerId)?.[1];
      if (other) {
        const was = Math.atan2(finger.y - other.y, finger.x - other.x);
        const now = Math.atan2(e.clientY - other.y, e.clientX - other.x);
        const roll = Math.atan2(Math.sin(now - was), Math.cos(now - was));
        hand.roll += roll;
        spinRoll = spinRoll * 0.6 + roll * 0.4;
      }
      hand.yaw += dx * turn;
      hand.pitch += dy * turn;
      spinYaw = spinYaw * 0.6 + dx * turn * 0.4;
      spinPitch = spinPitch * 0.6 + dy * turn * 0.4;
      [finger.x, finger.y] = [e.clientX, e.clientY];
    }
    wake();
  });
  addEventListener('pointerup', release);
  addEventListener('pointercancel', release);
  return hand;
}
