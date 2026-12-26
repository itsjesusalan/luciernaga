import { fieldFromBlueprint, type Blueprint } from './shapes';

/** Grows figures away from the page, so typing never stalls the animation. */
addEventListener('message', ({ data }: MessageEvent<{ blueprint: Blueprint; amount: number }>) => {
  const field = fieldFromBlueprint(data.blueprint, data.amount);
  (postMessage as (message: unknown, transfer: Transferable[]) => void)(field, [field.points.buffer, field.links.buffer]);
});
