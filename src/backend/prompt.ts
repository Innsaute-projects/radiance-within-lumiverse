// What happens to the assembled messages of a request. Pure: no host access.
import type { LlmMessageDTO, LlmMessagePartDTO } from 'lumiverse-spindle-types';
import { attachSecretFilter, stripHiddenHistory, withoutSecretBlocks } from '#up/history-filter.js';
import { ALL_HIDDEN_TAGS } from '#up/ui/reply-blocks.js';
import { EventSource, eventTypes } from '../compat/context';

/** Fields the host adds for interceptors; the published type does not name them all. */
export type PromptMessage = LlmMessageDTO & { __isChatHistory?: boolean; sourceMessageId?: string };
export const STORY_TYPES: readonly string[] = ['normal', 'swipe', 'regenerate', 'continue'];

/** One reply as upstream's history filter leaves it. */
export function strip(text: string, tags: string[]): string {
  const chat = [{ is_user: false, mes: text }];
  return stripHiddenHistory(chat, 'normal', tags) ? chat[0]!.mes : text;
}

/** What Lumiverse fills in on the way, kept apart from the words around it. */
const MACRO = /\{\{[^{}]*\}\}|<(?:user|bot|char)>/gi, FILLED = '\uFFFC', BREAK = /(\n|<br\s*\/?>)/i;
/** The words of a line: without tags and comment marks, which Lumiverse adds, moves and takes away, and with single blanks. */
const wordsOf = (line: string) => line.replace(MACRO, FILLED).replace(/<!--|-->|<\/?[A-Za-z][^<>]*>/g, '').replace(/\s+/g, ' ').trim();
/** The lines of a text at the even places, and what ends each of them at the odd ones. */
const linesOf = (text: string) => text.split(BREAK);
const wordLines = (text: string) => linesOf(text).flatMap((line, at) => at % 2 ? [] : [wordsOf(line)]);
/** Whether a line that is sent can be this stored one. One that is little but macros says too little to tell. */
function fits(stored: string): (sent: string) => boolean {
  const parts = stored.split(FILLED);
  if (parts.length === 1 || (stored.match(/[\p{L}\p{N}]/gu)?.length ?? 0) < 4) return sent => sent === stored;
  const filled = new RegExp(`^${parts.map(part => part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('.*?')}$`, 's');
  return sent => sent === stored || filled.test(sent);
}
/** The lines of `text`, each with whether `clean` leaves it out; null when `clean` is not simply `text` with lines left out. */
function leftOut(text: string, clean: string): { words: string; hidden: boolean }[] | null {
  const kept = wordLines(clean).filter(Boolean);
  let at = 0;
  const lines = wordLines(text).filter(Boolean).map(words => {
    const hidden = words !== kept[at];
    if (!hidden) at++;
    return { words, hidden };
  });
  return at === kept.length ? lines : null;
}
/** More lines than this times each other are not compared: no reply has them. */
const MOST = 4_000_000;
/**
 * Which of the lines that are sent are hidden ones of the stored reply. The two are laid side by side, in their order, so that
 * as many lines as possible stand beside their own; the story's come first, so none of them is ever taken for a hidden one.
 */
function hiddenLines(stored: { words: string; hidden: boolean }[], sent: string[]): Set<number> {
  const found = new Set<number>(), places = sent.flatMap((line, at) => line ? [at] : []), width = places.length + 1;
  if (stored.length * width > MOST) return found;
  const best = new Float64Array((stored.length + 1) * width), beside = new Uint8Array(best.length), worth = stored.map(line => line.hidden ? 1 : stored.length + 1);
  for (let row = stored.length - 1; row >= 0; row--) {
    const fit = fits(stored[row]!.words);
    for (let column = places.length - 1; column >= 0; column--) {
      const at = row * width + column, apart = Math.max(best[at + width]!, best[at + 1]!);
      const together = fit(sent[places[column]!]!) ? worth[row]! + best[at + width + 1]! : -1;
      beside[at] = together >= apart ? 1 : 0;
      best[at] = Math.max(together, apart);
    }
  }
  for (let row = 0, column = 0; row < stored.length && column < places.length;) {
    const at = row * width + column;
    if (beside[at]) { if (stored[row]!.hidden) found.add(places[column]!); row++; column++; } else if (best[at + width]! >= best[at + 1]!) row++; else column++;
  }
  return found;
}
/**
 * strip() for a reply that is not sent as it is stored. Lumiverse changes some before an interceptor sees them: its context
 * filters take tags away, macros are filled in, and an open font tag is closed at the very end. Upstream's filter goes by those
 * tags and by that end. So it reads the stored reply, and the lines it takes out there are taken out here. A line that a regex
 * script has rewritten cannot be known again and stays.
 */
function stripChanged(sent: string, stored: string, tags: string[], secrets: boolean): string {
  const stripped = strip(stored, tags), clean = secrets ? withoutSecretBlocks(stripped) : stripped, text = strip(sent, tags);
  const written = clean === stored ? null : leftOut(stored, clean);
  if (!written) return text;
  const pieces = linesOf(text), words = wordLines(text), gone = hiddenLines(written, words);
  const tag = new RegExp(`</?(?:${[...ALL_HIDDEN_TAGS, ...tags].join('|')})>`, 'gi');
  // The block's own tags around its lines go with them; whatever else stands on such a line stays.
  return words.map((_, at) => gone.has(at) ? '' : `${gone.has(at - 1) || gone.has(at + 1) ? pieces[at * 2]!.replace(tag, '') : pieces[at * 2]}${pieces[at * 2 + 1] ?? ''}`).join('')
    .replace(/<!--\s*-->/g, '\n').replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
}

export interface Stored {
  /** The text a message is stored with. */
  stored?: (id: string | undefined) => string | undefined;
  /** For a request that is no story reply: also what upstream's secret filter would find in the stored text (hideSecrets). */
  secrets?: boolean;
}
/** Takes hidden blocks out of the replies in the history, as upstream's history filter does. */
export function stripHistory(messages: PromptMessage[], tags: string[], { stored = () => undefined, secrets = false }: Stored = {}): PromptMessage[] {
  const out: PromptMessage[] = [];
  for (const message of messages) {
    if (!message.__isChatHistory || message.role === 'user') { out.push(message); continue; }
    const written = stored(message.sourceMessageId);
    const clean = (text: string) => written === undefined || written === text ? strip(text, tags) : stripChanged(text, written, tags, secrets);
    if (typeof message.content === 'string') {
      const content = clean(message.content);
      if (content === message.content) out.push(message);
      // Nothing else was in it, and some providers refuse an empty message.
      else if (content) out.push({ ...message, content });
    } else {
      let changed = false;
      const content = message.content.flatMap((part): LlmMessagePartDTO[] => {
        if (part.type !== 'text') return [part];
        const text = clean(part.text);
        if (text === part.text) return [part];
        changed = true;
        return text ? [{ ...part, text }] : [];
      });
      if (!changed) out.push(message); else if (content.length) out.push({ ...message, content });
    }
  }
  return out;
}

/**
 * Upstream's attachSecretFilter for one request: what the Notebook, Planted Seeds, NPC Relationships and the
 * character thoughts keep from the player stays out of a request that does not explain those blocks itself.
 * It is upstream's own code, told of this one generation. active: a Radiance Within preset is in use.
 */
export async function hideSecrets(messages: PromptMessage[], type: string, active: boolean): Promise<void> {
  const eventSource = new EventSource(), host = { eventSource, eventTypes };
  attachSecretFilter({ getContext: () => host, isActive: async () => active });
  await eventSource.emit(eventTypes.GENERATION_STARTED, type, {}, false);
  await eventSource.emit(eventTypes.CHAT_COMPLETION_PROMPT_READY, { chat: messages, dryRun: false });
}

/**
 * Where the instruction goes: right after the last message of the history, before the preset's blocks that
 * follow it. Lumiverse moves the reply being continued behind those blocks and no longer counts it as history.
 */
export function storyPlace(messages: PromptMessage[], type: string): number {
  const last = messages.findLastIndex(message => message.__isChatHistory === true);
  if (last >= 0) return last + 1;
  // No history at all: before the reply being continued, or else at the end.
  const reply = type === 'continue' ? messages.findLastIndex(message => message.role === 'assistant') : -1;
  return reply >= 0 ? reply : messages.length;
}
