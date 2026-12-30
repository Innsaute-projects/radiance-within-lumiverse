// What happens to the assembled messages of a request. Pure: no host access.
import type { LlmMessageDTO, LlmMessagePartDTO } from 'lumiverse-spindle-types';
import { attachSecretFilter, stripHiddenHistory, withoutSecretBlocks } from '#up/history-filter.js';
import { EventSource, eventTypes } from '../compat/context';

/** Fields the host adds for interceptors; the published type does not name them all. */
export type PromptMessage = LlmMessageDTO & { __isChatHistory?: boolean; sourceMessageId?: string };
export const STORY_TYPES: readonly string[] = ['normal', 'swipe', 'regenerate', 'continue'];

/** One reply as upstream's history filter leaves it. */
export function strip(text: string, tags: string[]): string {
  const chat = [{ is_user: false, mes: text }];
  return stripHiddenHistory(chat, 'normal', tags) ? chat[0]!.mes : text;
}

/** The lines of a text by their words: tags, line breaks and the number of blanks are what Lumiverse changes. */
const wordsOf = (text: string) => text.replace(/<!--|-->/g, '').split(/\n|<br\s*\/?>/i).map(line => line.replace(/<[^<>]*>/g, '').replace(/\s+/g, ' ').trim());
/** Whether `sent` still says something of what a request must not tell: a line of `stored` that `safe` does not have. */
function tells(sent: string, stored: string, safe: string): boolean {
  const known = new Set(wordsOf(safe)), hidden = new Set(wordsOf(stored).filter(line => /[\p{L}\p{N}]/u.test(line) && !known.has(line)));
  return wordsOf(sent).some(line => hidden.has(line));
}
/**
 * strip() for a reply, with an eye on how it is stored. Lumiverse changes some replies, and upstream's filter goes by what it
 * changes: it closes an open font tag at the very end, where a bare block has to stand (before it saves a reply, and again
 * for a prompt), and its "HTML tags" context filter takes tags away, mostly a finished block with them, and leaves the comment.
 */
export function stripChanged(sent: string, stored: string, tags: string[], secrets = false): string {
  const added = /(?:<\/font>)*$/.exec(sent)![0], clean = strip(stored, tags), safe = secrets ? withoutSecretBlocks(clean).trim() : clean;
  let text = strip(sent.slice(0, sent.length - added.length), tags) + added;
  if (sent === stored) return text;
  // Where nothing but our blocks stood in comments, whatever a comment still holds is left of them.
  if (safe !== stored) text = text.replace(safe.includes('<!--') ? /<!--\s*-->/g : /<!--[^]*?-->/g, '\n').replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
  // Without its tags nothing tells a secret from the story any more. Such a reply goes out as it is stored, cleaned: better
  // without what the filter does than with the secret.
  return secrets && tells(withoutSecretBlocks(text), stored, safe) ? safe : text;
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
    const clean = (text: string) => written === undefined ? strip(text, tags) : stripChanged(text, written, tags, secrets);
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
