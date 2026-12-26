// The vault: a reply's hidden update blocks, kept beside the stored reply instead of in it.
// From an earlier build and not used by the extension; kept on purpose (docs/NEXT.md).
//
// A split only cuts pieces out and remembers where each stood, so joining an unchanged reply gives back
// exactly the text the story model wrote. When the stored text was continued or edited since, the pieces
// go back in a form every upstream reader still finds. Whatever is not understood is not split.
import { locateHiddenBlocks, tagPlaces } from '#up/ui/reply-blocks.js';
import { stripHiddenHistory } from '#up/history-filter.js';

/** `at`: where the piece stood, counted in the text that is left. */
export interface VaultCut { at: number; text: string }
/** len and hash: the text that was left, to see later whether it still stands there. */
export interface VaultEntry { len: number; hash: string; cuts: VaultCut[] }
/** What this extension keeps on a message, by the date of the swipe each entry belongs to. */
export interface VaultData { v: 1; kept: Record<string, VaultEntry> }

const MAX_TEXT = 100000; // upstream reads nothing in a longer reply
/** Marks a comment that joinReply made. Notebook keys count a comment that holds only the block, so it must hold more. */
const MARK = 'kept';

export function hashText(text: string): string {
  const pass = (seed: number) => {
    let h = seed >>> 0;
    for (let i = 0; i < text.length; i++) { h ^= text.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; }
    return h.toString(16).padStart(8, '0');
  };
  return pass(2166136261) + pass(0x9747b28c);
}

interface Span { start: number; end: number }
const blank = (text: string) => !text.trim();
const inside = (outer: Span, inner: Span) => inner.start >= outer.start && inner.end <= outer.end;

/** The text of `area` without the spans that lie in it. */
function rest(source: string, area: Span, spans: Span[]): string {
  let out = '', at = area.start;
  for (const span of spans) if (inside(area, span)) { out += source.slice(at, span.start) + ' '; at = span.end; }
  return out + source.slice(at, area.end);
}

/** Spans in order; null when two overlap without one holding the other. */
function tidy(spans: Span[]): Span[] | null {
  const out: Span[] = [];
  for (const span of [...spans].sort((a, b) => a.start - b.start || b.end - a.end)) {
    const last = out.at(-1);
    if (last && inside(last, span)) continue;
    if (last && span.start < last.end) return null;
    out.push(span);
  }
  return out;
}

/** Whole comments and <Blocks> envelopes that hold nothing but cut pieces go with them. */
function widen(source: string, spans: Span[]): Span[] | null {
  for (let round = 0; round < 4; round++) {
    const holders: Span[] = [];
    for (const [pattern, open, close] of [[/<!--[\s\S]*?-->/g, 4, 3], [/<Blocks>[\s\S]*?<\/Blocks>/g, 8, 9]] as const) {
      for (const match of source.matchAll(pattern)) {
        const whole = { start: match.index, end: match.index + match[0].length };
        const inner = { start: whole.start + open, end: whole.end - close };
        if (!spans.some(span => inside(inner, span))) continue;
        const left = rest(source, inner, spans).trim();
        if (left === '' || left === MARK) holders.push(whole);
      }
    }
    // A comment that never closes: the model left out its end, or the reply was cut off.
    const open = source.lastIndexOf('<!--');
    if (open >= 0 && source.indexOf('-->', open) < 0) {
      const tail = { start: open + 4, end: source.length };
      const left = rest(source, tail, spans).trim();
      if ((left === '' || left === MARK) && spans.some(span => inside(tail, span))) holders.push({ start: open, end: source.length });
      else if (!spans.some(span => inside(span, { start: open, end: source.length }))) return null;
    }
    const next = tidy([...spans, ...holders]);
    if (!next) return null;
    if (next.length === spans.length && next.every((span, i) => span.start === spans[i]!.start && span.end === spans[i]!.end)) return next;
    spans = next;
  }
  return spans;
}

const inComment = (source: string, at: number) => source.lastIndexOf('<!--', at - 1) > source.lastIndexOf('-->', at - 1);

/**
 * Takes the empty lines a cut would leave behind. Null when it would glue two words together.
 * known: pieces that were cut before. They go as they went, so what stands around them does not change.
 */
function trimGaps(source: string, spans: Span[], known: Span[]): Span[] | null {
  const old = (span: Span) => known.find(piece => inside(piece, span));
  // Pieces with nothing but space between them are one.
  const joined: Span[] = [];
  for (const found of spans) {
    const span = old(found) ?? found;
    const last = joined.at(-1);
    if (last && blank(source.slice(last.end, span.start))) last.end = Math.max(last.end, span.end); else joined.push({ ...span });
  }
  return joined.every(span => {
    // Inside a comment the reader sees no gap.
    if (inComment(source, span.start) || known.some(piece => piece.start === span.start && piece.end === span.end)) return true;
    let before = span.start, after = span.end;
    while (before > 0 && /\s/.test(source[before - 1]!)) before--;
    while (after < source.length && /\s/.test(source[after]!)) after++;
    // A closing mark whose opening one is missing ends nothing.
    if (/^\s*-->\s*$/.test(source.slice(span.end))) after = source.length;
    if (after === source.length) { span.start = before; span.end = after; return true; }
    if (before === 0) { span.end = after; return true; }
    if (before === span.start && after === span.end) return false;
    // One gap stays, the one with a line break when there is one.
    if (before < span.start && after > span.end) {
      if (source.slice(before, span.start).includes('\n') || !source.slice(span.end, after).includes('\n')) span.end = after; else span.start = before;
    }
    return true;
  }) ? joined : null;
}

/** What a reader sees, for comparing two versions of a reply. Gaps are trimGaps' business. */
const prose = (text: string, tags: string[]) => {
  const chat = [{ is_user: false, mes: text }];
  stripHiddenHistory(chat, 'normal', tags);
  return chat[0]!.mes.replace(/<!--(?:\s*kept\b)?|-->|<\/?Blocks>/g, '').replace(/\s+/g, '');
};

/**
 * The reply without its hidden blocks, and what was taken out. customTags: the chat's own blocks.
 * pieces: where joinPieces put what had been taken out before.
 * Null when there is nothing to take out, or when anything about the reply is unusual.
 */
export function splitReply(mes: string, customTags: string[] = [], pieces: readonly Span[] = []): { text: string; entry: VaultEntry } | null {
  if (typeof mes !== 'string' || !mes || mes.length > MAX_TEXT || !mes.includes('</')) return null;
  const located = locateHiddenBlocks(mes);
  // Upstream counts in the text with plain line ends; `real` leads back to the text as it is.
  const real: number[] = [];
  let source = '';
  if (mes.includes('\r')) {
    for (let i = 0; i < mes.length; i++) {
      if (mes[i] === '\r') { real.push(i); source += '\n'; if (mes[i + 1] === '\n') i++; } else { real.push(i); source += mes[i]; }
    }
    real.push(mes.length);
  } else source = mes;
  if (located && located.source !== source) return null;
  const spans: Span[] = (located?.found ?? []).filter((item: any) => !item.inner).map(({ start, end }: Span) => ({ start, end }));
  // A custom block counts as ours only where the reader does not see it: a card may draw a panel with that tag.
  for (const tag of customTags) for (const place of tagPlaces(source, tag)) if (place.hidden) spans.push({ start: place.start, end: place.end });
  if (!spans.length) return null;
  const ordered = tidy(spans), wide = ordered && widen(source, ordered), cuts = wide && trimGaps(source, wide, real.length ? [] : [...pieces]);
  if (!cuts) return null;

  const at = (index: number) => real.length ? real[index]! : index;
  const entry: VaultEntry = { len: 0, hash: '', cuts: [] };
  let text = '', from = 0;
  for (const { start, end } of cuts) {
    text += mes.slice(from, at(start));
    entry.cuts.push({ at: text.length, text: mes.slice(at(start), at(end)) });
    from = at(end);
  }
  text += mes.slice(from);
  entry.len = text.length;
  entry.hash = hashText(text);

  // An empty reply would look like one still being written. The rest proves the split before it is used.
  if (blank(text) || joinReply(text, entry) !== mes) return null;
  if (locateHiddenBlocks(text) || customTags.some(tag => tagPlaces(text, tag).some((place: any) => place.hidden))) return null;
  if (prose(text, customTags) !== prose(mes, customTags)) return null;
  return { text, entry };
}

/** Whether the text is still the one that was left, or that text with more after it. */
export const fits = (text: string, entry: VaultEntry) => text.length >= entry.len && hashText(text.slice(0, entry.len)) === entry.hash;

const isEntry = (value: any): value is VaultEntry => !!value && Number.isSafeInteger(value.len) && value.len >= 0 && typeof value.hash === 'string'
  && Array.isArray(value.cuts) && value.cuts.length > 0 && value.cuts.every((cut: any) => Number.isSafeInteger(cut?.at) && cut.at >= 0 && cut.at <= value.len && typeof cut.text === 'string');

/** A piece as it is read anywhere in a reply: a block that stood bare, or in the final <Blocks>, moves into a comment. */
function hiddenForm(piece: string): string {
  const wrap = (part: string) => {
    const body = part.replace(/<!--|-->/g, '').trim();
    return body ? `\n<!-- ${MARK}\n${body}\n-->\n` : part.replace(/<!--|-->/g, '');
  };
  const plain = piece.replace(/<\/?Blocks>/g, '');
  let out = '', at = 0;
  for (const match of plain.matchAll(/<!--[\s\S]*?-->/g)) { out += wrap(plain.slice(at, match.index)) + match[0]; at = match.index + match[0].length; }
  return out + wrap(plain.slice(at));
}

/** The reply as the story model wrote it, and where the pieces from the vault stand in it. */
export function joinPieces(text: string, entry: VaultEntry | null | undefined): { text: string; pieces: Span[] } {
  if (!isEntry(entry)) return { text, pieces: [] };
  if (fits(text, entry)) {
    const whole = text.length === entry.len, pieces: Span[] = [];
    let out = '', from = 0;
    for (const cut of entry.cuts) {
      out += text.slice(from, cut.at);
      from = cut.at;
      // A Continue that began before the reply was split has saved the whole text again.
      if (!whole && text.startsWith(cut.text, cut.at)) continue;
      // Once something follows, a bare block followed by prose is no update to upstream.
      const piece = whole || inComment(out, out.length) ? cut.text : hiddenForm(cut.text);
      pieces.push({ start: out.length, end: out.length + piece.length });
      out += piece;
    }
    return { text: out + text.slice(from), pieces };
  }
  // Edited since. The pieces go before the first block the text has itself, so the updates keep their order.
  const missing = entry.cuts.filter(cut => !text.includes(cut.text.trim())).map(cut => hiddenForm(cut.text).trim()).filter(Boolean);
  if (!missing.length) return { text, pieces: [] };
  const source = text.replace(/\r\n?/g, '\n');
  const envelope = source.trimEnd().endsWith('</Blocks>') ? source.lastIndexOf('<Blocks>') : -1;
  const first = locateHiddenBlocks(source)?.found[0]?.start ?? -1;
  let at = source.length;
  if (envelope >= 0) at = envelope;
  if (first >= 0) at = Math.min(at, inComment(source, first) ? source.lastIndexOf('<!--', first) : first);
  const piece = `\n${missing.join('\n')}\n`;
  return { text: source.slice(0, at) + piece + source.slice(at), pieces: [{ start: at, end: at + piece.length }] };
}
export const joinReply = (text: string, entry: VaultEntry | null | undefined): string => joinPieces(text, entry).text;

export function readVault(value: unknown): VaultData | null {
  const data = value as VaultData | null;
  return data && data.v === 1 && data.kept && typeof data.kept === 'object' && !Array.isArray(data.kept) ? data : null;
}

/**
 * The entry that belongs to one swipe. Swipes made in the same second share a date: then the text itself
 * has to say which one it is, and failing that it is the first, since only a swipe alone with its date is split.
 */
export function entryFor(vault: VaultData | null, swipes: readonly (string | null)[], dates: readonly number[], index: number): VaultEntry | null {
  const date = dates[index], entry = date === undefined ? null : vault?.kept[String(date)];
  if (!isEntry(entry)) return null;
  const twins = dates.flatMap((other, i) => other === date ? [i] : []);
  if (twins.length < 2) return entry;
  const fitting = twins.filter(i => typeof swipes[i] === 'string' && fits(swipes[i]!, entry));
  return (fitting.length ? fitting[0] : twins[0]) === index ? entry : null;
}

/** The vault with one swipe's entry set, and without those of swipes that are gone. */
export function withEntry(vault: VaultData | null, dates: readonly number[], index: number, entry: VaultEntry): VaultData {
  const here = new Set(dates.map(String));
  return { v: 1, kept: { ...Object.fromEntries(Object.entries(vault?.kept ?? {}).filter(([date]) => here.has(date))), [String(dates[index])]: entry } };
}
