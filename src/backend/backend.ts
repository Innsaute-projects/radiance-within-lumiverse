// Connects the host's events, generations and page messages with the users' sessions.
import type { SpindleAPI, WorldInfoInterceptorCtxDTO, WorldInfoInterceptorResultDTO } from 'lumiverse-spindle-types';
import type { FrontendMessage } from '../shared/contract';
import type { LumiMessage } from '../compat/messages';
import holoEngine from '#up/release/sources/Radiance Within Holo Alpha 1 - Core Engine and CoT.json';
import raysEngine from '#up/release/sources/Radiant Rays V3.4 - Core Engine and CoT.json';
import { engineName, RELEASES } from '#up/release/contract.js';
import { meguminCleanup } from '#up/release/engine-format.js';
import { isPreview, isStopped, type PromptContext } from './chat-session';
import { STORY_TYPES, hideSecrets, stripChanged, stripHistory, type PromptMessage } from './prompt';
import { UserSession } from './user-session';
import { hiddenWakes } from './world-info';

export interface Backend { users: ReadonlyMap<string, UserSession>; dispose(): void }

/** Events, each with the permission the host asks for it. */
const EVENTS: Record<string, string | null> = {
  CHAT_CHANGED: null, FRONTEND_SESSION_CLOSED: null,
  CHAT_DELETED: 'chats', CHAT_FORKED: 'chats', MESSAGE_SENT: 'chats', MESSAGE_EDITED: 'chats', MESSAGE_DELETED: 'chats', MESSAGE_SWIPED: 'chats',
  GENERATION_STARTED: 'generation', GENERATION_ENDED: 'generation', GENERATION_STOPPED: 'generation',
  CHARACTER_EDITED: 'characters', PERSONA_CHANGED: 'personas',
  PRESET_CHANGED: 'presets', PRESET_DELETED: 'presets',
  WORLD_BOOK_CHANGED: 'world_books', WORLD_BOOK_DELETED: 'world_books', WORLD_BOOK_LIBRARY_CHANGED: 'world_books',
  WORLD_BOOK_ENTRY_CHANGED: 'world_books', WORLD_BOOK_ENTRY_DELETED: 'world_books',
};

const ENGINES: Readonly<Record<string, { npc_inner_chatter?: string }>> = {
  'Radiance Within Holo Alpha 1 - Core Engine and CoT.json': holoEngine,
  'Radiant Rays V3.4 - Core Engine and CoT.json': raysEngine,
};
/**
 * The words the preset in use has for character thoughts (upstream live-assembly.js, innerChatter). There they
 * come from the version chosen on the Preset page; here that choice is a preset. One of an earlier version
 * gets the default's, as there.
 */
function innerChatter(preset: string | null): string {
  const engine = ENGINES[RELEASES.find((release: { name: string }) => release.name === preset)?.engineName ?? engineName];
  return meguminCleanup(engine?.npc_inner_chatter ?? '').trim();
}

export function startBackend(spindle: SpindleAPI): Backend {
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
      case 'MESSAGE_SWIPED': chat?.onSwiped(message, String(payload.action), payload.swipeId === payload.previousSwipeId); break;
      case 'MESSAGE_DELETED': chat?.onDeleted(payload.messageId); break;
      case 'CHAT_CHANGED': chat?.refreshSoon(); break;
      case 'CHAT_DELETED': void user.forgetChat(payload.id).catch(error => user.warn('Could not remove a deleted chat', error)); break;
      case 'CHAT_FORKED':
        // The branch takes its parent's records over now: later the parent may have gone on.
        if (typeof payload.forkedChatId === 'string') void user.openChat(payload.forkedChatId).then(branch => branch?.run(() => branch.refresh())).catch(error => user.warn('Could not prepare a branch', error));
        break;
      case 'GENERATION_STARTED':
        if (typeof payload.chatId === 'string') user.started({ generationId: payload.generationId, chatId: payload.chatId, type: payload.generationType ?? 'normal', targetMessageId: payload.targetMessageId, background: payload.backgroundSwipe === true, characterId: payload.characterId, startedAt: Date.now() });
        break;
      case 'GENERATION_ENDED': user.finished(payload.chatId, payload.generationId, payload.error ? 'failed' : 'ended', payload.messageId, payload.generationType); break;
      case 'GENERATION_STOPPED': user.finished(payload.chatId, payload.generationId, 'stopped', payload.messageId); break;
      case 'CHARACTER_EDITED': case 'PERSONA_CHANGED': user.contextChanged(); break;
      case 'WORLD_BOOK_CHANGED': case 'WORLD_BOOK_DELETED': user.loreChanged(payload.id); break;
      case 'WORLD_BOOK_ENTRY_CHANGED': case 'WORLD_BOOK_ENTRY_DELETED': user.loreChanged(payload.worldBookId); break;
      case 'WORLD_BOOK_LIBRARY_CHANGED': user.loreChanged(); break;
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

  /**
   * Every request the host shows an extension. Upstream cleans the history of all of them, Impersonate too; only
   * story replies get the trackers' instruction. What fails takes nothing else with it.
   */
  async function intercept(given: PromptMessage[], context: PromptContext) {
    const user = userOf(context.userId), type = context.generationType || 'normal', story = STORY_TYPES.includes(type), dry = isPreview(context);
    if (!user || typeof context.chatId !== 'string') return given;
    let messages = given, active = false;
    try {
      const preset = await user.presetOf(context.chatId, { presetId: context.presetId, presetMetadata: context.presetMetadata });
      active = preset?.ours === true;
      if (preset && active) {
        // The memory's script comes before the first reply with hidden blocks is stored.
        if (!dry) { user.warnIfEdited(preset); user.guardMemory(); }
        const chat = await user.openChat(context.chatId).catch(error => { user.warn('Could not open the chat', error); return null; });
        const tags = await chat?.run(() => chat.forHistory({ personaId: context.personaId })).catch(error => { user.warn('Could not read the chat\'s own blocks', error); }) ?? [];
        // A reply being continued keeps its text, so that the next words fit on: Lumiverse no longer counts it as history.
        messages = stripHistory(given, tags, { stored: id => chat?.mirror.find(id)?.content, secrets: !story });
        if (story && chat) return await chat.run(() => chat.prompt(messages, { ...context, generationType: type }, given));
      } else if (story && !dry) {
        // The views may still believe otherwise: a preset is selected without a word to extensions.
        const chat = user.loadedChat(context.chatId);
        if (chat?.context.presetActive) chat.setContext({ ...chat.context, presetName: preset?.name || null, presetActive: false, ...(preset?.tags ? { presetTags: true as const } : {}) });
      }
    } catch (error) {
      if (isStopped(error)) return messages;
      spindle.log.error(`The prompt goes out without the trackers: ${text(error)}`);
    }
    try { await hideSecrets(messages, type, active); } catch (error) { spindle.log.error(`Could not look for hidden blocks: ${text(error)}`); }
    return messages;
  }
  /** Which lorebook entries sit this prompt out: those that only hidden blocks would wake (world-info.ts). */
  async function scanLore(context: WorldInfoInterceptorCtxDTO): Promise<WorldInfoInterceptorResultDTO | void> {
    try {
      const user = userOf(context.userId), { entries, activationSettings } = context;
      // A query is another extension reading the lore by itself, which upstream's filter never touches either.
      if (!user || context.purpose === 'query' || !entries.length || !context.messages.some(message => !message.is_user && message.content.includes('</'))) return;
      if (!(await user.presetOf(context.chatId))?.ours) return;
      const chat = await user.openChat(context.chatId), tags = await chat?.run(() => chat.forHistory()) ?? [];
      const kept = user.runningIn(context.chatId)?.type === 'continue' ? context.messages.at(-1)?.id : undefined;
      const states = (context.chatMetadata.wi_state ?? {}) as Record<string, { stickyLeft?: unknown; cooldownLeft?: unknown; delayCount?: unknown } | undefined>;
      const count = (value: unknown) => typeof value === 'number' ? value : 0;
      const disabled = await hiddenWakes({
        entries, scanDepth: activationSettings.globalScanDepth, passes: activationSettings.maxRecursionPasses, cooling: Object.values(states).some(state => count(state?.cooldownLeft) > 0),
        messages: context.messages.map(({ id, is_user, content }) => ({ text: content, shown: is_user || id === kept ? content : stripChanged(content, content, tags) })),
        // The host counts by a uid that it shows only on the entry itself.
        async look(entry) {
          const stored = await spindle.world_books.entries.get(entry.id, user.userId), state = stored ? states[stored.uid] : undefined;
          if (!stored && (entry.sticky > 0 || entry.cooldown > 0 || entry.delay > 1)) return null;
          return { vectorized: stored?.vectorized === true, stickyLeft: count(state?.stickyLeft), cooldownLeft: count(state?.cooldownLeft), delayCount: count(state?.delayCount) };
        },
      });
      return disabled.length ? { disabled } : undefined;
    } catch (error) { spindle.log.error(`The lorebooks are scanned with hidden blocks: ${text(error)}`); }
  }
  let scanning = false;
  function registerLoreScan(): void {
    if (scanning || !spindle.permissions.has('generation') || typeof spindle.registerWorldInfoInterceptor !== 'function') return;
    scanning = true;
    // Last, so that it sees what other extensions made of the entries.
    spindle.registerWorldInfoInterceptor(scanLore, 1000);
  }
  let intercepting: (() => void) | null = null;
  function registerInterceptor(): void {
    if (intercepting || !spindle.permissions.has('interceptor')) return;
    const stop = spindle.registerInterceptor((messages, context) => intercept(messages as PromptMessage[], context as unknown as PromptContext), { priority: 100 });
    intercepting = () => { intercepting = null; if (typeof stop === 'function') stop(); };
  }

  subscribe();
  registerInterceptor();
  registerLoreScan();
  cleanup.push(spindle.onFrontendMessage((payload, userId, session) => {
    if (!payload || typeof payload !== 'object' || typeof (payload as any).type !== 'string' || !(payload as any).type.startsWith('rw:')) return;
    userOf(userId)?.receive(payload as FrontendMessage, session);
  }));
  cleanup.push(spindle.permissions.onChanged(({ permission, granted }) => {
    if (permission === 'interceptor' && !granted) intercepting = null; // the host has taken it away already
    if (permission === 'generation' && !granted) scanning = false;
    if (granted) { subscribe(); registerInterceptor(); registerLoreScan(); }
    for (const user of users.values()) user.startAgain();
  }));

  return { users, dispose() { for (const stop of cleanup.splice(0)) stop(); intercepting?.(); for (const user of users.values()) user.files.stop(); } };
}
