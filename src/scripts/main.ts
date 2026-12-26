import texture from '@texture';
import { createCloud } from '../lib/cloud';
import { composition, detect, total } from '../lib/resonance';

const DELAY = 700; // ms of inactivity before listening
const FORGET = 20_000; // ms of inactivity before clearing the input
const READING = 3800; // ms the points hold the title

const form = document.querySelector<HTMLFormElement>('#entry')!;
const input = form.querySelector('input')!;
const panel = document.querySelector<HTMLElement>('#panel')!;
// The texture itself is the generator seed for shapes and colors.
const whisper = document.querySelector<HTMLElement>('#whisper')!;
if (navigator.language.startsWith('es')) whisper.textContent = 'las luces se están encontrando…';
const cloud = createCloud(document.querySelector<HTMLCanvasElement>('#cloud')!, texture, () => whisper.classList.add('gone'));

let turn = 0;
let wait = 0;
let forget = 0;
let reveal = 0;
let strokes = 0;
let corrections = 0;
const opened = new Set<string>();
const cards = new Map<string, string>();

async function listen() {
  clearTimeout(wait);
  const value = input.value;
  const dormant = total() - opened.size;
  if (!value || dormant <= 0) return;
  const mine = ++turn;

  const signal = await detect(value, opened);
  if (mine !== turn) return; // the visitor kept typing

  if (signal) {
    opened.add(signal.id);
    cards.set(signal.id, signal.html);
    input.value = '';
    strokes = 0;
    corrections = 0;

    if (opened.size === total()) {
      input.blur();
      form.hidden = true;
    }
    await Promise.race([
      document.fonts.load("500 100px 'Newsreader Variable'").catch(() => {}),
      new Promise((done) => setTimeout(done, 600)),
    ]);
    if (mine !== turn) return;
    cloud.write(signal.title);
    reveal = window.setTimeout(() => {
      if (mine !== turn) return;
      cloud.form(signal.grain);
      cloud.fade(0.13);
      panel.innerHTML = composition(cards);
      panel.hidden = false;
    }, READING);
  }
}

/** Returns to the initial cloud so the visitor can start over. */
function goHome() {
  clearTimeout(wait);
  clearTimeout(forget);
  clearTimeout(reveal);
  turn++;
  opened.clear();
  cards.clear();
  strokes = 0;
  corrections = 0;
  panel.hidden = true;
  panel.innerHTML = '';
  form.hidden = false;
  input.value = '';
  input.dataset.last = '0';
  cloud.fade(1);
  cloud.reset();
  input.focus();
}

/** Forgets the input without touching the figure it produced. */
function calm() {
  input.value = '';
  input.dataset.last = '0';
  strokes = 0;
  corrections = 0;
}

input.addEventListener('input', () => {
  const previous = Number(input.dataset.last ?? 0);
  if (input.value.length < previous) corrections++;
  input.dataset.last = String(input.value.length);
  strokes++;
  cloud.type(input.value, strokes, corrections);
  clearTimeout(wait);
  clearTimeout(forget);
  wait = window.setTimeout(listen, DELAY);
  forget = window.setTimeout(calm, FORGET);
});

// Dragging with the mouse turns the figure instead of selecting the invisible text.
form.addEventListener('pointerdown', (event) => {
  if (event.pointerType !== 'mouse') return;
  form.addEventListener('mousedown', (e) => { e.preventDefault(); input.focus(); }, { once: true });
});

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  const attempt = listen();
  calm();
  await attempt;
});

// Typing works at any time, without clicking first; Escape returns from the revealed layers to home.
document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape') {
    if (opened.size) goHome();
    else calm();
    return;
  }
  if (!opened.size && !event.ctrlKey && !event.metaKey && !event.altKey) input.focus();
});
