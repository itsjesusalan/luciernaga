/** Formats plain text into display markup: headings, emphasis, lists, quotes, dividers. */
export function compose(text: string): string {
  const escape = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const inline = (s: string) => escape(s)
    .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
    .replace(/\*(.+?)\*/g, '<em>$1</em>');
  const out: string[] = [];
  let paragraph: string[] = [], list: string[] = [], quote: string[] = [];
  const flush = () => {
    if (paragraph.length) out.push('<p>' + paragraph.map(inline).join('<br>') + '</p>');
    if (list.length) out.push('<ul>' + list.map((x) => '<li>' + inline(x) + '</li>').join('') + '</ul>');
    if (quote.length) out.push('<blockquote>' + quote.map(inline).join('<br>') + '</blockquote>');
    paragraph = []; list = []; quote = [];
  };
  for (const line of text.split('\n')) {
    let m: RegExpMatchArray | null;
    if (!line.trim()) flush();
    else if (/^-{3,}\s*$/.test(line)) { flush(); out.push('<hr>'); }
    else if ((m = line.match(/^(#{1,3}) +(.*)/))) {
      flush(); out.push('<h' + m[1].length + '>' + inline(m[2]) + '</h' + m[1].length + '>');
    }
    else if ((m = line.match(/^[-*] +(.*)/))) { if (!list.length) flush(); list.push(m[1]); }
    else if ((m = line.match(/^> ?(.*)/))) { if (!quote.length) flush(); quote.push(m[1]); }
    else { if (list.length || quote.length) flush(); paragraph.push(line); }
  }
  flush();
  return out.join('\n');
}
