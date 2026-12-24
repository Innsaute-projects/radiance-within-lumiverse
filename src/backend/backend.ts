// Connects the host's events, generations and page messages with the users' sessions.
import type { SpindleAPI } from 'lumiverse-spindle-types';
import type { FrontendMessage } from '../shared/contract';
import type { LumiMessage } from '../compat/messages';
import engine from '#up/release/sources/Radiance Within Holo Alpha 1 - Core Engine and CoT.json';
import { meguminCleanup } from '#up/release/engine-format.js';
import { isStopped, type PromptContext } from './chat-session';
import { STORY_TYPES, type PromptMessage } from './prompt';
import { UserSession } from './user-session';

export interface Backend { users: ReadonlyMap<string, UserSession>; dispose(): void }

/** Events, each with the permission the host asks for it. */
const EVENTS: Record<string, string | null> = {
  CHAT_CHANGED: null, FRONTEND_SESSION_CLOSED: null,
  CHAT_DELETED: 'chats', CHAT_FORKED: 'chats', MESSAGE_SENT: 'chats', MESSAGE_EDITED: 'chats', MESSAGE_DELETED: 'chats', MESSAGE_SWIPED: 'chats',
  GENERATION_STARTED: 'generation', GENERATION_ENDED: 'generation', GENERATION_STOPPED: 'generation',
  CHARACTER_EDITED: 'characters', CHARACTER_DELETED: 'characters', PERSONA_CHANGED: 'personas',
  PRESET_CHANGED: 'presets', PRESET_DELETED: 'presets',
};

export function startBackend(spindle: SpindleAPI): Backend {
  // The words the shipped preset has for character thoughts (upstream live-assembly.js, innerChatter).
  const innerChatter = meguminCleanup(engine.npc_inner_chatter ?? '').trim();
  const users = new Map<string, UserSession>(), cleanup: (() => void)[] = [];
  const text = (error: unknown) => error instanceof Error ? error.message : String(error);
  function userOf(userId: unknown): UserSession | null {
    if (typeof userId !== 'string' || !userId) return null;
    let user = users.get(userId);
    if (!user) users.set(userId, user = new UserSession(spindle, userId, innerChatter));
    return user;
  }

  function handle(event: string, payload: any, userId: string | undefined): void {
    if (event === 'FRONTEND_SESSION_CLOSED') {
      if (typeof payload?.frontendSessionId === 'string') for (const user of users.values()) user.pageClosed(payload.frontendSessionId);
      return;
    }
    const user = userOf(userId);
    if (!user || !payload || typeof payload !== 'object') return;
    const chat = typeof payload.chatId === 'string' ? user.loadedChat(payload.chatId) : undefined, message = payload.message as LumiMessage;
    switch (event) {
      case 'MESSAGE_SENT': chat?.onMessage(message, payload.inserted === true); break;
      case 'MESSAGE_EDITED': chat?.onEdited(message); break;
      case 'MESSAGE_SWIPED': chat?.onSwiped(message, String(payload.action)); break;
      case 'MESSAGE_DELETED': chat?.onDeleted(payload.messageId); break;
      case 'CHAT_CHANGED': chat?.refreshSoon(); break;
      case 'CHAT_DELETED': void user.forgetChat(payload.id).catch(error => user.warn('Could not remove a deleted chat', error)); break;
      case 'CHAT_FORKED':
        // The branch takes its parent's records over now: later the parent may have gone on.
        if (typeof payload.forkedChatId === 'string') void user.openChat(payload.forkedChatId).then(branch => branch?.run(() => branch.refresh())).catch(error => user.warn('Could not prepare a branch', error));
        break;
      case 'GENERATION_STARTED':
        if (typeof payload.chatId === 'string') user.started({ generationId: payload.generationId, chatId: payload.chatId, type: payload.generationType ?? 'normal', targetMessageId: payload.targetMessageId, characterId: payload.characterId, startedAt: Date.now() });
        break;
      case 'GENERATION_ENDED': user.finished(payload.chatId, payload.generationId, payload.error ? 'failed' : 'ended', payload.messageId, payload.generationType); break;
      case 'GENERATION_STOPPED': user.finished(payload.chatId, payload.generationId, 'stopped', payload.messageId); break;
      case 'CHARACTER_DELETED': void user.forgetCharacter(payload.id).catch(error => user.warn('Could not remove a deleted character', error)); break;
      case 'CHARACTER_EDITED': case 'PERSONA_CHANGED': user.contextChanged(); break;
      case 'PRESET_CHANGED': case 'PRESET_DELETED': user.presetChanged(payload.id ?? payload.presetId); break;
    }
  }
  // An event asked for without its permission is refused, so it is asked for again once that is granted.
  const subscribed = new Set<string>();
  function subscribe(): void {
    for (const [event, permission] of Object.entries(EVENTS)) {
      if (subscribed.has(event) || (permission && !spindle.permissions.has(permission))) continue;
      subscribed.add(event);
      cleanup.push(spindle.on(event, (payload: unknown, userId?: string) => {
        try { handle(event, payload, userId); } catch (error) { spindle.log.error(`${event}: ${text(error)}`); }
      }));
    }
  }

  async function intercept(messages: PromptMessage[], context: PromptContext) {
    try {
      const user = userOf(context.userId);
      if (!user || !STORY_TYPES.includes(context.generationType) || typeof context.chatId !== 'string') return messages;
      const preset = await user.presetOf(context.chatId, { presetId: context.presetId, presetMetadata: context.presetMetadata });
      if (!preset?.ours) {
        // The views may still believe otherwise: a preset is selected without a word to extensions.
        const chat = user.loadedChat(context.chatId);
        if (chat?.context.presetActive && !context.isDryRun && !context.dryRun) chat.setContext({ ...chat.context, presetName: preset?.name || null, presetActive: false });
        return messages;
      }
      const chat = await user.openChat(context.chatId);
      if (!chat) return messages;
      return await chat.run(() => chat.prompt(messages, context));
    } catch (error) {
      if (!isStopped(error)) spindle.log.error(`The prompt goes out without the trackers: ${text(error)}`);
      return messages;
    }
  }
  let intercepting: (() => void) | null = null;
  function registerInterceptor(): void {
    if (intercepting || !spindle.permissions.has('interceptor')) return;
    const stop = spindle.registerInterceptor((messages, context) => intercept(messages as PromptMessage[], context as unknown as PromptContext),
      { priority: 100, match: { generationTypes: ['normal', 'swipe', 'regenerate', 'continue'] } });
    intercepting = () => { intercepting = null; if (typeof stop === 'function') stop(); };
  }

  subscribe();
  registerInterceptor();
  cleanup.push(spindle.onFrontendMessage((payload, userId, session) => {
    if (!payload || typeof payload !== 'object' || typeof (payload as any).type !== 'string' || !(payload as any).type.startsWith('rw:')) return;
    userOf(userId)?.receive(payload as FrontendMessage, session);
  }));
  cleanup.push(spindle.permissions.onChanged(({ permission, granted }) => {
    if (permission === 'interceptor' && !granted) intercepting = null; // the host has taken it away already
    if (granted) { subscribe(); registerInterceptor(); }
    for (const user of users.values()) user.startAgain();
  }));

  return { users, dispose() { for (const stop of cleanup.splice(0)) stop(); intercepting?.(); } };
}
