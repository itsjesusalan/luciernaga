import { portableStream } from './phase';

/** Turns a phrase into its keystream away from the page, which would otherwise freeze meanwhile. */
addEventListener('message', async ({ data }: MessageEvent<{ key: Uint8Array; salt: Uint8Array; length: number }>) => {
  postMessage(await portableStream(data.key, data.salt, data.length));
});
