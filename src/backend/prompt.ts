// What happens to the assembled messages of a request. Pure: no host access.
import type { LlmMessageDTO, LlmMessagePartDTO } from 'lumiverse-spindle-types';
import { attachSecretFilter, stripHiddenHistory } from '#up/history-filter.js';
import { EventSource, eventTypes } from '../compat/context';

/** Fields the host adds for interceptors; the published type does not name them all. */
export type PromptMessage = LlmMessageDTO & { __isChatHistory?: boolean; sourceMessageId?: string };
export type StoryType = 'normal' | 'swipe' | 'regenerate' | 'continue';
export const STORY_TYPES: readonly string[] = ['normal', 'swipe', 'regenerate', 'continue'];

/** One reply as upstream's history filter leaves it. */
export function strip(text: string, tags: string[]): string {
  const chat = [{ is_user: false, mes: text }];
  return stripHiddenHistory(chat, 'normal', tags) ? chat[0]!.mes : text;
}

/** Takes hidden blocks out of the replies in the history, as upstream's history filter does. keep: the reply being continued. */
export function stripHistory(messages: PromptMessage[], tags: string[], keep?: string): PromptMessage[] {
  const out: PromptMessage[] = [];
  for (const message of messages) {
    if (!message.__isChatHistory || message.role === 'user' || (keep !== undefined && message.sourceMessageId === keep)) { out.push(message); continue; }
    if (typeof message.content === 'string') {
      const content = strip(message.content, tags);
      if (content === message.content) out.push(message);
      // Nothing else was in it, and some providers refuse an empty message.
      else if (content) out.push({ ...message, content });
    } else {
      let changed = false;
      const content = message.content.flatMap((part): LlmMessagePartDTO[] => {
        if (part.type !== 'text') return [part];
        const text = strip(part.text, tags);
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
export function storyPlace(messages: PromptMessage[], type: string, continued?: string): number {
  const last = messages.findLastIndex(message => message.__isChatHistory === true);
  if (last >= 0) return type === 'continue' && messages[last]!.role === 'assistant' && messages[last]!.sourceMessageId === continued ? last : last + 1;
  // No history at all: before the reply being continued, or else at the end.
  const reply = type === 'continue' ? messages.findLastIndex(message => message.role === 'assistant') : -1;
  return reply >= 0 ? reply : messages.length;
}
