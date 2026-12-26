import { cssRgb, type Rgb } from './color';

/** One frame ready to draw: positions and sizes are in CSS pixels. */
export interface Scene {
  count: number;
  x: Float32Array;
  y: Float32Array;
  size: Float32Array;
  alpha: Float32Array;
  /** Position of each point on the palette. */
  shade: Uint8Array;
  /** Where each point comes from; draws its trail as one continuous stroke. */
  tailX: Float32Array;
  tailY: Float32Array;
  /** 1 for the few points that carry a halo. */
  star: Uint8Array;
  /** Pairs of points joined by a thread. */
  links: Uint16Array;
  /** Opacity of each link; zero hides it. */
  linkAlpha: Float32Array;
  palette: Rgb[];
  /** Light adds up on dark skies; on light ones ink overlaps. */
  additive: boolean;
}

export interface Painter {
  resize(width: number, height: number, dpr: number): void;
  draw(scene: Scene): void;
}

const TRAIL = 0.42;
const SHORTEST = 1.2;

/** Draws on the graphics card when there is one, and on a plain canvas otherwise. */
export function painterFor(canvas: HTMLCanvasElement, redraw: () => void): Painter {
  const gl = canvas.getContext('webgl', {
    alpha: true, antialias: false, depth: false, stencil: false, premultipliedAlpha: true, failIfMajorPerformanceCaveat: true,
  });
  return gl ? cardPainter(canvas, gl, redraw) : plainPainter(canvas);
}

const VERTEX = `
attribute vec2 place; attribute vec2 form; attribute vec4 color;
uniform vec2 view; uniform float dpr;
varying vec4 tint; varying vec2 shape;
void main() {
  vec2 p = place / view * 2.0 - 1.0;
  gl_Position = vec4(p.x, -p.y, 0.0, 1.0);
  // One extra pixel leaves room for a smooth edge.
  gl_PointSize = form.x * dpr + 1.0;
  shape = vec2(gl_PointSize, form.y);
  tint = color;
}`;

const FRAGMENT = `
precision mediump float;
varying vec4 tint; varying vec2 shape;
uniform float dots;
void main() {
  float cover = 1.0;
  if (dots > 0.5) {
    float far = length(gl_PointCoord - 0.5) * 2.0;
    float crisp = clamp((1.0 - far) * shape.x * 0.5, 0.0, 1.0);
    float halo = pow(max(0.0, 1.0 - far), 2.5);
    cover = mix(crisp, halo, shape.y);
  }
  float a = tint.a * cover;
  gl_FragColor = vec4(tint.rgb * a, a);
}`;

const STRIDE = 8;

function cardPainter(canvas: HTMLCanvasElement, gl: WebGLRenderingContext, redraw: () => void): Painter {
  let view: WebGLUniformLocation | null, ratio: WebGLUniformLocation | null, dots: WebGLUniformLocation | null;
  let width = 1, height = 1, dpr = 1;
  let data = new Float32Array(0);
  const tints = new Float32Array(64 * 3);

  const prepare = () => {
    const program = gl.createProgram()!;
    for (const [type, text] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, FRAGMENT]] as const) {
      const shader = gl.createShader(type)!;
      gl.shaderSource(shader, text);
      gl.compileShader(shader);
      gl.attachShader(program, shader);
    }
    ['place', 'form', 'color'].forEach((name, i) => gl.bindAttribLocation(program, i, name));
    gl.linkProgram(program);
    gl.useProgram(program);
    [view, ratio, dots] = ['view', 'dpr', 'dots'].map((name) => gl.getUniformLocation(program, name));
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    ([[2, 0], [2, 2], [4, 4]] as const).forEach(([size, start], i) => {
      gl.enableVertexAttribArray(i);
      gl.vertexAttribPointer(i, size, gl.FLOAT, false, STRIDE * 4, start * 4);
    });
    gl.enable(gl.BLEND);
    gl.clearColor(0, 0, 0, 0);
  };
  prepare();
  canvas.addEventListener('webglcontextlost', (e) => e.preventDefault());
  canvas.addEventListener('webglcontextrestored', () => { prepare(); redraw(); });

  return {
    resize(w, h, d) {
      [width, height, dpr] = [w, h, d];
      canvas.width = Math.round(w * d);
      canvas.height = Math.round(h * d);
    },
    draw(s) {
      if (gl.isContextLost()) return;
      const room = (s.links.length + s.count * 4) * STRIDE;
      if (data.length < room) data = new Float32Array(room);
      s.palette.forEach(([r, g, b], i) => tints.set([r / 255, g / 255, b / 255], i * 3));
      const out = data;
      let at = 0;
      const put = (x: number, y: number, size: number, soft: number, shade: number, a: number) => {
        const t = shade * 3;
        out[at] = x; out[at + 1] = y; out[at + 2] = size; out[at + 3] = soft;
        out[at + 4] = tints[t]; out[at + 5] = tints[t + 1]; out[at + 6] = tints[t + 2]; out[at + 7] = a;
        at += STRIDE;
      };
      // Lines are one device pixel wide, so dense screens need a little more ink.
      const ink = dpr > 1.4 ? 1.35 : 1;
      for (let i = 0; i < s.links.length; i += 2) {
        const alpha = s.linkAlpha[i >> 1] * ink;
        if (alpha < 0.012) continue;
        const a = s.links[i], b = s.links[i + 1];
        put(s.x[a], s.y[a], 0, 0, s.shade[a], alpha);
        put(s.x[b], s.y[b], 0, 0, s.shade[b], alpha);
      }
      for (let i = 0; i < s.count; i++) {
        const tx = s.tailX[i], ty = s.tailY[i];
        if (Math.abs(tx) + Math.abs(ty) < SHORTEST) continue;
        put(s.x[i], s.y[i], 0, 0, s.shade[i], s.alpha[i] * TRAIL * ink);
        put(s.x[i] - tx, s.y[i] - ty, 0, 0, s.shade[i], 0);
      }
      const lines = at / STRIDE;
      for (let i = 0; i < s.count; i++) {
        put(s.x[i], s.y[i], s.size[i], 0, s.shade[i], s.alpha[i]);
        if (s.star[i]) put(s.x[i], s.y[i], s.size[i] * 7, 1, s.shade[i], s.alpha[i] * 0.4);
      }
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.uniform2f(view, width, height);
      gl.uniform1f(ratio, dpr);
      gl.blendFunc(gl.ONE, s.additive ? gl.ONE : gl.ONE_MINUS_SRC_ALPHA);
      gl.bufferData(gl.ARRAY_BUFFER, data.subarray(0, at), gl.DYNAMIC_DRAW);
      gl.uniform1f(dots, 0);
      gl.drawArrays(gl.LINES, 0, lines);
      gl.uniform1f(dots, 1);
      gl.drawArrays(gl.POINTS, lines, at / STRIDE - lines);
    },
  };
}

/** Same picture without a graphics card: points are grouped by color and opacity to keep it quick. */
function plainPainter(canvas: HTMLCanvasElement): Painter {
  const ctx = canvas.getContext('2d')!;
  const STEPS = 6;
  let width = 1, height = 1;
  return {
    resize(w, h, dpr) {
      [width, height] = [w, h];
      const d = Math.min(dpr, 1.5); // softer than the screen, but fluid without a graphics card
      canvas.width = Math.round(w * d);
      canvas.height = Math.round(h * d);
      ctx.setTransform(d, 0, 0, d, 0, 0);
    },
    draw(s) {
      const colors = s.palette.map(cssRgb);
      const bins = <T,>(make: () => T) => Array.from({ length: colors.length * STEPS }, make);
      const bin = (shade: number, alpha: number) => shade * STEPS + Math.min(STEPS - 1, Math.floor(alpha * STEPS));
      const threads = bins<number[]>(() => []), trails = bins<number[]>(() => []), dots = bins<number[]>(() => []);
      for (let i = 0; i < s.links.length; i += 2) {
        const alpha = s.linkAlpha[i >> 1], a = s.links[i], b = s.links[i + 1];
        if (alpha > 0.02) threads[bin(s.shade[a], alpha * 3)].push(s.x[a], s.y[a], s.x[b], s.y[b]);
      }
      for (let i = 0; i < s.count; i++) {
        const group = bin(s.shade[i], s.alpha[i]);
        dots[group].push(i);
        if (Math.abs(s.tailX[i]) + Math.abs(s.tailY[i]) >= SHORTEST) {
          trails[group].push(s.x[i], s.y[i], s.x[i] - s.tailX[i], s.y[i] - s.tailY[i]);
        }
      }
      ctx.globalCompositeOperation = 'source-over';
      ctx.clearRect(0, 0, width, height);
      if (s.additive) ctx.globalCompositeOperation = 'lighter';
      const strokes = (groups: number[][], line: number, strength: number) => groups.forEach((g, n) => {
        if (!g.length) return;
        ctx.beginPath();
        for (let i = 0; i < g.length; i += 4) {
          ctx.moveTo(g[i], g[i + 1]);
          ctx.lineTo(g[i + 2], g[i + 3]);
        }
        ctx.lineWidth = line;
        ctx.strokeStyle = colors[Math.floor(n / STEPS)];
        ctx.globalAlpha = (((n % STEPS) + 0.5) / STEPS) * strength;
        ctx.stroke();
      });
      strokes(threads, 0.7, 1 / 3);
      strokes(trails, 0.8, TRAIL * 0.6);
      dots.forEach((g, n) => {
        ctx.fillStyle = colors[Math.floor(n / STEPS)];
        const alpha = ((n % STEPS) + 0.5) / STEPS;
        ctx.globalAlpha = alpha;
        // Fractional positions let the browser smooth the edges, so slow points glide.
        for (const i of g) ctx.fillRect(s.x[i] - s.size[i] / 2, s.y[i] - s.size[i] / 2, s.size[i], s.size[i]);
        ctx.globalAlpha = alpha * 0.13;
        for (const i of g) {
          if (!s.star[i]) continue;
          for (const reach of [1.6, 3]) {
            ctx.beginPath();
            ctx.arc(s.x[i], s.y[i], s.size[i] * reach, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      });
    },
  };
}
