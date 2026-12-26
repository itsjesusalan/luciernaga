const ABC =
  'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789' +
  'áéíóúüñÁÉÍÓÚÜÑ .,;:¿?¡!()-_*#>"\'/\\{}\n';

/** Signature that aligned content begins with. */
const signature = (bytes: number[]) => bytes.map((b) => String.fromCharCode(b)).join('');
export const MARKER = signature([111, 112, 101, 110, 58]);
const EARLIER = signature([97, 98, 105, 101, 114, 116, 111, 58]);

/** Returns the aligned content when a key matches, or null otherwise. */
export function markerOf(text: string): string | null {
  for (const prefix of [MARKER, EARLIER]) {
    if (text.startsWith(prefix)) return text.slice(prefix.length);
  }
  return null;
}

export function normalize(value: string): string {
  return value.normalize('NFKC').trim().toLowerCase().replace(/\s+/g, ' ');
}

const ROUNDS = 600000;

/** Fallback for pages opened over plain http (such as a phone on the local network), where browsers hide crypto.subtle. */
export async function portableStream(key: Uint8Array, salt: Uint8Array, length: number): Promise<Uint8Array> {
  const [{ pbkdf2Async }, { sha256 }, { ctr }] = await Promise.all([
    import('@noble/hashes/pbkdf2.js'), import('@noble/hashes/sha2.js'), import('@noble/ciphers/aes.js'),
  ]);
  const derived = await pbkdf2Async(sha256, key, salt, { c: ROUNDS, dkLen: 32 });
  return ctr(derived, new Uint8Array(16)).encrypt(new Uint8Array(length));
}

/** Pseudo-random bytes that only the matching key reproduces. */
export async function keystream(
  key: string, phaseHex: string, length: number, portable = !crypto.subtle, signal?: AbortSignal,
): Promise<Uint8Array> {
  const bytes = new TextEncoder().encode(normalize(key));
  const salt = Uint8Array.from(phaseHex.match(/../g) ?? [], (h) => parseInt(h, 16));
  if (portable) {
    return typeof Worker === 'undefined'
      ? portableStream(bytes, salt, length)
      : (await import('./derive')).deriveAway(bytes, salt, length, signal);
  }
  const base = await crypto.subtle.importKey('raw', bytes, 'PBKDF2', false, ['deriveKey']);
  const derived = await crypto.subtle.deriveKey(
    { name: 'PBKDF2', hash: 'SHA-256', salt, iterations: ROUNDS },
    base, { name: 'AES-CTR', length: 256 }, false, ['encrypt']);
  return new Uint8Array(await crypto.subtle.encrypt(
    { name: 'AES-CTR', counter: new Uint8Array(16), length: 64 }, derived, new Uint8Array(length)));
}

/** Shifts each symbol within the alphabet; only the matching key aligns the marker. */
export async function shift(
  text: string, key: string, phaseHex: string, sign: 1 | -1, signal?: AbortSignal,
): Promise<string> {
  const letters = [...ABC];
  const n = letters.length;
  const pos = new Map(letters.map((l, i) => [l, i]));
  const input = [...text];
  const bytes = await keystream(key, phaseHex, input.length * 4, undefined, signal);
  const stream = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  return input.map((char, i) => {
    const delta = stream.getUint32(i * 4) % n;
    return letters[(pos.get(char)! + sign * delta + n) % n];
  }).join('');
}

/** Undoes what phone keyboards add on their own: accents, and punctuation around words. */
export function plain(value: string): string {
  return normalize(value.normalize('NFD').replace(/\p{M}/gu, '').replace(/[.,;:!?¡¿'"’“”]+/g, ' '));
}

/** Symbols outside the alphabet travel as \{1f600}. */
export function encode(text: string): string {
  const allowed = new Set(ABC);
  return [...text]
    .map((char) => (char === '\\' || !allowed.has(char)) ? '\\{' + char.codePointAt(0)!.toString(16) + '}' : char)
    .join('');
}

export function unfold(text: string): string {
  return text.replace(/\\\{([0-9a-f]{1,6})\}/g, (match, hex) => {
    const code = parseInt(hex, 16);
    return code <= 0x10ffff ? String.fromCodePoint(code) : match;
  }).trimEnd();
}
