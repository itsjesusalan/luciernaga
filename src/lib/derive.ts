import { portableStream } from './phase';

/** Runs the slow derivation in a worker that dies as soon as its answer is no longer needed. */
export function deriveAway(key: Uint8Array, salt: Uint8Array, length: number, signal?: AbortSignal): Promise<Uint8Array> {
  return new Promise((resolve, reject) => {
    const here = () => portableStream(key, salt, length).then(resolve, reject);
    let worker: Worker;
    try {
      worker = new Worker(new URL('./derive.worker.ts', import.meta.url), { type: 'module' });
    } catch {
      here();
      return;
    }
    const stop = () => {
      worker.terminate();
      reject(signal!.reason);
    };
    const done = () => {
      worker.terminate();
      signal?.removeEventListener('abort', stop);
    };
    signal?.addEventListener('abort', stop, { once: true });
    worker.onmessage = ({ data }: MessageEvent<Uint8Array>) => { done(); resolve(data); };
    worker.onerror = () => { done(); here(); };
    worker.postMessage({ key, salt, length });
  });
}
