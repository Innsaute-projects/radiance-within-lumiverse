// One chat in the backend: its mirror, its trackers, the prompt they write, and the vault.
import type { InterceptorResultDTO } from 'lumiverse-spindle-types';
import type { ChatContext, StMessage } from '../shared/contract';
import { ChatMirror, activeSwipe, vaultOf, type LumiMessage } from '../compat/messages';
import { storyInstructions, type EventName } from '../compat/context';
import { createStore } from '../compat/store';
import { createCore, type HostCore } from '../core/core';
import { entryFor, joinPieces, splitReply, withEntry } from '../core/vault';
import { customBlockTags } from '#up/ui/reply-panels.js';
import type { ContextChoice, UserSession } from './user-session';
import { STORY_TYPES, storyPlace, stripHistory, type PromptMessage } from './prompt';

/** A generation the host has told about. */
export interface Running {
  generationId: string;
  chatId: string;
  type: string;
  targetMessageId?: string;
  characterId?: string;
  startedAt: number;
}

/** What Lumiverse 1.3 gives an interceptor. The published type names fields it does not have yet. */
export interface PromptContext {
  userId?: string;
  chatId: string;
  generationType: string;
  personaId?: string | null;
  presetId?: string | null;
  presetMetadata?: unknown;
  isDryRun?: boolean;
  dryRun?: boolean;
  excludeMessageId?: string;
  characterId?: string | null;
  signal?: AbortSignal;
}

class Stopped extends Error {}
const TAIL = 1000; // the most messages one partial read may ask for

export class ChatSession {
  readonly mirror: ChatMirror;
  readonly core: HostCore;
  context: ChatContext;
  usedAt = Date.now();
  /** A story reply was written with the trackers in this chat since it was opened. */
  wrote = false;
  private queue: Promise<unknown> = Promise.resolve();
  private waiting = 0;
  private timer: ReturnType<typeof setTimeout> | null = null;
  /** Replies to split once nothing is being written into them. */
  private later = new Set<string>();
  private loaded = false;
  private disposed = false;

  constructor(private user: UserSession, readonly chatId: string, context: ChatContext) {
    this.context = context;
    this.mirror = new ChatMirror({}, from => user.sendMessages(this, from));
    this.core = this.makeCore(this.mirror.chat, () => this.context);
  }

  private makeCore(chat: StMessage[], context: () => ChatContext, dry = false): HostCore {
    const { user } = this;
    const settings = dry ? structuredClone(user.settings) : null;
    return createCore({
      chat, context,
      // A dry run may read everything and change nothing.
      store: dry ? createStore(user.store.entries()) : user.store,
      settings: () => settings ?? user.settings,
      saveSettings: () => { if (!dry) user.settingsChanged(); },
      innerChatter: () => user.innerChatter,
      lightPage: () => user.settings.lightPage === true,
      onError: (event, error) => user.warn(`A tracker failed on ${event}`, error),
    });
  }

  get idle(): boolean { return this.waiting === 0 && !this.timer; }
  dispose(): void { this.disposed = true; if (this.timer) clearTimeout(this.timer); this.core.dispose(); }

  /** One thing at a time: a prompt, a read or a write of this chat never sees another one half done. */
  run<T>(task: () => Promise<T>): Promise<T> {
    this.waiting++;
    this.usedAt = Date.now();
    const result = this.queue.then(task);
    this.queue = result.catch(() => {}).finally(() => { this.waiting--; this.usedAt = Date.now(); });
    return result;
  }
  /** After news that does not say what changed. */
  refreshSoon(): void {
    if (this.timer || this.disposed) return;
    this.timer = setTimeout(() => {
      this.timer = null;
      this.run(() => this.refresh()).catch(error => this.user.warn('Could not read the chat again', error));
    }, 300);
  }

  /** Reads the chat, who is in it and the preset again. Only inside run(). */
  async refresh(choice: ContextChoice = {}): Promise<void> {
    const context = await this.user.contextOf(this.chatId, { speaker: this.context.characterId, ...choice });
    if (!context) throw new Error('This chat cannot be read.');
    await this.user.loadFor(context);
    // Only a branch that starts now asks what the other swipes said (upstream chat-branch.js).
    const swipes = !!context.branchedFrom && !this.user.hasWorkspace(context);
    const messages = await this.user.spindle.chat.getMessages(this.chatId, { light: !swipes, ownMetadataOnly: true }) as unknown as LumiMessage[];
    this.mirror.setOptions({ swipes });
    this.mirror.replace(messages);
    this.loaded = true;
    this.setContext(context);
    // A branch takes over its parent's records here, before the parent goes on.
    const scope = this.core.currentScope();
    if (swipes && scope) { this.core.changedOwner(); this.core.storage.getItem(scope); }
  }

  setContext(next: ChatContext): void {
    if (JSON.stringify(next) === JSON.stringify(this.context)) return;
    const scope = this.core.currentScope();
    this.context = next;
    this.core.changedOwner();
    const moved = scope !== this.core.currentScope();
    if (moved) void this.core.compat.emit('PERSONA_CHANGED');
    this.user.sendContext(this, moved);
  }

  // ---------------------------------------------------------------- events --
  /** Tells the trackers what the person did, as SillyTavern would. */
  private tell(event: EventName, ...args: unknown[]): void { void this.core.compat.emit(event, ...args); }
  /** False: read the chat again. */
  private put(message: LumiMessage | undefined): boolean {
    if (!this.loaded) return true;
    if (message && typeof message.id === 'string' && this.mirror.put(message)) return true;
    this.refreshSoon();
    return false;
  }
  onMessage(message: LumiMessage, inserted: boolean): void {
    if (inserted) this.refreshSoon(); else this.put(message);
  }
  onEdited(message: LumiMessage): void {
    const read = () => { const now = this.mirror.chat[this.mirror.indexOf(message.id)]; return now && `${now.is_system} ${now.mes}`; };
    const before = read();
    if (!this.put(message) || this.user.runningIn(this.chatId) || read() === before) return;
    this.tell('MESSAGE_EDITED', this.mirror.indexOf(message.id));
  }
  onSwiped(message: LumiMessage, action: string): void {
    if (!this.put(message)) return;
    const index = this.mirror.indexOf(message.id);
    if (action === 'deleted') this.tell('MESSAGE_SWIPE_DELETED', index);
    // Lumiverse tells of a finished swipe the same way as of an edited one; the first is told by settle().
    else if (action !== 'updated') this.tell('MESSAGE_SWIPED', index);
    else if (!this.user.runningIn(this.chatId)) this.tell('MESSAGE_EDITED', index);
    // A reply written in the background, or before the vault was on, is split once it is the one in use.
    if (action === 'navigated') this.run(() => this.vault(message.id)).catch(error => this.user.warn('Could not split a reply', error));
  }
  onDeleted(messageId: string): void {
    if (!this.loaded) return;
    const shown = this.mirror.indexOf(messageId) >= 0;
    this.mirror.remove(messageId);
    this.later.delete(messageId);
    if (shown) this.tell('MESSAGE_DELETED', this.mirror.chat.length);
  }

  // ---------------------------------------------------------------- prompt --
  /** The reply this kind of generation is about, by what the host said or by what stands last. */
  private target(type: string, running: Running | undefined, named?: string): string | undefined {
    const last = this.mirror.chat.at(-1), id = running?.targetMessageId ?? named;
    if (id && this.mirror.find(id)) return id;
    return type !== 'normal' && last && !last.is_user ? last.lumiId : undefined;
  }

  /** Writes the trackers' instruction into the prompt of a story reply. Only inside run(). */
  async prompt(messages: PromptMessage[], given: PromptContext): Promise<InterceptorResultDTO> {
    const { signal, generationType: type } = given, dry = given.isDryRun === true || given.dryRun === true;
    const check = () => { if (signal?.aborted) throw new Stopped(); };
    check();
    const running = dry ? undefined : this.user.runningIn(this.chatId);
    const choice: ContextChoice = { personaId: given.personaId, presetId: given.presetId, presetMetadata: given.presetMetadata, speaker: running?.characterId ?? given.characterId ?? this.context.characterId };
    await this.refresh(dry ? {} : choice);
    check();
    const target = this.target(type, running, given.excludeMessageId);
    // The story is told up to the reply being written: a new one is not there yet, and one that is replaced
    // stands last, where upstream leaves it out.
    const at = this.mirror.indexOf(target);
    const length = at < 0 || type === 'continue' ? this.mirror.chat.length : type === 'normal' ? at : at + 1;
    if (dry) {
      const context = await this.user.contextOf(this.chatId, choice);
      if (!context?.presetActive) return { messages };
      await this.user.loadFor(context);
      const core = this.makeCore(this.mirror.chat.slice(0, length), () => context, true);
      try { return await this.write(core, messages, type, target, signal, check); } finally { core.dispose(); }
    }
    this.mirror.hold(length);
    try { const result = await this.write(this.core, messages, type, target, signal, check); this.wrote = true; return result; }
    catch (error) { await this.core.compat.emit('GENERATION_STOPPED'); throw error; }
    finally { this.mirror.release(); }
  }
  private async write(core: HostCore, messages: PromptMessage[], type: string, target: string | undefined, signal: AbortSignal | undefined, check: () => void): Promise<InterceptorResultDTO> {
    const { compat } = core;
    const out = stripHistory(messages, customBlockTags(core.values()), type === 'continue' ? target : undefined);
    await compat.emit('GENERATION_STARTED', type, { signal }, false);
    check();
    const text = await storyInstructions(compat);
    check();
    if (text) out.splice(storyPlace(out, type, target), 0, { role: 'system', content: text });
    // A queued public fact goes in beside the player's message, and a requested update sees that it was sent.
    await compat.emit('CHAT_COMPLETION_PROMPT_READY', { chat: out, dryRun: false });
    await compat.emit('CHAT_COMPLETION_SETTINGS_READY', { type, messages: out });
    check();
    const before = new Set(messages), history = new Set(messages.map(message => message.sourceMessageId).filter(Boolean));
    const breakdown = out.flatMap((message, messageIndex) => before.has(message) || (message.sourceMessageId && history.has(message.sourceMessageId)) ? [] : [{ messageIndex, name: 'Radiance Within' }]);
    return { messages: out, breakdown };
  }

  /** A generation is over: the trackers hear of its reply, and its hidden blocks go into the vault. */
  async settle(info: Running, outcome: 'ended' | 'stopped' | 'failed', messageId?: string): Promise<void> {
    const story = STORY_TYPES.includes(info.type);
    const id = messageId ?? info.targetMessageId ?? (info.type === 'continue' ? this.target('continue', undefined) : undefined);
    if (story && id && !this.mirror.find(id)) await this.refresh().catch(() => {});
    const index = this.mirror.indexOf(id), reply = this.mirror.chat[index];
    if (outcome === 'stopped') await this.core.compat.emit('GENERATION_STOPPED');
    if (story && reply?.mes) {
      this.core.keepPlayed();
      await this.core.compat.emit('MESSAGE_RECEIVED', index, info.type);
    }
    if (outcome !== 'stopped') await this.core.compat.emit('GENERATION_ENDED', this.mirror.chat.length);
    if (story && reply && id) this.later.add(id);
    for (const waiting of [...this.later]) await this.vault(waiting);
  }

  // ----------------------------------------------------------------- vault --
  private busy(id: string): boolean {
    const running = this.user.runningIn(this.chatId);
    return !!running && this.target(running.type, running) === id;
  }
  /** Moves the hidden blocks of a reply's active swipe out of its stored text. Only inside run(). */
  private async vault(id: string): Promise<void> {
    const { user } = this, { spindle } = user;
    if (!user.vaultWorks || user.settings.vault === false || !this.context.presetActive) { this.later.delete(id); return; }
    // Writing on: a Continue saves the text it started from again, and would undo this.
    if (this.busy(id)) { this.later.add(id); return; }
    this.later.delete(id);
    const seen = this.mirror.messages.findIndex(message => message.id === id);
    if (seen < 0 || this.mirror.messages[seen]!.is_user) return;
    // What stands there now decides, not what was heard last: nothing may come between this read and the write.
    const tail = this.mirror.messages.length - seen + 5;
    const read = async () => (await spindle.chat.getMessages(this.chatId, { ...(tail <= TAIL ? { tail } : {}), light: true, ownMetadataOnly: true }) as unknown as LumiMessage[]).find(message => message.id === id);
    const found = await read();
    if (!found || this.disposed || this.busy(id)) return;
    const swipe = activeSwipe(found), dates = found.swipe_dates ?? [], date = dates[swipe];
    if (date === undefined || dates.filter(other => other === date).length !== 1 || found.swipes?.[swipe] !== found.content) return;
    const vault = vaultOf(found), full = joinPieces(found.content, entryFor(vault, found.swipes, dates, swipe));
    const split = splitReply(full.text, customBlockTags(this.core.values()), full.pieces);
    if (!split || split.text === found.content) return;
    // Naming the swipe makes the text land there even when the person turns to another one this very moment.
    await spindle.chat.updateMessage(this.chatId, id, { content: split.text, swipe_id: swipe, ownMetadata: withEntry(vault, dates, swipe, split.entry) });
    const saved = await read();
    if (!saved || saved.content !== split.text || vaultOf(saved)?.kept[String(date)]) return;
    // The text was saved and the blocks were not: the text goes back, and this host is not trusted again.
    user.vaultWorks = false;
    user.warn('This Lumiverse does not keep a reply\'s hidden blocks beside it, so they stay in the reply', null);
    await spindle.chat.updateMessage(this.chatId, id, { content: full.text, swipe_id: swipe });
  }
}
export const isStopped = (error: unknown): boolean => error instanceof Stopped;
