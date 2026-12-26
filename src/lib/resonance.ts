import raw from '@texture';
import { compose } from './markup';
import { markerOf, normalize, plain, shift, unfold } from './phase';

export type Stratum = { id: string; phase: string; grain: string };
export type Signal = { id: string; title: string; html: string; grain: string };

const strata = raw as Stratum[];

function headingOf(text: string): string {
  const line = text.split('\n').find((l) => l.trim()) ?? '';
  const clean = line.replace(/^[#>\-*\s]+/, '').replace(/\*/g, '').trim();
  return clean.length > 48 ? clean.slice(0, 48).replace(/\s+\S*$/, '') + '…' : clean;
}

/** Looks for a resonant response to the visitor's input among the dormant strata. */
export async function detect(input: string, opened: Set<string>): Promise<Signal | null> {
  if (!input) return null;
  const keys = [...new Set([normalize(input), plain(input)])].filter(Boolean);
  for (const layer of strata) {
    if (opened.has(layer.id)) continue;
    for (const key of keys) {
      const aligned = await shift(layer.grain, key, layer.phase, -1);
      const content = markerOf(aligned);
      if (content === null) continue;
      const text = unfold(content);
      return { id: layer.id, title: headingOf(text), html: compose(text), grain: aligned };
    }
  }
  return null;
}

/** Joins the revealed layers in texture order. */
export function composition(cards: Map<string, string>): string {
  return strata.map((s) => cards.get(s.id)).filter(Boolean).join('\n<hr>\n');
}

export function total(): number {
  return strata.length;
}
