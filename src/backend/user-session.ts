// Everything the backend holds for one user: the saved texts, the settings, the open chats and the pages that
// show them. Nothing here is shared between users.
import type { SpindleAPI, UserPresetDTO } from 'lumiverse-spindle-types';
import { IDENTIFIER, PROTOCOL, type BackendCalls, type BackendMessage, type CharacterInfo, type ChatContext, type FrontendMessage, type RadianceSettings, type Snapshot } from '../shared/contract';
import { toWire } from '../compat/messages';
import { createStore, type MemoryStore } from '../compat/store';
import { keyFromParts, scopeParts } from '#up/host-state.js';
import { preferencesKey } from '#up/preferences.js';
import { ChatSession, type Running } from './chat-session';
import { SETTINGS_KEY, UserFiles, receiptFolder, receiptScope } from './files';
import { readActiveLore } from './lore';
import { installPreset, isRadiancePreset, presetEdited } from './preset';

/** Groups have no id of their own in Lumiverse. One name for all keeps a branch beside the chat it came from. */
const GROUP = 'group';
const MAX_VALUE = 5_000_000;
const IDLE = 10 * 60_000, MAX_IDLE_CHATS = 6;

/** What a generation runs with, where that differs from what is selected. */
export interface ContextChoice { personaId?: string | null; presetId?: string | null; presetMetadata?: unknown; speaker?: string | null }
interface PresetInfo { id: string; name: string; ours: boolean }

/**
 * One loaded page. The client and the workspace frame in it hear the same messages, so they share the count.
 * asked: the chat it said is open, which is not always one that could be read.
 */
interface Page { session: string | undefined; chatId: string | null; asked: string | null; seq: number }
type Numbered = Extract<BackendMessage, { seq: number }>;
type Unnumbered<T> = T extends Numbered ? Omit<T, 'seq'> : never;
type Outgoing = Unnumbered<Numbered> | Exclude<BackendMessage, Numbered>;

export class UserSession {
  settings: RadianceSettings = {};
  /** False once this host turned out not to keep the vault. */
  vaultWorks: boolean;
  readonly store: MemoryStore;
  readonly files: UserFiles;
  private chats = new Map<string, ChatSession>();
  private pages = new Map<string, Page>();
  private running = new Map<string, Running>();
  /** Who wrote a key last, and the revision before the first of that writer's writes in a row. */
  private writers = new Map<string, { client: string; since: number }>();
  /** Keys that were looked up on disk. Any other may hold something nobody has seen yet. */
  private known = new Map<string, Promise<void>>();
  private presets = new Map<string, Promise<PresetInfo | null>>();
  private inbox: Promise<unknown> = Promise.resolve();
  private ready: Promise<void> | null = null;
  private settingsRev = 0;

  constructor(readonly spindle: SpindleAPI, readonly userId: string, readonly innerChatter: string) {
    this.files = new UserFiles(spindle, userId);
    this.vaultWorks = (spindle.host?.capabilities?.['chat-lean-messages-v1'] ?? 0) >= 1;
    // Writes of the trackers themselves. A view's writes come through storeSet().
    this.store = createStore([], ({ key, value }) => {
      if (!this.known.has(key) && !receiptScope(key)) throw new Error('This workspace is not loaded yet.');
      this.writers.delete(key);
      this.commit(key, value);
      this.sendStore([key]);
    });
  }

  warn(text: string, error: unknown): void { this.spindle.log.warn(error ? `${text}: ${error instanceof Error ? error.message : String(error)}` : text); }

  // --------------------------------------------------------------- saved --
  /** What every chat needs: the settings and the texts that belong to no chat. */
  start(): Promise<void> {
    return this.ready ??= (async () => {
      for (const { key, value, rev } of await this.files.readFolder('other')) { this.known.set(key, Promise.resolve()); if (this.store.revOf(key) < rev) this.store.adopt(key, value, rev); }
      await this.load([preferencesKey(this.userId)]);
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
  hasWorkspace(context: ChatContext): boolean { const scope = this.scopeOf(context); return !!scope && this.store.getItem(scope) !== null; }
  /** Brings everything a chat's trackers may read into memory. */
  async loadFor(context: ChatContext): Promise<void> {
    const scope = this.scopeOf(context);
    if (!scope) return;
    const folder = receiptFolder(scope);
    const first = !this.known.has(scope);
    await this.load([scope]);
    if (first && folder) for (const { key, value, rev } of await this.files.readFolder(folder)) if (this.store.revOf(key) < rev) this.store.adopt(key, value, rev);
    if (context.branchedFrom && this.store.getItem(scope) === null) {
      const parts = scopeParts(scope);
      await this.load([keyFromParts([...parts.slice(0, 3), context.branchedFrom, parts[4]])]);
    }
  }
  private commit(key: string, value: string | null): void {
    const rev = this.store.revOf(key) + 1;
    this.store.adopt(key, value, rev);
    this.files.write(key, value, rev);
  }
  settingsChanged(): void {
    this.files.write(SETTINGS_KEY, JSON.stringify(this.settings), ++this.settingsRev);
    for (const page of this.pages.values()) this.send(page, { type: 'rw:settings', settings: this.settings });
  }

  // -------------------------------------------------------------- context --
  private async preset(id: string): Promise<PresetInfo | null> {
    let found = this.presets.get(id);
    if (!found) {
      found = this.spindle.presets.get(id, this.userId).then((preset: UserPresetDTO | null) => preset && { id, name: preset.name, ours: isRadiancePreset(preset) });
      this.presets.set(id, found);
      found.catch(() => this.presets.delete(id));
    }
    return found;
  }
  /** The preset a chat uses, or the one a generation came with. */
  async presetOf(chatId: string | null, choice: ContextChoice = {}): Promise<PresetInfo | null> {
    try {
      const id = choice.presetId !== undefined ? choice.presetId : (await this.spindle.presets.getActive(chatId ?? undefined, this.userId)).preset_id;
      return id ? await this.preset(id) : null;
    } catch (error) {
      // Without the permission, a generation still says whether its preset carries our mark.
      if (choice.presetId && choice.presetMetadata !== undefined) return { id: choice.presetId, name: '', ours: isRadiancePreset({ name: '', metadata: { [IDENTIFIER]: choice.presetMetadata } }) };
      this.warn('Could not read the preset in use', error);
      return null;
    }
  }
  presetChanged(id: unknown): void {
    if (typeof id === 'string') this.presets.delete(id); else this.presets.clear();
    this.contextChanged();
  }
  private async persona(id: string | null | undefined): Promise<{ id: string; name: string } | null> {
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
    return {
      chatId, account: this.userId, personaId: persona?.id ?? null, userName: persona?.name || 'User',
      characterId: group ? (choice.speaker && ids.includes(choice.speaker) ? choice.speaker : null) : ids[0] ?? null,
      characters, groupId: group ? GROUP : null, branchedFrom: typeof metadata.branched_from === 'string' ? metadata.branched_from : null,
      presetName: preset?.name || null, presetActive: preset?.ours === true,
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
  started(info: Running): void {
    this.running.set(info.chatId, info);
    this.sendGenerating(info, true);
  }
  finished(chatId: string, generationId: string, outcome: 'ended' | 'stopped' | 'failed', messageId?: string, type?: string): void {
    const current = this.running.get(chatId);
    const info = current?.generationId === generationId ? current : { generationId, chatId, type: type ?? 'normal', startedAt: 0 };
    if (info === current) { this.running.delete(chatId); this.sendGenerating(info, false); }
    const chat = this.chats.get(chatId);
    if (chat) chat.run(() => chat.settle(info, outcome, messageId)).catch(error => this.warn('Could not take in a reply', error));
  }
  async forgetChat(chatId: string): Promise<void> {
    this.running.delete(chatId);
    const chat = this.chats.get(chatId);
    this.chats.delete(chatId);
    chat?.dispose();
    this.dropKeys(parts => parts[3] === chatId);
    await this.files.forget({ chat: chatId });
  }
  async forgetCharacter(character: string): Promise<void> {
    this.dropKeys(parts => parts[1] === 'character' && parts[2] === character);
    await this.files.forget({ character });
  }
  private dropKeys(match: (parts: string[]) => boolean): void {
    for (const { key } of this.store.entries()) {
      const parts = scopeParts(key) ?? receiptScope(key);
      if (parts && match(parts)) { this.store.adopt(key, null, this.store.revOf(key) + 1); this.writers.delete(key); }
    }
  }
  /** A name, a persona or a preset changed somewhere: every open chat looks again. */
  contextChanged(): void {
    for (const chat of this.chats.values()) chat.refreshSoon();
    for (const page of this.pages.values()) if (page.chatId === null) void this.hello(page.asked, page.session).catch(error => this.warn('Could not look again', error));
  }

  // ---------------------------------------------------------------- pages --
  private send(page: Page, message: Outgoing): void {
    const numbered = message.type === 'rw:messages' || message.type === 'rw:context' || message.type === 'rw:store' || message.type === 'rw:settings';
    this.post(numbered ? { ...message, seq: ++page.seq } as BackendMessage : message as BackendMessage, page.session);
  }
  private post(message: BackendMessage, session: string | undefined): void {
    this.spindle.sendToFrontend(message, this.userId, session === undefined ? undefined : { frontendSessionId: session });
  }
  private showing(chatId: string): Page[] { return [...this.pages.values()].filter(page => page.chatId === chatId); }
  sendMessages(chat: ChatSession, from: number): void {
    const pages = this.showing(chat.chatId);
    if (!pages.length) return;
    const messages = chat.mirror.chat.slice(from).map(toWire);
    for (const page of pages) this.send(page, { type: 'rw:messages', chatId: chat.chatId, from, messages });
  }
  /** moved: another workspace belongs to it now, so its saved text goes along. */
  sendContext(chat: ChatSession, moved: boolean): void {
    for (const page of this.showing(chat.chatId)) {
      if (moved) void this.sendSnapshot(page, chat); else this.send(page, { type: 'rw:context', chatId: chat.chatId, context: chat.context });
    }
  }
  private sendGenerating({ chatId, type }: Running, generating: boolean): void {
    for (const page of this.showing(chatId)) this.send(page, { type: 'rw:generating', chatId, generating, generationType: type });
  }
  private concerns(key: string, chatId: string | null): boolean {
    const parts = scopeParts(key) ?? receiptScope(key);
    return !parts || parts[3] === chatId;
  }
  private sendStore(keys: string[], origin?: string, from?: Page): void {
    const entries = (list: string[]) => list.map(key => ({ key, value: this.store.getItem(key), rev: this.store.revOf(key) }));
    for (const page of this.pages.values()) {
      const list = page === from ? keys : keys.filter(key => this.concerns(key, page.chatId));
      if (list.length) this.send(page, { type: 'rw:store', entries: entries(list), ...(origin ? { origin } : {}) });
    }
    // A page this backend does not know, from before a restart. The number makes it ask for everything.
    if (from && !this.pages.has(from.session ?? '')) this.post({ type: 'rw:store', seq: 0, entries: entries(keys), ...(origin ? { origin } : {}) }, from.session);
  }
  private async sendSnapshot(page: Page, chat: ChatSession | null): Promise<void> {
    const context = chat?.context ?? await this.contextOf(null);
    if (!context || this.pages.get(page.session ?? '') !== page) return;
    page.chatId = context.chatId;
    const snapshot: Snapshot = {
      protocol: PROTOCOL, version: String(this.spindle.manifest.version ?? ''), seq: ++page.seq, context,
      messages: chat ? chat.mirror.chat.map(toWire) : [],
      store: this.store.entries().filter(entry => this.concerns(entry.key, context.chatId)),
      settings: this.settings, generating: !!chat && this.running.has(chat.chatId),
    };
    this.post({ type: 'rw:snapshot', snapshot }, page.session);
  }
  pageClosed(session: string): void { this.pages.delete(session); }
  /** Permissions changed: what could not be read before may be readable now, and the other way round. */
  startAgain(): void { this.presets.clear(); this.contextChanged(); }

  private async hello(chatId: string | null, session: string | undefined): Promise<void> {
    // What the page wrote before it asked is part of the answer.
    await this.inbox;
    await this.start();
    let chat: ChatSession | null = null;
    if (chatId !== null) try {
      const opened = await this.openChat(chatId);
      if (opened) { await opened.run(() => opened.refresh()); chat = opened; }
    } catch (error) { this.warn('Could not open the chat', error); }
    // A branch settles, and a chat that was never saved shows its defaults, before anybody looks.
    chat?.core.values();
    const id = session ?? '', page = this.pages.get(id) ?? { session, chatId: null, asked: null, seq: 0 };
    page.asked = chatId;
    this.pages.set(id, page);
    await this.sendSnapshot(page, chat);
  }

  private async storeSet(message: Extract<FrontendMessage, { type: 'rw:store-set' }>, session: string | undefined): Promise<void> {
    const { key, value, clientId, id, baseRev } = message;
    if (typeof key !== 'string' || !key.startsWith('radiance-within:') || key.length > 8000 || key === SETTINGS_KEY || !(value === null || typeof value === 'string' && value.length <= MAX_VALUE)) return;
    await this.start();
    await this.load([key]);
    const now = this.store.getItem(key), rev = this.store.revOf(key), writer = this.writers.get(key);
    const page = this.pages.get(session ?? '') ?? { session, chatId: null, asked: null, seq: 0 };
    if (value !== now) {
      // Based on what stands here, or on something only this same client has changed since.
      const current = baseRev === rev || (writer?.client === clientId && baseRev >= writer.since);
      if (!current) { this.post({ type: 'rw:store-conflict', id, origin: clientId, entry: { key, value: now, rev } }, session); return; }
      if (writer?.client !== clientId) this.writers.set(key, { client: clientId, since: rev });
      this.commit(key, value);
      for (const chat of this.chats.values()) chat.core.changedOwner();
    }
    this.sendStore([key], clientId, page);
  }
  private async settingsPatch(patch: Partial<RadianceSettings>): Promise<void> {
    if (!patch || typeof patch !== 'object' || Array.isArray(patch)) return;
    await this.start();
    for (const [key, value] of Object.entries(patch)) if (value === null || value === undefined) delete this.settings[key]; else if (!['__proto__', 'constructor', 'prototype'].includes(key)) this.settings[key] = value;
    for (const chat of this.chats.values()) chat.core.changedOwner();
    this.settingsChanged();
  }

  receive(message: FrontendMessage, session: string | undefined): void {
    const fail = (error: unknown) => this.warn(`Could not handle ${message.type}`, error);
    if (message.type === 'rw:hello') void this.hello(typeof message.chatId === 'string' && message.chatId ? message.chatId : null, session).catch(fail);
    // Writes keep their order.
    else if (message.type === 'rw:store-set') this.inbox = this.inbox.then(() => this.storeSet(message, session)).catch(fail);
    else if (message.type === 'rw:settings-patch') this.inbox = this.inbox.then(() => this.settingsPatch(message.patch)).catch(fail);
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
      // Upstream compares the sections of a sent request with its preset file. Lumiverse assembles them its own way.
      return { state: !active ? 'not-selected' : chat?.wrote ? 'unverified' : 'selected-awaiting-request' };
    },
    requestStoryUpdate: async (chat, kind) => await chat?.core.services.requests.queue(kind) === true,
    queuePublicContext: async (chat, selection) => await chat?.core.services.publicContext.queue(selection) === true,
    publicContextStatus: async chat => chat?.core.services.publicContext.status() ?? null,
    missingPermissions: async () => (this.spindle.manifest.permissions ?? []).filter(permission => !this.spindle.permissions.has(permission)),
  };
}
