// Keeps names in hidden update blocks from waking lorebook entries.
//
// Upstream takes those blocks out of the history before SillyTavern scans it. Lumiverse scans first and shows an
// extension the prompt afterwards, but it asks extensions which entries to leave out this time. So this works out
// what the chat wakes as it is and what it wakes without the hidden blocks, and names the difference.
//
// The host does not tell everything a scan depends on. Wherever something is unknown, the reading without the
// blocks counts an entry as awake, so an entry is only left out when nothing the reader sees could wake it:
// - "force case sensitive" and "force whole words" make matches rarer, so without them more counts as awake;
// - an entry with a chance counts as awake;
// - text a reader has excluded from the scan (wi-exclude) counts as scanned;
// - a "not" key only keeps an entry asleep when a message surely holds it.
import type { WorldInfoInterceptorEntryDTO as LoreEntry } from 'lumiverse-spindle-types';

/** What is only known by looking an entry up: whether it is found by meaning too, and its counters. */
export interface LoreState { vectorized: boolean; stickyLeft: number; cooldownLeft: number; delayCount: number }

export interface ScanInput {
  entries: readonly LoreEntry[];
  /** Every message of the scan, oldest first: its text as it is, and without its hidden blocks. */
  messages: readonly { text: string; shown: string }[];
  scanDepth: number | null;
  passes: number;
  /** Some entry of this chat is cooling down, so every entry that is woken has to be looked up. */
  cooling: boolean;
  /** Null: this entry could not be looked up, so it is left alone. */
  look(entry: LoreEntry): Promise<LoreState | null>;
}

const wordAt = (text: string, at: number) => at >= 0 && at < text.length && /\w/.test(text[at]!);
/** A word begins or ends at this place. */
const edge = (text: string, at: number) => wordAt(text, at - 1) !== wordAt(text, at);

/** Lower case, letter by letter, with the place each letter came from where that is not the same. */
function lower(text: string): { text: string; from: number[] | null } {
  if (!/[^\x00-\x7f]/.test(text)) return { text: text.toLowerCase(), from: null };
  let out = '';
  const from: number[] = [];
  let at = 0;
  for (const letter of text) {
    const small = letter.toLowerCase();
    out += small;
    for (let i = 0; i < small.length; i++) from.push(at + Math.min(i, letter.length - 1));
    at += letter.length;
  }
  from.push(at);
  return { text: out, from: out.length === text.length ? null : from };
}

interface Key { entry: number; second: boolean; index: number; text: string; cased: boolean; whole: boolean }
/** What has been found for one entry: a first key, which second keys, and those found however the scan is set. */
interface Found { first: boolean; second: Set<number>; sure: Set<number> }
type Finds = Map<number, Found>;

/** Keys by their letters: following a text letter by letter from one place finds every key that stands there. */
class Letters {
  private next = new Map<number, Letters>();
  private keys: Key[] = [];
  get empty(): boolean { return !this.next.size; }
  add(key: Key): void {
    let node: Letters = this;
    for (let i = 0; i < key.text.length; i++) {
      const code = key.text.charCodeAt(i);
      let child = node.next.get(code);
      if (!child) node.next.set(code, child = new Letters());
      node = child;
    }
    node.keys.push(key);
  }
  find(text: string, found: (key: Key, at: number) => void): void {
    for (let start = 0; start < text.length; start++) {
      let node = this.next.get(text.charCodeAt(start));
      for (let at = start + 1; node; at++) {
        for (const key of node.keys) found(key, start);
        node = at < text.length ? node.next.get(text.charCodeAt(at)) : undefined;
      }
    }
  }
}

/** Looks for the keys of many entries in one pass over a text. */
class Scanner {
  private cased = new Letters();
  private uncased = new Letters();
  private patterns: { key: Key; loose: RegExp; strict: RegExp }[] = [];
  private depths: number[];

  constructor(private entries: readonly LoreEntry[], scanDepth: number | null) {
    this.depths = entries.map(entry => { const depth = entry.scan_depth ?? scanDepth; return depth === null || depth <= 0 ? Infinity : depth; });
    entries.forEach((entry, at) => {
      if (entry.constant || entry.disabled || !entry.key.length) return;
      for (const second of [false, true]) (second ? entry.keysecondary : entry.key).forEach((text, index) => {
        if (!text) return;
        const key: Key = { entry: at, second, index, text, cased: entry.case_sensitive, whole: entry.match_whole_words };
        if (entry.use_regex) {
          try { this.patterns.push({ key, loose: new RegExp(text, entry.case_sensitive ? '' : 'i'), strict: new RegExp(text) }); } catch { /* The host skips it as well. */ }
          return;
        }
        if (!key.cased) key.text = lower(text).text;
        (key.cased ? this.cased : this.uncased).add(key);
      });
    });
  }

  /** age: how many messages came after this one; -1 for the text of an entry, which is in reach of every entry. */
  scan(text: string, age: number, finds: Finds[]): void {
    if (!text) return;
    // Part of such a message may be left out of the scan, so nothing in it is sure.
    const certain = age >= 0 && !/wi[-_]exclude/i.test(text);
    const found = (key: Key, sure: boolean) => {
      for (const list of finds) {
        let item = list.get(key.entry);
        if (!item) list.set(key.entry, item = { first: false, second: new Set(), sure: new Set() });
        if (!key.second) item.first = true; else { item.second.add(key.index); if (sure) item.sure.add(key.index); }
      }
    };
    const search = (letters: Letters, source: string, from: number[] | null) => letters.find(source, (key, at) => {
      if (age >= this.depths[key.entry]!) return;
      const begin = from ? from[at]! : at, end = from ? from[at + key.text.length]! : at + key.text.length;
      const word = edge(text, begin) && edge(text, end);
      if (key.whole && !word) return;
      found(key, certain && key.second && word && text.slice(begin, end) === this.entries[key.entry]!.keysecondary[key.index]);
    });
    if (!this.cased.empty) search(this.cased, text, null);
    if (!this.uncased.empty) { const small = lower(text); search(this.uncased, small.text, small.from); }
    for (const { key, loose, strict } of this.patterns) {
      if (age < this.depths[key.entry]! && loose.test(text)) found(key, certain && strict.test(text));
    }
  }
}

/** Whether the keys that were found wake an entry. In doubt they do. */
function keysWake(entry: LoreEntry, { first, second, sure }: Found): boolean {
  if (!first) return false;
  const all = entry.keysecondary.length;
  if (!entry.selective || !all) return true;
  switch (entry.selective_logic) {
    case 0: return second.size === all;
    case 1: return sure.size === 0;
    case 2: return second.size > 0;
    case 3: return sure.size < all;
    default: return true;
  }
}

/** The entries that only hidden blocks wake, to be left out of this one scan. */
export async function hiddenWakes({ entries, messages, scanDepth, passes, cooling, look }: ScanInput): Promise<string[]> {
  const scanner = new Scanner(entries, scanDepth);
  // First only the messages with hidden blocks: mostly nobody is named there who is not named in the open.
  const inBlocks: Finds = new Map(), beside: Finds = new Map(), last = messages.length - 1;
  messages.forEach(({ text, shown }, at) => { if (text !== shown) { scanner.scan(text, last - at, [inBlocks]); scanner.scan(shown, last - at, [beside]); } });
  const more = [...inBlocks].some(([at, item]) => { const open = beside.get(at); return !open || (item.first && !open.first) || [...item.second].some(index => !open.second.has(index)); });
  if (!more) return [];

  const whole: Finds = new Map(), open: Finds = new Map();
  messages.forEach(({ text, shown }, at) => {
    if (text === shown) scanner.scan(text, last - at, [whole, open]);
    else { scanner.scan(text, last - at, [whole]); scanner.scan(shown, last - at, [open]); }
  });

  const states = new Map<number, LoreState | null>(), leftOut = new Set<number>();
  /** Everything one scan wakes, with the pass that does: 0 from the messages, then from what woken entries say themselves. */
  function wakes(from: Finds, without: ReadonlySet<number>): Map<number, number> {
    const finds: Finds = new Map([...from].map(([at, item]) => [at, { first: item.first, second: new Set(item.second), sure: new Set(item.sure) }]));
    const matched = new Map<number, number>(), feeds = (at: number) => !!entries[at]!.content && !entries[at]!.prevent_recursion;
    let news = entries.flatMap((entry, at) => entry.constant && !entry.disabled && feeds(at) ? [at] : []);
    for (let pass = 0; pass <= passes; pass++) {
      if (pass > 0) {
        if (!news.length) break;
        for (const at of news) scanner.scan(entries[at]!.content, -1, [finds]);
        news = [];
      }
      for (const [at, item] of finds) {
        const entry = entries[at]!, state = states.get(at);
        if (matched.has(at) || without.has(at) || (state?.cooldownLeft ?? 0) > 0) continue;
        if (pass === 0 ? entry.delay_until_recursion : entry.exclude_recursion) continue;
        if (!keysWake(entry, item)) continue;
        matched.set(at, pass);
        // One that has to match several turns in a row says nothing yet.
        if (entry.delay > 1 && state && state.delayCount + 1 < entry.delay) continue;
        if (feeds(at)) news.push(at);
      }
      if (!news.length && pass > 0) break;
    }
    return matched;
  }

  for (;;) {
    const shown = wakes(open, new Set()), now = wakes(whole, leftOut);
    const all = [...now].filter(([at]) => !shown.has(at) && !(states.has(at) && kept(states.get(at)!)));
    // The first ones only: what these would wake in turn may stay asleep by itself.
    const first = Math.min(...all.map(([, pass]) => pass)), extra = all.flatMap(([at, pass]) => pass === first ? [at] : []);
    const counted = (at: number) => cooling || entries[at]!.delay > 1;
    const ask = [...new Set([...extra, ...[...shown.keys(), ...now.keys()].filter(counted)])].filter(at => !states.has(at));
    if (ask.length) {
      await Promise.all(ask.map(async at => { states.set(at, await look(entries[at]!).catch(() => null)); }));
      continue; // What was learned can change both readings.
    }
    if (!extra.length) return [...leftOut].map(at => entries[at]!.id);
    for (const at of extra) leftOut.add(at);
  }
}
/** Never left out: one that is found by meaning as well, one that stays on from an earlier turn, and an unknown one. */
const kept = (state: LoreState | null) => state === null || state.vectorized || state.stickyLeft > 0;
