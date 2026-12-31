// Everything the backend holds for one user: the saved texts, the settings, the open chats and the pages that
// show them. Nothing here is shared between users.
import type { SpindleAPI, UserPresetDTO } from 'lumiverse-spindle-types';
import { MAX_VALUE, TOO_LARGE, type BackendCalls, type BackendMessage, type CharacterInfo, type ChatContext, type FrontendMessage, type RadianceSettings, type Snapshot } from '../shared/contract';
import { PartReceiver, PartSender } from '../shared/parts';
import { toWire } from '../compat/messages';
import { createStore, type MemoryStore } from '../compat/store';
import { keyFromParts, scopeParts } from '#up/host-state.js';
import { preferencesKey } from '#up/preferences.js';
import { isReadable } from '../core/core';
import { ChatSession, type Running } from './chat-session';
import { SETTINGS_KEY, UserFiles, receiptFolder, receiptScope } from './files';
import { readActiveLore } from './lore';
import { keepMemoryScript } from './memory-script';
import { carriesMark, checkRequest, differs, installPreset, isRadiancePreset, madeOfTags, presetEdited } from './preset';

/** Groups have no id of their own in Lumiverse. One name for all keeps a branch beside the chat it came from. */
const GROUP = 'group';
/** Characters in the longest message a page may send: the longest text, at its worst as JSON. */
const MAX_MESSAGE = 6 * MAX_VALUE + 100_000;
const IDLE = 10 * 60_000, MAX_IDLE_CHATS = 6;
/** Upstream reads no more of a persona's description than this (ui/infamy.js, admirersOf). */
const PERSONA_TEXT = 20_000;
/** When each setting was last changed, in a record of its own: no page gets it, as it would the settings and the other texts. */
const SETTINGS_TIMES_KEY = 'radiance-within:port-settings-times';

/** How long Lumiverse has to fill macros. The interceptor has 30 s, and after that the whole instruction would be lost. */
const MACRO_WAIT = 10_000;
/** How long a failed try to see to the memory's script rests. */
const MEMORY_AGAIN = 10 * 60_000;

/** With every "{{" that has no end escaped: Lumiverse would take the whole rest of the text for one macro. */
export function closed(text: string): string {
  const open: number[] = [];
  for (const { 0: braces, index } of text.matchAll(/\{\{|\}\}/g)) if (braces === '{{') open.push(index); else open.pop();
  // From the back, so that the places before stay where they are.
  return open.reduceRight((out, at) => `${out.slice(0, at)}\\{\\{${out.slice(at + 2)}`, text);
}

/** What a generation runs with, where that differs from what is selected. */
export interface ContextChoice { personaId?: string | null; presetId?: string | null; presetMetadata?: unknown; speaker?: string | null }
/** bound: a binding chose it, and not the person's selection. Only there when Lumiverse was asked which preset is in use. */
export interface PresetInfo { id: string; name: string; ours: boolean; preset?: UserPresetDTO; bound?: boolean; tags?: true }

/**
 * One loaded page. The client and the workspace frame in it hear the same messages, so they share the count.
 * asked: the chat it said is open, which is not always one that could be read.
 */
interface Page { session: string | undefined; chatId: string | null; asked: string | null; seq: number }
/** The question of a page that was heard last. reading: its snapshot is still being put together. */
interface Ask { id: string | undefined; chatId: string | null; reading: boolean }
type Numbered = Extract<BackendMessage, { seq: number }>;
type Unnumbered<T> = T extends Numbered ? Omit<T, 'seq'> : never;
type Outgoing = Unnumbered<Numbered> | Exclude<BackendMessage, Numbered>;
/** What a snapshot already holds, or replaces. */
const inSnapshot = ({ type }: BackendMessage) => type === 'rw:snapshot' || type === 'rw:messages' || type === 'rw:context' || type === 'rw:store' || type === 'rw:settings' || type === 'rw:generating';

/** background: the player goes on reading the version there is. told: the message the pages were told is being written. */
interface Told extends Running { background?: boolean; told?: string | null }

export class UserSession {
  settings: RadianceSettings = {};
  readonly store: MemoryStore;
  readonly files: UserFiles;
  private chats = new Map<string, ChatSession>();
  private pages = new Map<string, Page>();
  private asks = new Map<string, Ask>();
  /** Sessions whose workspace's question is being read. It stands beside the page's own, which `asks` holds. */
  private openings = new Map<string, object>();
  /** The chat each load of a page was last shown, by its client id: a session is a new one after every lost connection. */
  private lastShown = new Map<string, string | null>();
  /** The workspace's question that was last answered, by session. */
  private opened = new Map<string, string>();
  /** Snapshots somebody waits for by name. A later one does not take their place on the way. */
  private awaited = new WeakSet<BackendMessage>();
  private outboxes = new Map<string, PartSender<BackendMessage>>();
  private inboxes = new Map<string, PartReceiver<FrontendMessage>>();
  private running = new Map<string, Told>();
  /**
   * Who wrote a key last, and the revision before the first of that writer's writes in a row. No client: the backend's
   * own first save of a workspace, which holds the very text the pages show.
   */
  private writers = new Map<string, { client: string | null; since: number }>();
  /** Keys that are not on disk yet because writing failed, with the revision the pages were told about. */
  private unsaved = new Map<string, number>();
  /** Keys that were looked up on disk. Any other may hold something nobody has seen yet. */
  private known = new Map<string, Promise<void>>();
  /** Receipt folders that were read, or are being read. Whoever needs one waits for it, not only the first. */
  private folders = new Map<string, Promise<void>>();
  private presets = new Map<string, Promise<PresetInfo | null>>();
  /** Chats that were deleted while this ran: nothing is saved for one any more. */
  private gone = new Set<string>();
  private inbox: Promise<unknown> = Promise.resolve();
  private ready: Promise<void> | null = null;
  private settingsRev = 0;
  macroWait = MACRO_WAIT;
  /** By key, on this clock. One that is not here takes any change. */
  private changedAt = new Map<string, number>();
  /** The client that made that change. In memory only: after a restart the times decide for everybody. */
  private changedBy = new Map<string, string>();
  private timesRev = 0;
  /** The one try to see to the memory's script: whether it went through. */
  private memoryGuard: Promise<boolean> | null = null;
  private memoryFailed = 0;

  constructor(readonly spindle: SpindleAPI, readonly userId: string, readonly innerChatter: (preset: string | null) => string) {
    this.files = new UserFiles(spindle, userId, (key, error) => this.saving(key, error));
    // Writes of the trackers themselves. A view's writes come through storeSet().
    this.store = createStore([], ({ key, value, before }) => {
      if (!this.known.has(key) && !receiptScope(key)) throw new Error('This workspace is not loaded yet.');
      // A save the page makes meanwhile, on the same text, is no conflict with this first one.
      if (before === null && scopeParts(key)) this.writers.set(key, { client: null, since: this.store.revOf(key) });
      else this.writers.delete(key);
      this.commit(key, value);
      this.sendStore([key]);
    });
  }

  warn(text: string, error: unknown): void { this.spindle.log.warn(error ? `${text}: ${error instanceof Error ? error.message : String(error)}` : text); }

  // --------------------------------------------------------------- saved --
  /** What every chat needs: the settings and the texts that belong to no chat. */
  start(): Promise<void> {
    return this.ready ??= (async () => {
      for (const { key, value, rev } of await this.files.readFolder('other')) {
        if (key === SETTINGS_TIMES_KEY) continue;
        this.known.set(key, Promise.resolve());
        if (this.store.revOf(key) < rev) this.store.adopt(key, value, rev);
      }
      await this.load([preferencesKey(this.userId)]);
      const times = await this.files.read(SETTINGS_TIMES_KEY);
      if (times) {
        this.timesRev = times.rev;
        try { for (const [key, at] of Object.entries(JSON.parse(times.value))) if (typeof at === 'number') this.changedAt.set(key, at); }
        catch { this.warn('The times of the settings could not be read; the next change of each one counts', null); }
      }
      const saved = await this.files.read(SETTINGS_KEY);
      if (!saved) return;
      this.settingsRev = saved.rev;
      try { const settings = JSON.parse(saved.value); if (settings && typeof settings === 'object' && !Array.isArray(settings)) this.settings = settings; }
      catch { this.warn('The settings could not be read; the usual ones are in use', null); }
    })();
  }
  private async load(keys: string[]): Promise<void> {
    await Promise.all(keys.map(key => {
      let done = this.known.get(key);
      if (!done) this.known.set(key, done = this.files.read(key).then(saved => { if (saved) this.store.adopt(key, saved.value, saved.rev); }));
      return done;
    }));
  }
  private scopeOf(context: ChatContext): string | null {
    const owner = context.groupId ?? context.characterId;
    return context.chatId === null || !owner ? null : keyFromParts([context.account, context.groupId ? 'group' : 'character', owner, context.chatId, context.personaId ?? 'none']);
  }
  /** A damaged one does not count: a branch then starts from its parent again (upstream freshState). */
  hasWorkspace(context: ChatContext): boolean { const scope = this.scopeOf(context); return !!scope && isReadable(this.store.getItem(scope)); }
  /** Brings everything a chat's trackers may read into memory. */
  async loadFor(context: ChatContext): Promise<void> {
    const scope = this.scopeOf(context);
    if (!scope) return;
    const folder = receiptFolder(scope);
    let receipts = folder === null ? undefined : this.folders.get(folder);
    if (folder !== null && !receipts) this.folders.set(folder, receipts = this.files.readFolder(folder).then(found => {
      for (const { key, value, rev } of found) if (this.store.revOf(key) < rev) this.store.adopt(key, value, rev);
    }));
    await Promise.all([this.load([scope]), receipts]);
    if (context.branchedFrom && !this.hasWorkspace(context)) {
      const parts = scopeParts(scope);
      await this.load([keyFromParts([...parts.slice(0, 3), context.branchedFrom, parts[4]])]);
    }
  }
  private commit(key: string, value: string | null): void {
    const rev = this.store.revOf(key) + 1;
    this.store.adopt(key, value, rev);
    this.files.write(key, value, rev);
  }
  /** A text could not be written to disk, or with null was after all. The pages that work with it say so. */
  private saving(key: string, error: string | null): void {
    if (key === SETTINGS_KEY || key === SETTINGS_TIMES_KEY) return;
    const origin = this.writers.get(key)?.client ?? '', rev = this.store.revOf(key);
    const pages = [...this.pages.values()].filter(page => this.concerns(key, page.chatId));
    if (error === null) {
      if (this.unsaved.delete(key)) for (const page of pages) this.send(page, { type: 'rw:store', entries: this.entriesOf([key]), origin, saved: true });
    } else if (this.unsaved.get(key) !== rev) {
      this.unsaved.set(key, rev);
      for (const page of pages) this.send(page, { type: 'rw:store-failed', origin, key, error });
    }
  }
  /** sender: the page whose patch this answers, under that id. */
  settingsChanged(sender?: Page, answers?: string): void {
    this.files.write(SETTINGS_KEY, JSON.stringify(this.settings), ++this.settingsRev);
    for (const page of this.pages.values()) this.send(page, { type: 'rw:settings', settings: this.settings, ...(page === sender && answers !== undefined ? { answers } : {}) });
  }

  /**
   * Keeps the hidden blocks out of Lumiverse's memory (memory-script.ts). Once for each start of the extension. What
   * failed is tried again after a while, and not with every reply: the reason may pass, or never. Only called while a
   * Radiance Within preset is in use, and nothing waits for it.
   */
  guardMemory(): void {
    if (!this.spindle.permissions.has('regex_scripts')) return;
    if (this.memoryFailed && Date.now() - this.memoryFailed > MEMORY_AGAIN) { this.memoryGuard = null; this.memoryFailed = 0; }
    this.memoryGuard ??= this.start().then(() => keepMemoryScript(this.spindle, this.userId, this.settings.memoryScript)).then(now => {
      if (JSON.stringify(now) !== JSON.stringify(this.settings.memoryScript)) { this.settings.memoryScript = now; this.settingsChanged(); }
      return true;
    }).catch(error => { this.memoryFailed = Date.now(); this.warn('Lumiverse\'s memory may keep hidden blocks', error); return false; });
  }

  // -------------------------------------------------------------- context --
  private async preset(id: string): Promise<PresetInfo | null> {
    let found = this.presets.get(id);
    if (!found) {
      found = this.spindle.presets.get(id, this.userId).then((preset: UserPresetDTO | null) => preset && (isRadiancePreset(preset) ? { id, name: preset.name, ours: true, preset } : { id, name: preset.name, ours: false, ...(madeOfTags(preset) ? { tags: true as const } : {}) }));
      this.presets.set(id, found);
      found.catch(() => this.presets.delete(id));
    }
    return found;
  }
  /** The preset a chat uses, or the one a generation came with. */
  async presetOf(chatId: string | null, choice: ContextChoice = {}): Promise<PresetInfo | null> {
    try {
      if (choice.presetId !== undefined) return choice.presetId ? await this.preset(choice.presetId) : null;
      const { preset_id: id, source } = await this.spindle.presets.getActive(chatId ?? undefined, this.userId), preset = id ? await this.preset(id) : null;
      return preset && { ...preset, bound: ['chat', 'persona', 'character', 'connection'].includes(source) };
    } catch (error) {
      // Without the permission, a generation still says whether its preset carries our mark.
      if (choice.presetId && choice.presetMetadata !== undefined) return { id: choice.presetId, name: '', ours: carriesMark(choice.presetMetadata) };
      this.warn('Could not read the preset in use', error);
      return null;
    }
  }
  /** The switches a profile lays over the preset of this generation. */
  async blockStates(chatId: string, presetId: string): Promise<Record<string, boolean>> {
    try { const active = await this.spindle.presets.getActive(chatId, this.userId); return active.preset_id === presetId ? active.block_states : {}; }
    catch { return {}; }
  }
  /**
   * The instruction of these texts, with Lumiverse's own macros filled as SillyTavern fills its. What cannot be
   * filled stays as it is. signal: the generation's, so that Stop ends the waiting.
   */
  async macros(texts: string[], chatId: string, characterId: string | null, commit: boolean, signal?: AbortSignal): Promise<string> {
    const text = texts.join('\n');
    // Also when every "{{" is an open one: in a text without a macro Lumiverse leaves the backslashes standing.
    if (!text.includes('{{') || signal?.aborted) return text;
    // Each on its own: an open "{{" of one must not take a "}}" of a later one for its end.
    const safe = texts.map(closed).join('\n');
    if (!safe.includes('{{')) return text;
    let timer: ReturnType<typeof setTimeout> | undefined, stopped: (() => void) | undefined;
    try {
      const late = new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error('no answer')), this.macroWait);
        stopped = () => reject(signal!.reason);
        signal?.addEventListener('abort', stopped);
      });
      const { text: filled } = await Promise.race([this.spindle.macros.resolve(safe, { chatId, userId: this.userId, commit, ...(characterId ? { characterId } : {}) }), late]);
      return filled;
    } catch (error) {
      if (!signal?.aborted) this.warn('Could not fill the macros', error);
      return text;
    } finally { clearTimeout(timer); if (stopped) signal?.removeEventListener('abort', stopped); }
  }
  /** Presets the pages were warned about since the last one was loaded (upstream's radianceActive). */
  private warned = new Set<string>();
  /** Says once that the preset in use is not the shipped one any more. */
  warnIfEdited({ name, preset }: PresetInfo): void {
    if (!preset || this.warned.has(name) || !differs(preset)) return;
    this.warned.add(name);
    this.toast(`The “${name}” preset has been edited, so it no longer matches the one Radiance Within ships. The trackers keep running. If replies look wrong, restore it from the banner in the workspace.`, 12_000);
  }
  private toast(text: string, duration?: number, kind: 'success' | 'warning' = 'warning'): void { this.spindle.toast[kind](text, { userId: this.userId, ...(duration ? { duration } : {}) }); }
  /** Whether a story request carries the preset's sections, as upstream checks and says it. */
  checkRequest({ preset }: PresetInfo, messages: readonly unknown[], user: string, char: string, states: Record<string, boolean>): { state: string } {
    const result = preset ? checkRequest(preset, messages, user, char, states) : null;
    if (result?.state === 'incomplete') this.toast('Radiance Within found a missing, repeated, unexpected, or reordered release section. Check the context budget and imported preset.');
    return result ?? { state: 'unverified' };
  }
  presetChanged(id: unknown): void {
    if (typeof id === 'string') this.presets.delete(id); else this.presets.clear();
    this.contextChanged();
  }
  private async persona(id: string | null | undefined): Promise<{ id: string; name: string; description?: string } | null> {
    const { personas } = this.spindle;
    // As Lumiverse chooses: the one asked for, the selected one, the default one.
    try { return (id ? await personas.get(id, this.userId) : null) ?? await personas.getActive(this.userId) ?? await personas.getDefault(this.userId); }
    catch (error) { this.warn('Could not read the persona', error); return null; }
  }
  private async character(id: string): Promise<CharacterInfo> {
    try {
      const card = await this.spindle.characters.get(id, this.userId), other = card?.extensions?.alternate_character_name;
      return { id, name: (typeof other === 'string' && other.trim()) || card?.name || '' };
    } catch (error) { this.warn('Could not read a character', error); return { id, name: '' }; }
  }
  /** Null: there is no such chat, or it is not this user's. */
  async contextOf(chatId: string | null, choice: ContextChoice = {}): Promise<ChatContext | null> {
    const chat = chatId === null ? null : await this.spindle.chats.get(chatId, this.userId);
    if (chatId !== null && !chat) return null;
    const metadata = (chat?.metadata ?? {}) as Record<string, any>, group = metadata.group === true;
    const ids: string[] = !chat ? [] : group && Array.isArray(metadata.character_ids) ? metadata.character_ids.filter((id: unknown) => typeof id === 'string') : chat.character_id ? [chat.character_id] : [];
    // A temporary chat has neither character nor persona.
    const [persona, preset, characters] = await Promise.all([
      metadata.temporary === true ? null : this.persona(choice.personaId), this.presetOf(chatId, choice), Promise.all(ids.map(id => this.character(id)))]);
    // A generation names its preset without saying what chose it: what was known of the same one stays.
    const before = chatId === null ? undefined : this.loadedChat(chatId)?.context;
    const presetBound = preset?.bound ?? (preset && before?.presetName === preset.name ? before.presetBound : undefined);
    return {
      chatId, account: this.userId, personaId: persona?.id ?? null, userName: persona?.name || 'User', ...(persona?.description ? { personaText: persona.description.slice(0, PERSONA_TEXT) } : {}),
      characterId: group ? (choice.speaker && ids.includes(choice.speaker) ? choice.speaker : null) : ids[0] ?? null,
      characters, groupId: group ? GROUP : null, branchedFrom: typeof metadata.branched_from === 'string' ? metadata.branched_from : null,
      presetName: preset?.name || null, presetActive: preset?.ours === true, ...(presetBound === undefined ? {} : { presetBound }), ...(preset?.tags ? { presetTags: true as const } : {}),
    };
  }

  // ---------------------------------------------------------------- chats --
  loadedChat(chatId: string): ChatSession | undefined { return this.chats.get(chatId); }
  /** The chat's session, for a chat of this user. It has not read its messages yet when it is new. */
  async openChat(chatId: string): Promise<ChatSession | null> {
    await this.start();
    const known = this.chats.get(chatId);
    if (known) return known;
    const context = await this.contextOf(chatId);
    if (!context) return null;
    await this.loadFor(context);
    // Two that ask at once get the same one.
    let chat = this.chats.get(chatId);
    if (!chat) this.chats.set(chatId, chat = new ChatSession(this, chatId, context));
    this.sweep();
    return chat;
  }
  /** Lets go of chats nobody looks at. */
  private sweep(): void {
    const unused = [...this.chats.values()].filter(chat => chat.idle && !this.running.has(chat.chatId) && ![...this.pages.values()].some(page => page.chatId === chat.chatId)).sort((a, b) => b.usedAt - a.usedAt);
    unused.forEach((chat, index) => { if (index >= MAX_IDLE_CHATS || Date.now() - chat.usedAt > IDLE) { chat.dispose(); this.chats.delete(chat.chatId); } });
  }
  runningIn(chatId: string): Running | undefined { return this.running.get(chatId); }
  started(info: Told): void {
    info.answers = this.chats.get(info.chatId)?.justSent;
    this.running.set(info.chatId, info);
    this.sendGenerating(info, true);
  }
  finished(chatId: string, generationId: string, outcome: 'ended' | 'stopped' | 'failed', messageId?: string, type?: string): void {
    const current = this.running.get(chatId);
    const info = current?.generationId === generationId ? current : { generationId, chatId, type: type ?? 'normal', startedAt: 0 };
    if (info === current) { this.running.delete(chatId); this.sendGenerating(info, false); }
    const chat = this.chats.get(chatId);
    // At once, not when the chat's turn comes: a check of the request may still be waiting for its switches.
    if (chat && info === current && outcome === 'stopped') chat.request = null;
    if (chat) chat.run(() => chat.settle(info, outcome, messageId)).catch(error => this.warn('Could not take in a reply', error));
  }
  async forgetChat(chatId: string): Promise<void> {
    this.gone.add(chatId);
    this.running.delete(chatId);
    const chat = this.chats.get(chatId);
    this.chats.delete(chatId);
    chat?.dispose();
    for (const { key } of this.store.entries()) {
      const parts = scopeParts(key) ?? receiptScope(key);
      if (parts?.[3] === chatId) { this.store.adopt(key, null, this.store.revOf(key) + 1); this.writers.delete(key); this.unsaved.delete(key); }
    }
    await this.files.forget(chatId);
  }
  /** A name, a persona or a preset changed somewhere: every open chat looks again. */
  contextChanged(): void {
    for (const chat of this.chats.values()) chat.refreshSoon();
    for (const page of this.pages.values()) {
      if (page.chatId !== null) continue;
      // A question for a chat that is being read answers it: this one must not take its place with no chat.
      const open = this.asks.get(page.session ?? '');
      if (open && open.chatId !== page.asked) continue;
      void this.show(page.asked, page.session, open?.id).catch(error => this.warn('Could not look again', error));
    }
  }

  loreChanged(id?: string): void { for (const chat of this.chats.values()) chat.loreChanged(id); }

  // ---------------------------------------------------------------- pages --
  private send(page: Page, message: Outgoing): void {
    const numbered = message.type === 'rw:messages' || message.type === 'rw:context' || message.type === 'rw:store' || message.type === 'rw:settings';
    this.post(numbered ? { ...message, seq: ++page.seq } as BackendMessage : message as BackendMessage, page.session);
  }
  /** In order, and a long one in parts. A snapshot takes the place of whatever is still waiting that it holds itself. */
  private post(message: BackendMessage, session: string | undefined): void {
    const id = session ?? '';
    let outbox = this.outboxes.get(id);
    if (!outbox) this.outboxes.set(id, outbox = new PartSender(part => this.postNow(part, session), `backend-${Date.now().toString(36)}`));
    outbox.send(message, message.type === 'rw:snapshot' ? { replaces: older => inSnapshot(older) && !this.awaited.has(older), evenNow: true } : {});
  }
  private postNow(message: BackendMessage, session: string | undefined): void {
    this.spindle.sendToFrontend(message, this.userId, session === undefined ? undefined : { frontendSessionId: session });
  }
  private showing(chatId: string): Page[] { return [...this.pages.values()].filter(page => page.chatId === chatId); }
  sendMessages(chat: ChatSession, from: number): void {
    const pages = this.showing(chat.chatId);
    if (!pages.length) return;
    const messages = chat.mirror.chat.slice(from).map(toWire);
    for (const page of pages) this.send(page, { type: 'rw:messages', chatId: chat.chatId, from, messages });
    const info = this.running.get(chat.chatId);
    if (info && this.writing(info) !== info.told) this.sendGenerating(info, true);
  }
  /** moved: another workspace belongs to it now, so its saved text goes along. */
  sendContext(chat: ChatSession, moved: boolean): void {
    for (const page of this.showing(chat.chatId)) {
      if (moved) void this.sendSnapshot(page, chat); else this.send(page, { type: 'rw:context', chatId: chat.chatId, context: chat.context });
    }
  }
  /**
   * The message a reply is written into. Lumiverse does not name the one it goes on with: the last that was there when it
   * began, and not a picture or a line that an extension posts meanwhile.
   */
  private writing({ chatId, type, targetMessageId, background, startedAt }: Told): string | null {
    if (background) return null;
    if (type !== 'continue') return targetMessageId ?? null;
    const last = this.chats.get(chatId)?.mirror.chat.findLast(message => !(Date.parse(message.send_date) > startedAt));
    return last && !last.is_user ? last.lumiId : null;
  }
  private sendGenerating(info: Told, generating: boolean): void {
    const { chatId, type } = info, writing = info.told = this.writing(info);
    for (const page of this.showing(chatId)) this.send(page, { type: 'rw:generating', chatId, generating, generationType: type, ...(generating ? { writing } : {}) });
  }
  /** Upstream's onUpdate, to the pages that show the chat. */
  sendUpdated(chat: ChatSession): void {
    for (const page of this.showing(chat.chatId)) this.send(page, { type: 'rw:updated', chatId: chat.chatId });
  }
  private concerns(key: string, chatId: string | null): boolean {
    const parts = scopeParts(key) ?? receiptScope(key);
    return !parts || parts[3] === chatId;
  }
  private entriesOf(keys: string[]) { return keys.map(key => ({ key, value: this.store.getItem(key), rev: this.store.revOf(key) })); }
  private sendStore(keys: string[], origin?: string, from?: Page): void {
    for (const page of this.pages.values()) {
      const list = page === from ? keys : keys.filter(key => this.concerns(key, page.chatId));
      if (list.length) this.send(page, { type: 'rw:store', entries: this.entriesOf(list), ...(origin ? { origin } : {}) });
    }
    // A page this backend does not know, from before a restart. The number makes it ask for everything.
    if (from && !this.pages.has(from.session ?? '')) this.post({ type: 'rw:store', seq: 0, entries: this.entriesOf(keys), ...(origin ? { origin } : {}) }, from.session);
  }
  /** ask: the question it answers. keep: its asker takes no other snapshot for it. */
  private async sendSnapshot(page: Page, chat: ChatSession | null, ask?: string, keep = false): Promise<void> {
    const context = chat?.context ?? await this.contextOf(null);
    if (!context || this.pages.get(page.session ?? '') !== page) return;
    // Before the snapshot takes its number: working this out can write a branch's first save.
    const fresh = chat?.core.freshText();
    page.chatId = context.chatId;
    const info = chat ? this.running.get(chat.chatId) : undefined;
    const snapshot: Snapshot = {
      seq: ++page.seq, context,
      messages: chat ? chat.mirror.chat.map(toWire) : [],
      store: this.store.entries().filter(entry => this.concerns(entry.key, context.chatId)),
      settings: this.settings, generating: !!info, ...(info ? { running: { type: info.type, writing: info.told = this.writing(info) } } : {}),
      ...(fresh === undefined ? {} : { fresh }),
      unsaved: [...this.unsaved.keys()].filter(key => this.concerns(key, context.chatId)),
    };
    const message: BackendMessage = { type: 'rw:snapshot', snapshot, ...(ask === undefined ? {} : { ask }) };
    if (keep) {
      this.awaited.add(message);
      if (ask !== undefined) this.opened.set(page.session ?? '', ask);
    }
    this.post(message, page.session);
  }
  pageClosed(session: string): void {
    this.pages.delete(session); this.asks.delete(session); this.openings.delete(session); this.opened.delete(session); this.inboxes.delete(session);
    this.outboxes.get(session)?.clear();
    this.outboxes.delete(session);
  }
  /** Permissions changed: what could not be read before may be readable now, and the other way round. */
  startAgain(): void {
    this.presets.clear();
    this.contextChanged();
    // A lorebook that could not be read counts as one that says nothing (native-group-lore.js).
    this.loreChanged();
    // A try that failed may go through now. One under way is waited for, so that two never run at once.
    const tried = this.memoryGuard;
    void Promise.resolve(tried).then(done => {
      if (done === false && this.memoryGuard === tried) { this.memoryGuard = null; this.memoryFailed = 0; }
      // Granted just now: an open chat need not wait for a reply.
      if ([...this.chats.values()].some(chat => chat.context.presetActive)) this.guardMemory();
    });
  }

  /** A page asks what is there. While the answer is on its way, the same question is not answered again. */
  private hello(message: Extract<FrontendMessage, { type: 'rw:hello' }>, session: string | undefined): void {
    const id = session ?? '', chatId = typeof message.chatId === 'string' && message.chatId ? message.chatId : null, open = this.asks.get(id);
    const ask = typeof message.ask === 'string' ? message.ask : undefined;
    if (ask) this.postNow({ type: 'rw:hello-ok', ask }, session);
    // One load of a page: the workspace's frame and window put their own name behind the page's.
    const client = String(message.clientId).split(':')[0]!;
    // The workspace opening is a question of its own: the page's neither replaces it nor is replaced by it.
    if (message.opening === true) { void this.showOpening(chatId, session, ask, client).catch(error => this.warn('Could not answer a page', error)); return; }
    if (!open) this.warned.clear(); // a page that was just loaded
    if (open && (ask ? open.id === ask : open.chatId === chatId && (open.reading || this.outboxes.get(id)?.holds(({ type }) => type === 'rw:snapshot')))) return;
    void this.show(chatId, session, ask, client).catch(error => this.warn('Could not answer a page', error));
  }
  private async show(chatId: string | null, session: string | undefined, ask: string | undefined, client?: string): Promise<void> {
    const id = session ?? '', mine: Ask = { id: ask, chatId, reading: true };
    this.asks.set(id, mine);
    try { await this.read(chatId, session, () => this.asks.get(id) === mine, { client, ask }); }
    catch (error) { if (this.asks.get(id) === mine) this.asks.delete(id); throw error; }
    finally { mine.reading = false; }
  }
  /** The workspace opens on a chat that was never saved (upstream addFrame), which then starts from the settings of now. */
  private async showOpening(chatId: string | null, session: string | undefined, ask: string | undefined, client: string): Promise<void> {
    await this.inbox;
    await this.start();
    const id = session ?? '', page = this.pages.get(id), chat = chatId === null ? undefined : this.chats.get(chatId);
    // A page that shows the chat needs no new reading of it: the settings are in memory. In the chat's turn, so
    // that a prompt under way does not hold messages back.
    if (page && chat && page.chatId === chatId) {
      await chat.run(async () => {
        if (page.chatId !== chatId || this.pages.get(id) !== page) return;
        if (!this.answeredBefore(id, ask)) await this.forgetUnsaved(chat, session);
        await this.sendSnapshot(page, chat, ask, true);
      });
      return;
    }
    const mine = {};
    this.openings.set(id, mine);
    await this.read(chatId, session, () => this.openings.get(id) === mine, { client, opening: true, ask });
  }
  /**
   * The window says its question again when it may have been lost. One that was answered gets the same text: the page
   * may be open on it by now.
   */
  private answeredBefore(session: string, ask: string | undefined): boolean { return ask !== undefined && this.opened.get(session) === ask; }
  /**
   * Forgets what an unsaved chat runs on, for the page of `session`. When that changes the text, the other pages that
   * show the chat get it too, so that all of them agree with the backend. Only inside chat.run().
   */
  private async forgetUnsaved(chat: ChatSession, session: string | undefined): Promise<void> {
    const before = chat.core.freshText();
    chat.core.changedOwner();
    if (chat.core.freshText() === before) return;
    for (const other of this.showing(chat.chatId)) if (other.session !== session) await this.sendSnapshot(other, chat);
  }
  /** wanted: false once the page has asked something else, or is gone. ask: the question this answers. */
  private async read(chatId: string | null, session: string | undefined, wanted: () => boolean, { client, opening = false, ask }: { client?: string; opening?: boolean; ask?: string }): Promise<void> {
    // What the page wrote before it asked is part of the answer.
    await this.inbox;
    await this.start();
    let chat: ChatSession | null = null;
    if (chatId !== null) try {
      const opened = await this.openChat(chatId);
      if (opened) { await opened.run(() => opened.refresh()); chat = opened; }
      // Also before the first reply: an old chat's memory may be built again from here.
      if (chat?.context.presetActive) this.guardMemory();
    } catch (error) { this.warn('Could not open the chat', error); }
    if (!wanted()) return;
    const id = session ?? '', known = this.pages.get(id);
    // Upstream forgets what an unsaved chat runs on when the chat is opened or its workspace is. A page that only asks
    // again keeps it, also one that is unknown here because it lost its connection.
    const again = !known && client !== undefined && this.lastShown.get(client) === chatId;
    if (chat && ((opening && !this.answeredBefore(id, ask)) || (known?.chatId !== chatId && !again))) {
      await chat.run(() => this.forgetUnsaved(chat, session));
      if (!wanted()) return;
    }
    if (client !== undefined) this.lastShown.set(client, chat ? chatId : null);
    // Looked up only now: another question of the same page may have made it meanwhile.
    const page = this.pages.get(id) ?? { session, chatId: null, asked: null, seq: 0 };
    // A branch settles, and a chat that was never saved shows its defaults, before anybody looks.
    chat?.core.values();
    page.asked = chatId;
    this.pages.set(id, page);
    await this.sendSnapshot(page, chat, ask, opening);
  }

  private async storeSet(message: Extract<FrontendMessage, { type: 'rw:store-set' }>, session: string | undefined): Promise<void> {
    const { key, value, clientId, id, baseRev } = message;
    if (typeof key !== 'string' || !key.startsWith('radiance-within:') || key.length > 8000 || key === SETTINGS_KEY || key === SETTINGS_TIMES_KEY || !(value === null || typeof value === 'string')) return;
    if (value !== null && value.length > MAX_VALUE) { this.post({ type: 'rw:store-failed', origin: clientId, key, error: TOO_LARGE }, session); return; }
    await this.start();
    await this.load([key]);
    const now = this.store.getItem(key), rev = this.store.revOf(key), writer = this.writers.get(key);
    const page = this.pages.get(session ?? '') ?? { session, chatId: null, asked: null, seq: 0 };
    if (value !== now) {
      // Based on what stands here, or on something only this same client has changed since.
      const current = baseRev === rev || ((writer?.client === clientId || writer?.client === null) && baseRev >= writer.since);
      if (!current) { this.post({ type: 'rw:store-conflict', id, origin: clientId, entry: { key, value: now, rev } }, session); return; }
      // From what this write stands on, so that the writer's next one may stand there too.
      if (writer?.client !== clientId) this.writers.set(key, { client: clientId, since: baseRev });
      this.commit(key, value);
      // Only the chat that was saved forgets what it ran on (upstream settled.setItem, which runs in one tab).
      for (const chat of this.chats.values()) if (scopeParts(key)?.[3] === chat.chatId) chat.core.changedOwner(); else chat.core.refresh();
    }
    this.sendStore([key], clientId, page);
  }
  /**
   * Of two choices of a setting the newer one stands, by when it was made and not by when it arrives: a page that was
   * offline says its own late. A page's own changes count in the order it says them, which is the order it made them in,
   * as it only ever says its latest value again: a time holds the way the message took, and must not put a newer choice
   * behind the same page's older one. The page that sent a patch is always answered, also when nothing of it was taken.
   */
  private async settingsPatch({ clientId, patch, id, ages }: Extract<FrontendMessage, { type: 'rw:settings-patch' }>, session: string | undefined): Promise<void> {
    if (!patch || typeof patch !== 'object' || Array.isArray(patch)) return;
    await this.start();
    const shared = this.settings.sharedSettings === true, now = Date.now();
    let taken = false;
    for (const [key, value] of Object.entries(patch)) {
      // memoryScript is the backend's own record: no page sets or removes it.
      if (['__proto__', 'constructor', 'prototype', 'memoryScript'].includes(key)) continue;
      // The page's clock only says how long ago that was. Never later than now, also for an age that makes no sense.
      const age = ages?.[key], at = now - (typeof age === 'number' && age > 0 && Number.isFinite(age) ? age : 0);
      // A saved time that lies ahead is from before this machine's clock was put back: nothing can be compared with it,
      // and the next choice stands, whoever says it.
      const saved = this.changedAt.get(key), last = saved === undefined || saved > now ? at : saved;
      if (at < last && this.changedBy.get(key) !== clientId) continue;
      // Never backwards, the clock's own step aside: another device's choice is compared with the latest time there was.
      this.changedAt.set(key, Math.max(at, last));
      this.changedBy.set(key, clientId);
      taken = true;
      if (value === null || value === undefined) delete this.settings[key]; else this.settings[key] = value;
    }
    const page = this.pages.get(session ?? ''), answers = typeof id === 'string' ? id : undefined;
    const answer: Extract<Outgoing, { type: 'rw:settings' }> = { type: 'rw:settings', settings: this.settings, ...(answers === undefined ? {} : { answers }) };
    if (taken) {
      const switched = shared !== (this.settings.sharedSettings === true);
      for (const chat of this.chats.values()) if (switched) chat.core.changedOwner(); else chat.core.refresh();
      this.settingsChanged(page, answers);
      // After the settings: stopped between the two, the same change is said again and taken again.
      this.files.write(SETTINGS_TIMES_KEY, JSON.stringify(Object.fromEntries(this.changedAt)), ++this.timesRev);
    } else if (page) this.send(page, answer);
    // A page this backend does not know, from before a restart. The number makes it ask for everything.
    if (!page) this.post({ ...answer, seq: 0 }, session);
  }

  receive(message: FrontendMessage, session: string | undefined): void {
    const fail = (error: unknown) => this.warn(`Could not handle ${message.type}`, error), id = session ?? '';
    if (message.type === 'rw:part-ok') this.outboxes.get(id)?.answer(message);
    else if (message.type === 'rw:part') {
      let inbox = this.inboxes.get(id);
      if (!inbox) this.inboxes.set(id, inbox = new PartReceiver(answer => this.postNow(answer, session), MAX_MESSAGE));
      const whole = inbox.take(message);
      if (whole && whole.type !== 'rw:part') this.receive(whole, session);
    } else if (message.type === 'rw:hello') this.hello(message, session);
    else if (message.type === 'rw:context-changed') this.contextChanged();
    // Writes keep their order.
    else if (message.type === 'rw:store-set') this.inbox = this.inbox.then(() => this.storeSet(message, session)).catch(fail);
    else if (message.type === 'rw:settings-patch') this.inbox = this.inbox.then(() => this.settingsPatch(message, session)).catch(fail);
    else if (message.type === 'rw:call') void this.answer(message, session);
  }
  private async answer({ id, method, args }: Extract<FrontendMessage, { type: 'rw:call' }>, session: string | undefined): Promise<void> {
    try {
      await this.inbox;
      await this.start();
      if (!Object.hasOwn(this.calls, method)) throw new Error('Unknown call.');
      const chatId = this.pages.get(session ?? '')?.chatId ?? null, chat = chatId === null ? null : await this.openChat(chatId);
      const value = await (this.calls[method] as (chat: ChatSession | null, ...args: unknown[]) => Promise<unknown>)(chat, ...(Array.isArray(args) ? args : []));
      this.post({ type: 'rw:reply', id, ok: true, value: value ?? null }, session);
    } catch (error) { this.post({ type: 'rw:reply', id, ok: false, error: error instanceof Error ? error.message : String(error) }, session); }
  }
  /**
   * The records of a chat that "Continue in a new chat" has just made, under the key it will be opened by. True once
   * they are on disk. Otherwise nothing of them stays, as the page takes the chat away again.
   */
  private async saveRecords(chatId: unknown, text: unknown): Promise<boolean> {
    if (typeof chatId !== 'string' || typeof text !== 'string' || text.length > MAX_VALUE) return false;
    const context = await this.contextOf(chatId), scope = context && this.scopeOf(context);
    if (!scope) return false;
    await this.load([scope]);
    if (this.gone.has(chatId)) return false;
    this.writers.delete(scope);
    this.commit(scope, text);
    // Asked before anything is awaited, so that it is about this write.
    if (!await this.files.written(scope)) {
      if (!this.gone.has(chatId)) this.commit(scope, null);
      return false;
    }
    this.loadedChat(chatId)?.core.changedOwner();
    this.sendStore([scope]);
    return true;
  }
  private readonly calls: { [M in keyof BackendCalls]: (chat: ChatSession | null, ...args: BackendCalls[M]['args']) => Promise<BackendCalls[M]['result'] | null> } = {
    readActiveLore: async chat => chat ? readActiveLore(this.spindle, this.userId, chat.context, chat.mirror.chat) : { books: [] },
    useRelease: async (chat, options) => {
      const active = await this.presetOf(chat?.chatId ?? null);
      const result = await installPreset(this.spindle, this.userId, { restore: options?.restore === true, ...(typeof options?.name === 'string' ? { name: options.name } : {}), ...(active?.ours ? { presetId: active.id } : {}) });
      this.presetChanged(null);
      return result;
    },
    presetEdited: async chat => { const active = await this.presetOf(chat?.chatId ?? null); return active?.ours === true && await presetEdited(this.spindle, this.userId, active.id); },
    releaseStatus: async chat => {
      const active = chat ? chat.context.presetActive : (await this.presetOf(null))?.ours === true;
      return !active ? { state: 'not-selected' } : chat?.request ?? { state: 'selected-awaiting-request' };
    },
    requestStoryUpdate: async (chat, kind) => await chat?.core.services.requests.queue(kind) === true,
    queuePublicContext: async (chat, selection) => await chat?.core.services.publicContext.queue(selection) === true,
    publicContextStatus: async chat => chat?.core.services.publicContext.status() ?? null,
    groupLore: async chat => chat?.core.services.fame.read().lore ?? {},
    cards: async () => {
      const cards: CharacterInfo[] = [];
      for (;;) {
        const { data, total } = await this.spindle.characters.list({ limit: 200, offset: cards.length, userId: this.userId });
        cards.push(...data.map(({ id, name }) => ({ id, name })));
        if (!data.length || cards.length >= total) return cards;
      }
    },
    saveRecords: async (_, records) => this.saveRecords(records?.chatId, records?.text),
    toast: async (_, notice) => {
      if (typeof notice?.text !== 'string' || !notice.text.trim()) return false;
      this.toast(notice.text.slice(0, 1000), typeof notice.duration === 'number' ? notice.duration : undefined, notice.kind === 'success' ? 'success' : 'warning');
      return true;
    },
    missingPermissions: async () => (this.spindle.manifest.permissions ?? []).filter(permission => !this.spindle.permissions.has(permission)),
  };
}
