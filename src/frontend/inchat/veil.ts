// What a reply writes for the trackers is not for the player to read, also while it streams in and when it was cut off.
//
// What Lumiverse does with it (checked against its MessageContent):
// - `<!--` at the start of a line hides everything up to `-->`, also before the `-->` has come.
// - `<!--` after other text on its line is shown as text when the comment has an empty line in it, or no end yet.
//   The block tags are dropped, their lines stay. So does a finished reply.
// - A block outside a comment loses its tags and shows its lines.
// Tag interceptors take the blocks themselves out, before anything is drawn. What is left, comments that became text
// and a last block without its end, is taken out of the drawn message before it is painted. Only what is shown
// changes; the reply itself stays as it was written.
import type { SpindleFrontendContext } from 'lumiverse-spindle-types';
import { HIDDEN_BLOCK_TAGS } from '#up/ui/reply-blocks.js';
import { endsHidden } from '#up/ui/reply-veil.js';
import type { RadianceClient, StMessage } from '../../shared/contract.ts';
import type { ChatList } from './chat-list.ts';

// Upstream's UPDATE_TAG, and the thoughts, which the bar under the reply shows. Choices, a character sheet and a
// World_State outside a comment can be a character card's own panel and stay, as in upstream. So does <Blocks>:
// Lumiverse drops the tag, and what the story was asked to show in it can be read.
const UPDATE = /^(?:[a-z]+_update|notebook|author_notebook|npc_inner_chatter)$/i;
export const VEILED_TAGS: string[] = [...(HIDDEN_BLOCK_TAGS as string[]), 'Author_Notebook'].filter(tag => UPDATE.test(tag));

const OPENER = new RegExp(`<(${VEILED_TAGS.join('|')})>`, 'gi');
/** What a reply holds of a hidden block that was opened outside a comment and never closed, or null. */
export function openBlock(source: string): string | null {
  if (!source.includes('<')) return null;
  const lower = source.toLowerCase();
  for (const { 0: tag, 1: name, index } of source.matchAll(OPENER)) {
    if (!lower.includes(`</${name!.toLowerCase()}>`, index)) return source.slice(index + tag.length);
  }
  return null;
}

// Letters and digits only: drawing a text changes its marks, spaces and quotes, never these.
export const plain = (text: string): string => text.replace(/<[^<>]*>|<!--|-->/g, ' ').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');
/** Where the hidden end of a drawn reply starts, as a place in `shown`, or -1 when it is not there. Both as plain(). */
export function tailStart(shown: string, hidden: string): number {
  if (!hidden) return -1;
  if (shown.endsWith(hidden)) return shown.length - hidden.length;
  // A display regex or a macro changed some of it: its first words are enough, when there are enough of them.
  for (const size of [48, 24]) if (hidden.length >= size) { const at = shown.lastIndexOf(hidden.slice(0, size)); if (at >= 0) return at; }
  return -1;
}

interface Covered { texts: { node: Text; was: string; left: string }[]; boxes: { box: HTMLElement; was: string }[] }

export function attachVeil(ctx: SpindleFrontendContext, client: RadianceClient, list: ChatList): () => void {
  const undo: (() => void)[] = [];
  for (const tagName of VEILED_TAGS) try { undo.push(ctx.messages.registerTagInterceptor({ tagName, removeFromMessage: true }, () => {})); } catch (error) { console.warn('[Radiance Within] A hidden block may show while a reply is written.', error); }

  // ------------------------------------------------ the text of each reply --
  // From Lumiverse's own events first: they come together with the drawn text, and the core hears of it later.
  const fresh = new Map<string, string>();
  const known = (id: string): { text: string | null; own: boolean } => {
    const message = (client.core?.getContext().chat as StMessage[] | undefined)?.find(item => item.lumiId === id);
    return { text: fresh.get(id) ?? message?.mes ?? null, own: message?.is_user === true };
  };
  // A reply that is about to be written is announced with an empty text.
  const keep = (id: unknown, text: unknown) => { if (typeof id !== 'string' || typeof text !== 'string' || !text) return; fresh.delete(id); fresh.set(id, text); if (fresh.size > 50) fresh.delete(fresh.keys().next().value!); };
  // Which message is being written into, for as long as it is; what is known of its text is older than what is shown.
  const writing = new Map<string, string | null>();
  for (const event of ['GENERATION_STARTED', 'GENERATION_IN_PROGRESS']) undo.push(ctx.events.on(event, (payload: any) => { if (typeof payload?.generationId === 'string') writing.set(payload.generationId, payload.targetMessageId ?? null); }));
  for (const event of ['GENERATION_ENDED', 'GENERATION_STOPPED']) undo.push(ctx.events.on(event, (payload: any) => {
    // A stop names no message.
    keep(payload?.messageId ?? writing.get(payload?.generationId), payload?.content);
    writing.delete(payload?.generationId);
  }));
  const isWritten = (id: string) => [...writing.values()].includes(id) || client.core?.snapshot.generating === true && client.core.snapshot.messages.at(-1)?.lumiId === id;
  for (const event of ['MESSAGE_SENT', 'MESSAGE_EDITED', 'MESSAGE_SWIPED']) undo.push(ctx.events.on(event, (payload: any) => keep(payload?.message?.id, payload?.message?.content)));

  // ------------------------------------------------------------- covering --
  const covered = new WeakMap<Element, Covered>();
  const areaOf = (row: Element) => row.querySelector('[data-component="MessageContent"]') ?? row;
  function uncover(area: Element) {
    const now = covered.get(area);
    if (!now) return;
    covered.delete(area);
    for (const { node, was, left } of now.texts) if (node.isConnected && node.data === left) node.data = was;
    for (const { box, was } of now.boxes) box.style.display = was;
  }
  function cover(row: Element) {
    const area = areaOf(row), id = ctx.dom.getMessageId(row);
    if (!id) return;
    uncover(area);
    const { text: source, own } = known(id);
    if (own) return;
    const hidden = source ? openBlock(source) : null;
    if (hidden === null && !(area.textContent ?? '').includes('<!--')) return;
    // The text as it stands on the page, without code, buttons and what extensions put there.
    const nodes: { at: number; node: Text }[] = [], walker = document.createTreeWalker(area, NodeFilter.SHOW_TEXT);
    let shown = '';
    for (let node = walker.nextNode() as Text | null; node; node = walker.nextNode() as Text | null) {
      if (node.parentElement?.closest('pre, code, button, textarea, [data-spindle-inj-id]')) continue;
      nodes.push({ at: shown.length, node });
      shown += node.data;
    }
    const spans: [number, number][] = [];
    // Comments that became text, whatever is in them.
    for (let at = shown.indexOf('<!--'); at >= 0;) {
      const end = shown.indexOf('-->', at);
      if (end >= 0) { spans.push([at, end + 3]); at = shown.indexOf('<!--', end); continue; }
      // Without an end, unless the finished reply is known to go on with something else (it writes about "<!--").
      if (source === null || isWritten(id) || endsHidden(source)) spans.push([at, shown.length]);
      break;
    }
    if (hidden !== null) {
      // Each plain letter's place in the shown text.
      const places: number[] = [];
      let letters = '';
      for (let i = 0; i < shown.length;) {
        const size = shown.codePointAt(i)! > 0xffff ? 2 : 1, one = plain(shown.slice(i, i + size));
        for (let n = 0; n < one.length; n++) places.push(i);
        letters += one; i += size;
      }
      const at = tailStart(letters, plain(hidden));
      if (at >= 0) spans.push([places[at]!, shown.length]);
    }
    if (spans.length) hide(area, nodes, spans);
  }
  function hide(area: Element, nodes: { at: number; node: Text }[], spans: [number, number][]) {
    const now: Covered = { texts: [], boxes: [] };
    for (const { at, node } of nodes) {
      const was = node.data;
      let left = '';
      for (let i = 0; i < was.length; i++) if (!spans.some(([from, to]) => at + i >= from && at + i < to)) left += was[i];
      if (left === was) continue;
      now.texts.push({ node, was, left });
      node.data = left;
      // What held only that takes no room either.
      for (let box = node.parentElement; box && box !== area && area.contains(box); box = box.parentElement) {
        if (box.textContent?.trim() || box.querySelector('img, video, audio, button')) break;
        now.boxes.push({ box, was: box.style.display });
        box.style.display = 'none';
      }
    }
    covered.set(area, now);
  }
  undo.push(list.onChange(touched => { for (const row of touched) cover(row); }));
  return () => {
    for (const stop of undo) stop();
    for (const { row } of list.rows()) uncover(areaOf(row));
  };
}
