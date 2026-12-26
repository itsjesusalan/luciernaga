/** Stable short identifier for a local source name, without exposing the name itself. */
export function idOf(name: string): string {
  let h = 2166136261;
  for (const char of name) h = Math.imul(h ^ char.codePointAt(0)!, 16777619);
  return (h >>> 0).toString(16).padStart(8, '0');
}
