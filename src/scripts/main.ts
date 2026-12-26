import texture from '@texture';
import { createCloud } from '../lib/cloud';
import { composition, detect, total } from '../lib/resonance';

const DELAY = 700; // ms of inactivity before listening
const FORGET = 20_000; // ms of inactivity before clearing the input
const READING = 3800; // ms the points hold the title

const leave = document.querySelector<HTMLButtonElement>('#leave')!;
if (navigator.language.startsWith('es')) leave.ariaLabel = 'Cerrar';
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

const echo = document.querySelector<HTMLElement>('#echo')!;
const touch = matchMedia('(pointer: coarse)');
let fading = 0;

/** Phones get to see what they type, since the keyboard may correct it; it fades so nobody else reads it. */
function show() {
  clearTimeout(fading);
  if (!touch.matches) return;
  if (input.value) echo.textContent = input.value;
  echo.classList.toggle('on', !!input.value);
  fading = window.setTimeout(() => echo.classList.remove('on'), 3000);
}

// The visible area shrinks when the keyboard opens; the text stays right above it.
const view = window.visualViewport;
const settle = () => {
  const bottom = view ? view.offsetTop + view.height : innerHeight;
  echo.style.setProperty('--bottom', `${bottom}px`);
};
view?.addEventListener('resize', settle);
view?.addEventListener('scroll', settle);
addEventListener('resize', settle);
settle();

/** The phrase being checked now; typing again cancels it, so old attempts never pile up. */
let check: { value: string; answer: Promise<boolean | null>; control: AbortController } | null = null;

/** Checks the input: true if an entry opened, false if none did, null if the visitor went on typing. */
function listen(): Promise<boolean | null> {
  clearTimeout(wait);
  const value = input.value;
  if (check?.value === value) return check.answer;
  check?.control.abort();
  if (!value || total() - opened.size <= 0) return Promise.resolve(false);
  const control = new AbortController();
  const answer = attempt(value, control.signal).finally(() => {
    if (check?.control === control) check = null;
  });
  check = { value, answer, control };
  return answer;
}

async function attempt(value: string, stop: AbortSignal): Promise<boolean | null> {
  const mine = ++turn;
  let signal;
  try {
    signal = await detect(value, opened, stop);
  } catch (error) {
    if (stop.aborted) return null;
    throw error;
  }
  if (mine !== turn) return null; // the visitor kept typing

  if (signal) {
    opened.add(signal.id);
    cards.set(signal.id, signal.html);
    input.value = '';
    show();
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
    if (mine !== turn) return null;
    cloud.write(signal.title);
    reveal = window.setTimeout(() => {
      if (mine !== turn) return;
      cloud.form(signal.grain);
      cloud.fade(0.13);
      panel.innerHTML = composition(cards);
      panel.hidden = false;
      leave.hidden = false;
    }, READING);
    return true;
  }
  return false;
}

/** Returns to the initial cloud so the visitor can start over. */
function goHome() {
  check?.control.abort();
  check = null;
  clearTimeout(wait);
  clearTimeout(forget);
  clearTimeout(reveal);
  turn++;
  opened.clear();
  cards.clear();
  strokes = 0;
  corrections = 0;
  panel.hidden = true;
  leave.hidden = true;
  scrollTo(0, 0);
  panel.innerHTML = '';
  form.hidden = false;
  input.value = '';
  show();
  input.dataset.last = '0';
  cloud.fade(1);
  cloud.reset();
  // On touch screens focusing would throw the keyboard over the cloud.
  if (!touch.matches) input.focus();
}

/** Forgets the input without touching the figure it produced. */
function calm() {
  input.value = '';
  show();
  input.dataset.last = '0';
  strokes = 0;
  corrections = 0;
}

input.addEventListener('input', () => {
  const previous = Number(input.dataset.last ?? 0);
  if (input.value.length < previous) corrections++;
  input.dataset.last = String(input.value.length);
  strokes++;
  check?.control.abort();
  check = null;
  show();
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

// Enter checks the phrase right away; if nothing opens, it brings another figure.
form.addEventListener('submit', async (event) => {
  event.preventDefault();
  const value = input.value;
  cloud.stir();
  const answer = listen();
  calm();
  // Slow devices may need some seconds; three soft dots say that the phrase was heard.
  const thinking = window.setTimeout(() => echo.classList.add('thinking'), 500);
  const result = await answer.finally(() => {
    clearTimeout(thinking);
    echo.classList.remove('thinking');
  });
  if (result === false) cloud.next(value);
});

leave.addEventListener('click', goHome);

// Typing works at any time, without clicking first; Escape returns from the revealed layers to home.
document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape') {
    if (opened.size) goHome();
    else calm();
    return;
  }
  if (!opened.size && !event.ctrlKey && !event.metaKey && !event.altKey) input.focus();
});
