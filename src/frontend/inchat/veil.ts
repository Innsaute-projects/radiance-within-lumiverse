// What a reply writes for the trackers is not for the player to read: not while it streams in, and not in a finished
// reply either, whether it is whole, was cut off, or left the HTML comment out. A port of upstream's ui/reply-veil.js.
// Only what is shown changes; the reply itself stays as it was written, and its editor shows all of it.
//
// What Lumiverse does with it (checked against its MessageContent):
// - `<!--` at the start of a line hides everything up to `-->`, also when there is no `-->`.
// - `<!--` after other text on its line is shown as text when the comment has an empty line in it, or no end.
// - A block outside a comment loses its tags and shows its lines.
// So two things work together. Tag interceptors take whole blocks out before Lumiverse draws them. What is left,
// comments that became text and a last block without its end, is taken out of the drawn message before it is painted.
// Such a block ends where its paragraph does, as in SillyTavern: what follows an empty line is shown.
import type { SpindleFrontendContext } from 'lumiverse-spindle-types';
import { HIDDEN_BLOCK_TAGS } from '#up/ui/reply-blocks.js';
import { endsHidden } from '#up/ui/reply-veil.js';
import type { RadianceClient, StMessage } from '../../shared/contract.ts';
import type { ChatList } from './chat-list.ts';
import { drawnFrom } from './drawn-from.ts';

// Upstream's UPDATE_TAG. Everything else outside a comment can be a character card's own panel (choices, a character
// sheet, a World_State) or the <Blocks> envelope, and stays.
const UPDATE = '[a-z]+_update|notebook|author_notebook';
const IS_UPDATE = new RegExp(`^(?:${UPDATE})$`, 'i');
export const VEILED_TAGS: string[] = [...(HIDDEN_BLOCK_TAGS as string[]), 'Author_Notebook'].filter(tag => IS_UPDATE.test(tag));
const markup = /<!--[\s\S]*?-->|<[^<>]*>/g;
/** A one-turn update, whose body is JSON, is for the reader. */
const isReadable = (body: string) => /^\s*\[/.test(body.replace(markup, ''));
const WHOLE = new RegExp(`<(${UPDATE})\\b[^<>]*>([\\s\\S]*?)</\\1>`, 'gi');
const OPENER = new RegExp(`<(?:${UPDATE})\\b[^<>]*>`, 'gi');
// The beginning of a tag or a comment at the end of a text. SillyTavern's page never shows one.
const HALF_TAG = /<(?:!-?|\/?[a-z_]\w*)$/i;

/** The names of the update blocks in a reply, also of one that has only begun. */
export const updateNames = (source: string): string[] => source.includes('<') ? [...new Set([...source.matchAll(OPENER)].map(({ 0: tag }) => /\w+/.exec(tag)![0].toLowerCase()))] : [];
/** What the whole blocks with one of these names hold, outside comments. */
export const wholeBlocks = (source: string, names: string[]): string[] => [...source.replace(/<!--[\s\S]*?-->/g, '').matchAll(WHOLE)].filter(({ 1: name, 2: body }) => names.includes(name!.toLowerCase()) && !isReadable(body!)).map(match => match[2]!);
export interface OpenBlock { before: string; body: string; readable: boolean }
/** The last block of a reply when it has no end and stands outside a comment: what is before it, and what it holds. */
export function openBlock(source: string): OpenBlock | null {
  if (!source.includes('<')) return null;
  const rest = source.replace(/<!--[\s\S]*?-->/g, '').replace(WHOLE, (all, _name, body) => isReadable(body) ? all : '');
  for (const { 0: tag, index } of rest.matchAll(OPENER)) {
    const name = /\w+/.exec(tag)![0], body = rest.slice(index + tag.length);
    if (!body.toLowerCase().includes(`</${name.toLowerCase()}>`)) return { before: rest.slice(0, index), body, readable: isReadable(body) };
  }
  return null;
}

/** What a block without its end takes with it: SillyTavern's page closes it with the paragraph it began in. */
export const firstParagraph = (body: string): string => body.split(/\r?\n[ \t]*\r?\n/, 1)[0]!;

// Letters and digits only: drawing a text changes its marks, spaces and quotes, never these.
export const plain = (text: string): string => text.replace(/<[^<>]*>|<!--|-->/g, ' ').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');
// How much must be the same before a place is taken for the right one.
const SURE = 12;
/**
 * Where the open block at the end of a drawn reply starts, as a place in `shown`, or -1 when nothing of it is there.
 * All three as plain() gives them. `behind`: the page can lack the last of the text, as while a reply streams in.
 */
export function tailStart(shown: string, before: string, body: string, behind = false): number {
  if (!body) return -1;
  if (!behind && shown.endsWith(body)) return shown.length - body.length;
  for (let size = Math.min(shown.length, body.length); size > 0; size--) {
    const at = shown.length - size;
    if (!shown.endsWith(body.slice(0, size))) continue;
    // A few letters can also be the end of the story itself: then what is before them says which it is.
    if (size >= SURE || (at < SURE ? before.endsWith(shown.slice(0, at)) : before.endsWith(shown.slice(at - SURE, at)))) return at;
  }
  // A display regex or a macro changed some of it: its first words, or the last words before it, are enough.
  for (const size of [48, 24, SURE]) if (body.length >= size) { const at = shown.lastIndexOf(body.slice(0, size)); if (at >= 0) return at; }
  for (const size of [48, 24, SURE]) if (before.length >= size) { const at = shown.lastIndexOf(before.slice(-size)); if (at >= 0) return at + size < shown.length ? at + size : -1; }
  return before ? -1 : 0;
}

interface Covered { texts: { node: Text; was: string; left: string }[]; boxes: { box: HTMLElement; was: string }[] }
type Piece = { at: number; text: Text } | { at: number; box: HTMLElement };
// The text shown in a message area when the extension went, kept on the element: after an update, or off and on, the next
// instance is a fresh module and finds it there.
const LEFT = Symbol.for('radiance-within.left');
type LeftArea = Element & { [LEFT]?: string };

// The anchor Lumiverse leaves in place of a readable block has a size of its own; its text has the reply's.
const ANCHOR = ':host { display: block !important; aspect-ratio: auto !important; width: auto !important; } p { margin: 1em 0 0; } span { color: var(--lumiverse-prose-dialogue); }';

export function attachVeil(ctx: SpindleFrontendContext, client: RadianceClient, list: ChatList): () => void {
  const undo: (() => void)[] = [];

  // --------------------------------------------------------- whole blocks --
  // Lumiverse calls displaySlot with each block it takes out, while it draws. For a readable one an anchor is asked
  // for, and the text goes back in there: a tag interceptor cannot leave a block where it is by what it says.
  const slots = (ctx.host?.capabilities?.['message-tag-display-slot-v1'] ?? 0) >= 1, readable = new Map<string, string>(), taken = new Set<string>();
  function displaySlot({ content }: { content: string }) {
    if (!isReadable(content)) return null;
    const key = `rw-readable-${hash(content)}`;
    readable.set(key, content);
    // An anchor needs some shape. It is given its text's own before it is painted.
    return { key, aspectRatio: 10 };
  }
  function take(tagName: string): boolean {
    if (taken.has(tagName.toLowerCase())) return false;
    taken.add(tagName.toLowerCase());
    const options = { tagName, removeFromMessage: true, ...(slots ? { displaySlot } : {}) };
    try { undo.push(ctx.messages.registerTagInterceptor(options, () => {})); } catch (error) { console.warn('[Radiance Within] A hidden block may show while a reply is written.', error); }
    return true;
  }
  VEILED_TAGS.forEach(take);
  function fill(anchor: HTMLElement, text: string) {
    const root = anchor.shadowRoot ?? anchor.attachShadow({ mode: 'open' }), escape = (value: string) => value.replace(/&/g, '&amp;').replace(/</g, '&lt;');
    // As Lumiverse draws it by itself: one text up to an empty line, then paragraphs, with the dialogue color.
    const html = `<style>${ANCHOR}</style>${text.replace(markup, '').trim().split(/\n\s*\n/).map((part, index) => { const inner = escape(part).replace(/"[^"]*"/g, '<span>$&</span>'); return index ? `<p>${inner}</p>` : inner; }).join('')}`;
    if (root.innerHTML !== html) root.innerHTML = html;
  }
  // While a block comes in, Lumiverse says in its place that this extension is at work. SillyTavern shows nothing.
  const id = ctx.host?.extensionInstallationId, PENDING = `.spindle-message-tag-pending[data-spindle-extension-id="${id ?? ''}"]`;
  if (id) undo.push(ctx.dom.addStyle(`${PENDING} { display: none; }`));

  // ------------------------------------------------------------- covering --
  const covered = new WeakMap<Element, Covered>();
  function uncover(area: Element) {
    const now = covered.get(area);
    if (!now) return;
    covered.delete(area);
    for (const { node, was, left } of now.texts) if (node.isConnected && node.data === left) node.data = was;
    for (const { box, was } of now.boxes) box.style.display = was;
  }
  /**
   * The extension goes: what is covered stays off the page, as in upstream, which deletes it. Hidden boxes go for good:
   * Lumiverse makes new ones when it draws the message again, and would use a hidden one as it is. One that React made
   * is React's to remove.
   */
  function leave(area: Element) {
    const now = covered.get(area);
    if (!now) return;
    covered.delete(area);
    for (const { box, was } of now.boxes) if (Object.keys(box).some(name => name.startsWith('__reactFiber$'))) box.style.display = was; else box.remove();
    (area as LeftArea)[LEFT] = read(area).shown;
  }
  /** The text Lumiverse draws in this place, or else what the backend last said of the reply. */
  function told(area: Element, messageId: string | null): { source: string | null; own: boolean; writing: boolean } {
    const given = drawnFrom(area);
    if (given) return { source: given.content, own: given.isUser, writing: given.isStreaming };
    const chat: StMessage[] = client.core?.getContext().chat ?? [], message = chat.find(item => item.lumiId === messageId);
    const writing = messageId !== null && client.core?.snapshot.running?.writing === messageId;
    // What the backend said of a reply that is being written is behind what is shown of it.
    return { source: writing ? null : message?.mes ?? null, own: message?.is_user === true, writing };
  }
  function cover(row: Element) {
    // There is none while the reply is being edited: its editor shows everything.
    const area = row.querySelector('[data-component="MessageContent"]');
    if (!area) return;
    uncover(area);
    const { source, own, writing } = told(area, ctx.dom.getMessageId(row));
    if (source !== null && !source.includes('<')) return;
    for (const anchor of area.querySelectorAll<HTMLElement>('[data-spindle-tag-display-key^="rw-readable-"]')) { const text = readable.get(anchor.dataset.spindleTagDisplayKey!); if (text) fill(anchor, text); }
    // A kind of update block that no list names: Lumiverse takes it out from the next drawing on.
    const news = source === null ? [] : updateNames(source).filter(take), late = news.length ? wholeBlocks(source!, news) : [];

    const last = source === null ? null : openBlock(source), open = last?.readable ? null : last;
    // The anchor of a block that is still coming in is Lumiverse's note, which says nothing otherwise.
    if (writing && id) for (const note of area.querySelectorAll<HTMLElement>(PENDING)) { if (last?.readable) fill(note, last.body); else note.shadowRoot?.replaceChildren(); }
    if (!open && !late.length && !(area.textContent ?? '').includes('<')) return;
    const { pieces, shown } = read(area), spans: [number, number][] = [];
    // Still as an instance before this one left it: all of it is covered. Looked for again, a block that is gone from the
    // page could take the story behind it. Another text means that Lumiverse has drawn it anew.
    if ((area as LeftArea)[LEFT] === shown) return;
    delete (area as LeftArea)[LEFT];
    // Comments that became text, whatever is in them.
    if (source === null || source.includes('<!--')) for (let at = shown.indexOf('<!--'); at >= 0;) {
      const end = shown.indexOf('-->', at);
      if (end >= 0) { spans.push([at, end + 3]); at = shown.indexOf('<!--', end); continue; }
      // Without an end, upstream's rule: it holds nothing but blocks. Or the text has the end and the page not yet: what
      // is drawn can be behind it for some frames, also after the last word has come.
      if (source === null || source.indexOf('-->', source.lastIndexOf('<!--')) >= 0 || !own && endsHidden(source)) spans.push([at, shown.length]);
      break;
    }
    if (open || late.length) {
      // Each plain letter's place in the shown text.
      const places: number[] = [];
      let letters = '';
      for (let i = 0; i < shown.length;) {
        const size = shown.codePointAt(i)! > 0xffff ? 2 : 1, one = plain(shown.slice(i, i + size));
        for (let n = 0; n < one.length; n++) places.push(i);
        letters += one; i += size;
      }
      for (const body of late.map(plain)) { const at = body ? letters.indexOf(body) : -1; if (at >= 0) spans.push([places[at]!, places[at + body.length - 1]! + 1]); }
      const at = open ? tailStart(letters, plain(open.before), plain(open.body), writing) : -1;
      if (at >= 0) {
        const paragraph = firstParagraph(open!.body), size = plain(paragraph).length, to = at + size;
        // All of it, or up to the first letter of the next paragraph. An empty first paragraph hides nothing.
        if (paragraph === open!.body || size && to >= places.length) spans.push([places[at]!, shown.length]);
        else if (size) spans.push([places[at]!, places[to - 1]! + 1]);
      }
    }
    const half = HALF_TAG.exec(shown.trimEnd());
    if (half) spans.push([half.index, shown.length]);
    if (spans.length) hide(area, pieces, spans);
  }
  // The text as it stands on the page, without code, buttons and what extensions put there; and what takes room in it.
  function read(area: Element): { pieces: Piece[]; shown: string } {
    const pieces: Piece[] = [];
    let shown = '';
    const walk = (root: Element | ShadowRoot) => {
      const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT, node => node instanceof Element && node.matches('pre, code, button, textarea, style, [data-spindle-inj-id], .spindle-message-tag-pending') ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT);
      for (let node = walker.nextNode(); node; node = walker.nextNode()) {
        if (node instanceof Text) { pieces.push({ at: shown.length, text: node }); shown += node.data; } else if (node instanceof HTMLElement) {
          if (node.matches('br, hr, img, video, audio, [data-spindle-tag-display]')) pieces.push({ at: shown.length, box: node });
          // Lumiverse draws HTML with styles of its own in a shadow root.
          if (node.shadowRoot && node.matches('[data-lumiverse-html-island]')) walk(node.shadowRoot);
        }
      }
    };
    walk(area);
    return { pieces, shown };
  }
  function hide(area: Element, pieces: Piece[], spans: [number, number][]) {
    const now: Covered = { texts: [], boxes: [] }, end = pieces.reduce((most, piece) => 'text' in piece ? Math.max(most, piece.at + piece.text.length) : most, 0);
    const hidden = (at: number) => spans.some(([from, to]) => at >= from && at < to || at > from && to === end);
    // Once: a box found empty again, by a line break after its last words, would be recorded as hidden before.
    const away = (box: HTMLElement) => { if (box.style.display === 'none') return; now.boxes.push({ box, was: box.style.display }); box.style.display = 'none'; };
    for (const piece of pieces) {
      if ('box' in piece) { if (hidden(piece.at)) away(piece.box); continue; }
      const { at, text: node } = piece, was = node.data;
      let left = '';
      for (let i = 0; i < was.length; i++) if (!spans.some(([from, to]) => at + i >= from && at + i < to)) left += was[i];
      if (left === was) continue;
      now.texts.push({ node, was, left });
      node.data = left;
      // What held only that takes no room either.
      for (let box = node.parentElement; box && box !== area && area.contains(box); box = box.parentElement) {
        if (box.textContent?.trim() || box.querySelector('img, video, audio, button, [data-spindle-tag-display]')) break;
        away(box);
      }
    }
    covered.set(area, now);
  }

  undo.push(list.onChange(touched => { for (const row of touched) cover(row); }));
  return () => {
    for (const stop of undo.splice(0).reverse()) stop();
    for (const { row } of list.rows()) { const area = row.querySelector('[data-component="MessageContent"]'); if (area) leave(area); }
  };
}

const hash = (text: string): string => { let value = 2166136261; for (let i = 0; i < text.length; i++) value = Math.imul(value ^ text.charCodeAt(i), 16777619) >>> 0; return `${value.toString(36)}-${text.length}`; };
