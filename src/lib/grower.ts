import { fieldFromBlueprint, type Blueprint, type Field } from './shapes';

type Order = { blueprint: Blueprint; amount: number };

/** Orders figures one at a time; while one grows, only the latest request waits its turn. */
export function createGrower(deliver: (field: Field) => void): (blueprint: Blueprint, amount: number) => void {
  let worker: Worker | null = null;
  let growing: Order | null = null;
  let waiting: Order | null = null;
  const here = ({ blueprint, amount }: Order) => deliver(fieldFromBlueprint(blueprint, amount));
  const send = (order: Order) => {
    growing = order;
    worker!.postMessage(order);
  };
  try {
    worker = new Worker(new URL('./grower.worker.ts', import.meta.url), { type: 'module' });
    worker.onmessage = ({ data }: MessageEvent<Field>) => {
      growing = null;
      // An outdated figure is dropped: a newer one is already on its way.
      if (waiting) {
        const next = waiting;
        waiting = null;
        send(next);
      } else deliver(data);
    };
    worker.onerror = () => {
      const order = waiting ?? growing;
      worker = growing = waiting = null;
      if (order) here(order);
    };
  } catch { /* grows on the page instead */ }
  return (blueprint, amount) => {
    const order = { blueprint, amount };
    if (!worker) here(order);
    else if (growing) waiting = order;
    else send(order);
  };
}
