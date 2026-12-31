// One chat in the backend: its mirror, its trackers and the prompt they write. It reads the chat and never
// writes to it.
import type { InterceptorResultDTO } from 'lumiverse-spindle-types';
import type { ChatContext, StMessage } from '../shared/contract';
import { ChatMirror, type LumiMessage } from '../compat/messages';
import { storyInstructions, type EventName } from '../compat/context';
import { createStore } from '../compat/store';
import { createCore, type HostCore } from '../core/core';
import { customBlockTags } from '#up/ui/reply-panels.js';
import { chatLore } from './lore';
import { sentAs } from './preset';
import type { ContextChoice, PresetInfo, UserSession } from './user-session';
import { STORY_TYPES, hideSecrets, storyPlace, type PromptMessage } from './prompt';

/** A generation the host has told about. */
export interface Running {
  generationId: string;
  chatId: string;
  type: string;
  targetMessageId?: string;
  characterId?: string;
  startedAt: number;
  /** The player's message that was just sent when it began: the one this generation answers. */
  answers?: string | null;
}

/** What Lumiverse 1.3 gives an interceptor. */
export interface PromptContext {
  userId?: string;
  chatId: string;
  generationType: string;
  personaId?: string | null;
  presetId?: string | null;
  presetMetadata?: unknown;
  /** A preview of the prompt, by the name Lumiverse 1.3 sends. */
  dryRun?: boolean;
  /** The same by the name its published type gives, for a Lumiverse that keeps to it. */
  isDryRun?: boolean;
  signal?: AbortSignal;
}

export const isPreview = (context: PromptContext): boolean => context.dryRun === true || context.isDryRun === true;

class Stopped extends Error {}

export class ChatSession {
  readonly mirror: ChatMirror;
  readonly core: HostCore;
  context: ChatContext;
  usedAt = Date.now();
  /** What the check of the last story request found (upstream's getReleaseStatus). */
  request: { state: string } | null = null;
  private queue: Promise<unknown> = Promise.resolve();
  private waiting = 0;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private loaded = false;
  /** The player's message that no generation has followed yet. */
  justSent: string | null = null;
  private disposed = false;

  constructor(private user: UserSession, readonly chatId: string, context: ChatContext) {
    this.context = context;
    this.mirror = new ChatMirror(from => user.sendMessages(this, from));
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
      innerChatter: () => user.innerChatter(context().presetName),
      onUpdate: () => { if (!dry) user.sendUpdated(this); },
      lore: chatLore(user.spindle, user.userId, context),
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
    const first = !this.loaded;
    this.loaded = true;
    this.setContext(context);
    // What was remembered before the first reading was worked out from an empty chat.
    if (first) this.core.changedOwner();
    // A branch takes over its parent's records here, before the parent goes on.
    const scope = this.core.currentScope();
    if (swipes && scope) this.core.storage.getItem(scope);
  }

  setContext(next: ChatContext): void {
    if (JSON.stringify(next) === JSON.stringify(this.context)) return;
    const scope = this.core.currentScope();
    if (next.presetName !== this.context.presetName) this.request = null;
    this.context = next;
    const moved = scope !== this.core.currentScope();
    // Only another persona is another workspace; a new name or preset leaves an unsaved chat what it runs on.
    if (moved) this.core.changedOwner(); else this.core.refresh();
    if (moved) void this.core.compat.emit('PERSONA_CHANGED');
    this.user.sendContext(this, moved);
  }

  // ---------------------------------------------------------------- events --
  /** Tells the trackers what the person did, as SillyTavern would. */
  private tell(event: EventName, ...args: unknown[]): void { void this.core.compat.emit(event, ...args); }
  /** A lorebook was changed, or with no id any of them may be: what was read of it counts no more. */
  loreChanged(id?: string): void { this.tell('WORLDINFO_UPDATED', id); }
  /** False: read the chat again. */
  private put(message: LumiMessage | undefined): boolean {
    if (!this.loaded) return true;
    if (message && typeof message.id === 'string' && this.mirror.put(message)) return true;
    this.refreshSoon();
    return false;
  }
  onMessage(message: LumiMessage, inserted: boolean): void {
    if (!inserted && message?.is_user) this.justSent = message.id;
    if (inserted) this.refreshSoon(); else this.put(message);
  }
  onEdited(message: LumiMessage): void {
    // Hiding a message comes the same way, and SillyTavern tells nobody of that.
    const read = () => this.mirror.chat[this.mirror.indexOf(message.id)]?.mes;
    const before = read();
    if (!this.put(message) || this.user.runningIn(this.chatId) || read() === before) return;
    this.tell('MESSAGE_EDITED', this.mirror.indexOf(message.id));
  }
  /** shown: whether the version that was on show is the one it is about. */
  onSwiped(message: LumiMessage, action: string, shown = false): void {
    const before = this.mirror.find(message?.id)?.content;
    if (!this.put(message)) return;
    const index = this.mirror.indexOf(message.id);
    // SillyTavern then swipes to the version that takes its place. An empty one is no version that somebody deleted:
    // Lumiverse takes it back when a swipe is stopped before its first words.
    if (action === 'deleted') { this.tell('MESSAGE_SWIPE_DELETED', index); if (shown && before) this.tell('MESSAGE_SWIPED', index); }
    // Lumiverse tells of a finished swipe the same way as of an edited one; the first is told by settle().
    else if (action !== 'updated') this.tell('MESSAGE_SWIPED', index);
    else if (!this.user.runningIn(this.chatId)) this.tell('MESSAGE_EDITED', index);  }
  onDeleted(messageId: string): void {
    if (!this.loaded) return;
    const shown = this.mirror.indexOf(messageId) >= 0;
    this.mirror.remove(messageId);
    if (shown) this.tell('MESSAGE_DELETED', this.mirror.chat.length);
  }

  /**
   * What cleaning its history needs: the tags of its own hidden blocks, in the workspace of the persona the request is for,
   * or else of the selected one. That can be another than the one this session knows: a persona is chosen without a word
   * to the backend. Only inside run().
   */
  async forHistory(choice: ContextChoice = {}): Promise<string[]> {
    if (!this.loaded) await this.refresh();
    const context = await this.user.contextOf(this.chatId, { speaker: this.context.characterId, ...choice });
    if (!context || context.personaId === this.context.personaId) return customBlockTags(this.core.values());
    await this.user.loadFor(context);
    const core = this.makeCore([], () => context, true);
    try { return customBlockTags(core.values()); } finally { core.dispose(); }
  }

  // ---------------------------------------------------------------- prompt --
  /** The reply this kind of generation is about, by what the host said or by what stands last. */
  private target(type: string, running: Running | undefined): string | undefined {
    const last = this.mirror.chat.at(-1), id = running?.targetMessageId;
    if (id && this.mirror.find(id)) return id;
    return type !== 'normal' && last && !last.is_user ? last.lumiId : undefined;
  }

  /**
   * How much of the chat a new reply is told of when the host announced it without a message to write it into. That is "edit and
   * send" in place, whose history ends with the edited message. Hidden and empty messages are in no history and end nothing.
   */
  private lengthTold(history: PromptMessage[]): number {
    const { chat } = this.mirror, at = this.mirror.indexOf(history.findLast(message => message.__isChatHistory && message.sourceMessageId)?.sourceMessageId);
    return at >= 0 && chat.slice(at + 1).some(message => !message.is_system && message.mes) ? at + 1 : chat.length;
  }

  /**
   * Writes the trackers' instruction into the prompt of a story reply, whose history is clean already. history: the same
   * messages as the host gave them, as a reply of hidden blocks alone is no longer among the clean ones. Only inside run().
   */
  async prompt(messages: PromptMessage[], given: PromptContext, history: PromptMessage[] = messages): Promise<InterceptorResultDTO> {
    const { signal, generationType: type } = given, dry = isPreview(given);
    const check = () => { if (signal?.aborted) throw new Stopped(); };
    check();
    const running = dry ? undefined : this.user.runningIn(this.chatId);
    const choice: ContextChoice = { personaId: given.personaId, presetId: given.presetId, presetMetadata: given.presetMetadata, speaker: running?.characterId ?? this.context.characterId };
    await this.refresh(dry ? {} : choice);
    check();
    const target = this.target(type, running);
    // The story is told up to the reply being written: a new one is not there yet, and one that is replaced
    // stands last, where upstream leaves it out.
    const at = this.mirror.indexOf(target);
    const length = type === 'continue' ? this.mirror.chat.length : at < 0 ? type === 'normal' && running && !running.targetMessageId ? this.lengthTold(history) : this.mirror.chat.length : type === 'normal' ? at : at + 1;
    if (dry) {
      const context = await this.user.contextOf(this.chatId, choice);
      if (!context?.presetActive) return { messages };
      await this.user.loadFor(context);
      const { system } = sentAs((await this.user.presetOf(this.chatId, choice))?.preset);
      const core = this.makeCore(this.mirror.chat.slice(0, length), () => context, true);
      try { return await this.write(core, messages, type, target, signal, check, { dry, system, characterId: context.characterId }); } finally { core.dispose(); }
    }
    this.mirror.hold(length);
    try {
      const preset = await this.user.presetOf(this.chatId, choice);
      // Asked for each reply, as a binding changes without a word to the backend, and before the request is built.
      const states = preset?.preset ? this.user.blockStates(this.chatId, preset.id) : Promise.resolve({});
      const result = await this.write(this.core, messages, type, target, signal, check, { dry, system: sentAs(preset?.preset).system, characterId: this.context.characterId });
      const { name1, name2 } = this.core.getContext();
      if (preset) this.checkWhenKnown(preset, result.messages, name1, name2, states, signal);
      return result;
    }
    catch (error) { await this.core.compat.emit('GENERATION_STOPPED'); throw error; }
    finally { this.mirror.release(); }
  }
  /**
   * Upstream's check of a story request. It only serves a warning, so the reply does not wait for the switches it
   * goes by: the check is made once they are known. Not for a reply that was stopped or a chat that is gone, and
   * not once a newer reply or another preset has taken its place.
   */
  private checkWhenKnown(preset: PresetInfo, messages: readonly unknown[], user: string, char: string, states: Promise<Record<string, boolean>>, signal: AbortSignal | undefined): void {
    // As the request is now: the answer may come much later.
    const built = structuredClone(messages), waiting = { state: 'unverified' };
    this.request = waiting;
    void states.then(found => {
      if (this.disposed || signal?.aborted || this.request !== waiting) return;
      this.request = this.user.checkRequest(preset, built, user, char, found);
      // A workspace that asked meanwhile was told that nothing was checked yet.
      this.user.sendUpdated(this);
    }).catch(error => this.user.warn('Could not check the request', error));
  }
  /** system: the role Lumiverse sends system messages with (sentAs). */
  private async write(core: HostCore, messages: PromptMessage[], type: string, target: string | undefined, signal: AbortSignal | undefined, check: () => void,
    { dry, system, characterId }: { dry: boolean; system: 'system' | 'user'; characterId: string | null }): Promise<InterceptorResultDTO> {
    const { compat } = core, out = [...messages], { chat } = compat.host, last = chat.at(-1);
    // SillyTavern announces a reply before it adds the message that was just sent, so upstream writes its
    // instruction without having seen that one. In a group it is the same for the first who answers (group-chats.js,
    // generateGroupWrapper); the others find it there.
    const unseen = type === 'normal' && last?.is_user && last.lumiId === this.justSent ? last : null;
    if (unseen) chat.length--;
    try { await compat.emit('GENERATION_STARTED', type, { signal }, false); } finally { if (unseen) chat.push(unseen); }
    check();
    // As in SillyTavern, a reply that is replaced is not the last message of a macro.
    const replaced = (type === 'swipe' || type === 'regenerate') && chat.at(-1)?.lumiId === target;
    // A preview tells the macros of other extensions to change nothing.
    const text = await this.user.macros(await storyInstructions(compat, chat.length - (replaced ? 1 : 0)), this.chatId, characterId, !dry, signal);
    check();
    if (text) out.splice(storyPlace(out, type), 0, { role: 'system', content: text });
    await hideSecrets(out, type, true);
    // A queued public fact goes in beside the player's message, and a requested update sees that it was sent.
    await compat.emit('CHAT_COMPLETION_PROMPT_READY', { chat: out, dryRun: false });
    await compat.emit('CHAT_COMPLETION_SETTINGS_READY', { type, messages: out });
    check();
    const before = new Set(messages);
    // Only now, as SillyTavern's server does: upstream's listeners see system messages. Those of the host are
    // converted already, and they are left as they are.
    if (system !== 'system') out.forEach((message, at) => { if (message.role === 'system' && !before.has(message)) out[at] = { ...message, role: system }; });
    const history = new Set(messages.map(message => message.sourceMessageId).filter(Boolean));
    const breakdown = out.flatMap((message, messageIndex) => before.has(message) || (message.sourceMessageId && history.has(message.sourceMessageId)) ? [] : [{ messageIndex, name: 'Radiance Within' }]);
    return { messages: out, breakdown };
  }

  /** A generation is over: the trackers hear of its reply. */
  async settle(info: Running, outcome: 'ended' | 'stopped' | 'failed', messageId?: string): Promise<void> {
    const story = STORY_TYPES.includes(info.type);
    // A message sent after this generation began belongs to the reply that follows it.
    if (story && this.justSent === info.answers) this.justSent = null;
    const id = messageId ?? info.targetMessageId ?? (info.type === 'continue' ? this.target('continue', undefined) : undefined);
    if (story && id && !this.mirror.find(id)) await this.refresh().catch(() => {});
    const index = this.mirror.indexOf(id), reply = this.mirror.chat[index];
    if (outcome === 'stopped') { this.request = null; await this.core.compat.emit('GENERATION_STOPPED'); }
    if (story && reply?.mes) {
      this.core.keepPlayed();
      await this.core.compat.emit('MESSAGE_RECEIVED', index, info.type);
    }
    if (outcome !== 'stopped') await this.core.compat.emit('GENERATION_ENDED', this.mirror.chat.length);
  }
}
export const isStopped = (error: unknown): boolean => error instanceof Stopped;
