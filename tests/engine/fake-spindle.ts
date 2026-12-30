// A small Lumiverse 1.3 for tests: the parts of its chats, generation and extension services this port uses,
// with the order of their events and the differences between its own messages and what getMessages gives.
// Source: src/services/chats.service.ts, src/services/generate.service.ts, src/spindle/worker-host.ts.
//
// Everything between host and extension goes through two queues, a message at a time and copied, as it does
// between two processes.
import type { SpindleAPI } from 'lumiverse-spindle-types';

export const IDENTIFIER = 'radiance_within';
export const PRESET = 'Radiance Within Holo Alpha 1';
const copy = <T>(value: T): T => value === undefined ? value : structuredClone(value);
const hop = () => new Promise<void>(resolve => setImmediate(resolve));

export interface Row {
  id: string; chat_id: string; index_in_chat: number; is_user: boolean; name: string; content: string; send_date: number;
  swipe_id: number; swipes: string[]; swipe_dates: number[]; extra: Record<string, any>; parent_message_id: null; branch_id: null; created_at: number;
}
interface Chat { id: string; user: string; character_id: string | null; name: string; metadata: Record<string, any>; created_at: number; updated_at: number }
interface Generation { id: string; controller: AbortController; done: Promise<void> }

export interface GenerateOptions {
  text?: string;
  /** The reply, for one that depends on the prompt. */
  answer?: (prompt: string) => string;
  messageId?: string;
  background?: boolean;
  /** Stops with this much of the text: 0 for before the prompt went out. */
  stopAfter?: number;
  fail?: boolean;
  dry?: boolean;
  /** The name the interceptor is told of a dry run by. */
  dryName?: 'dryRun' | 'isDryRun';
  presetId?: string | null;
  personaId?: string;
  speaker?: string;
  /** "Edit and send" in place: the history ends with this message, and no message is announced for the reply. */
  upTo?: string;
  /** Runs once the prompt is built and before the reply is saved. */
  meanwhile?: () => unknown;
}

export class FakeLumiverse {
  clock = Date.parse('2026-03-01T10:00:00Z') / 1000;
  chats = new Map<string, Chat>();
  rows: Row[] = [];
  characters = new Map<string, any>();
  personas = new Map<string, any>();
  presets = new Map<string, any>();
  books = new Map<string, any>();
  settings = new Map<string, any>();
  files = new Map<string, string>();
  /** The switches a profile lays over the preset, by user (preset-profiles.service.ts). */
  blockStates = new Map<string, Record<string, boolean>>();
  /** Regex scripts of all users, with what an extension may not see in `owner` and `user`. */
  scripts: any[] = [];
  /** What Lumiverse's own macros give. Unknown ones stay as they are written. */
  macros: (text: string) => string | Promise<string> = text => text.replaceAll('{{time}}', '14:05');
  /** What an extension asked for that a test may want to count: macros.resolve, and changes of regex scripts. */
  asked: { method: string; user: string; input: any }[] = [];
  granted = new Set(['chats', 'chat_mutation', 'generation', 'interceptor', 'presets', 'characters', 'personas', 'world_books', 'ui_panels']);
  capabilities: Record<string, number> = { 'chat-lean-messages-v1': 1, 'frontend-session-routing-v1': 1 };
  logs: string[] = [];
  toasts: string[] = [];
  /** Preset bindings of single chats, by chat id (preset-profiles.service.ts). A deleted chat leaves its binding. */
  bindings = new Map<string, { preset_id: string; block_states: Record<string, boolean>; [key: string]: unknown }>();
  /** REST requests of pages that fail with a server error, and every one that was made. */
  refuse: (request: string) => boolean = () => false;
  /** A promise here keeps the request waiting, until it resolves or the page gives up. */
  stall: (request: string) => Promise<unknown> | void = () => {};
  requests: string[] = [];
  /** What they carried. */
  bodies = new Map<string, any>();
  /** Audio files. Lumiverse deletes those a deleted chat's messages name, whoever else names them. */
  audio = new Set<string>();
  /** Lumiverse does not open a chat by its route. */
  noRoute = false;
  /** Names of storage files whose reading fails. */
  broken = new Set<string>();
  updates = 0;
  private ids = 0;
  private toWorker: (() => unknown)[] = [];
  private toHost: (() => unknown)[] = [];
  private pumping = 0;
  private worker = 0;
  private handlers = new Map<string, Set<(payload: any, userId?: string) => void>>();
  private interceptor: ((messages: any[], context: any) => Promise<any>) | null = null;
  private lore: ((context: any) => Promise<any>) | null = null;
  private frontend: ((payload: any, userId: string, session?: string) => void) | null = null;
  private changed: ((detail: any) => void)[] = [];
  private pages = new Map<string, { user: string; receive(payload: any): void; events: Map<string, Set<(payload: any) => void>> }>();
  private running = new Map<string, Generation>();

  constructor() {
    for (const [id, name] of [['mira', 'Mira'], ['tomas', 'Tomas']]) this.characters.set(id!, { id, name, extensions: {}, world_book_ids: [] });
    this.presets.set('p-ours', { id: 'p-ours', name: PRESET, metadata: {}, prompt_order: [], cache_revision: 1 });
    this.presets.set('p-other', { id: 'p-other', name: 'Something else', metadata: {}, prompt_order: [], cache_revision: 1 });
    this.addUser('u1', 'Ari'); this.addUser('u2', 'Bo');
  }
  addUser(user: string, name: string): void {
    this.personas.set(`persona-${user}`, { id: `persona-${user}`, user, name, is_default: true, attached_world_book_id: null });
    this.settings.set(`${user} activeLoomPresetId`, 'p-ours');
    this.settings.set(`${user} activePersonaId`, `persona-${user}`);
  }
  id(kind: string): string { return `${kind}-${++this.ids}`; }
  later(seconds = 7): number { this.clock += seconds; return this.clock; }

  // -------------------------------------------------------------- queues --
  private post(queue: 'toWorker' | 'toHost', task: () => unknown): void { this[queue].push(task); void this.pump(queue); }
  private active = new Set<string>();
  private async pump(queue: 'toWorker' | 'toHost'): Promise<void> {
    if (this.active.has(queue)) return;
    this.active.add(queue); this.pumping++;
    while (this[queue].length) { await hop(); await null; const task = this[queue].shift(); try { task?.(); } catch (error) { this.logs.push(`queue: ${error}`); } }
    this.active.delete(queue); this.pumping--;
  }
  /** Waits until nothing moves between host, extension and pages. */
  async settle(ms = 0): Promise<void> {
    for (let quiet = 0; quiet < 6;) { await hop(); quiet = this.pumping || this.toHost.length || this.toWorker.length ? 0 : quiet + 1; }
    if (ms) { await new Promise(resolve => setTimeout(resolve, ms)); await this.settle(); }
  }
  private ask<T>(permission: string | null, task: () => T | Promise<T>): Promise<T> {
    const worker = this.worker;
    return new Promise((resolve, reject) => this.post('toHost', async () => {
      if (worker !== this.worker) return;
      try {
        if (permission && !this.granted.has(permission)) throw new Error(`PERMISSION_DENIED: ${permission}`);
        const result = copy(await task());
        this.post('toWorker', () => resolve(result));
      } catch (error) { this.post('toWorker', () => reject(error)); }
    }));
  }
  private static needs: Record<string, string> = {
    CHAT_DELETED: 'chats', CHAT_FORKED: 'chats', MESSAGE_SENT: 'chats', MESSAGE_EDITED: 'chats', MESSAGE_DELETED: 'chats', MESSAGE_SWIPED: 'chats', SWIPE_EDITED: 'chats',
    GENERATION_STARTED: 'generation', GENERATION_ENDED: 'generation', GENERATION_STOPPED: 'generation', CHARACTER_EDITED: 'characters', CHARACTER_DELETED: 'characters',
    PERSONA_CHANGED: 'personas', PRESET_CHANGED: 'presets', PRESET_DELETED: 'presets',
    WORLD_BOOK_CHANGED: 'world_books', WORLD_BOOK_DELETED: 'world_books', WORLD_BOOK_LIBRARY_CHANGED: 'world_books', WORLD_BOOK_ENTRY_CHANGED: 'world_books', WORLD_BOOK_ENTRY_DELETED: 'world_books',
  };
  emit(event: string, payload: any, user: string): void {
    for (const page of this.pages.values()) if (page.user === user) for (const listener of page.events.get(event) ?? []) { const given = copy(payload); setImmediate(() => listener(given)); }
    const permission = FakeLumiverse.needs[event];
    if (permission && !this.granted.has(permission)) return;
    const given = copy(event === 'CHAT_CHANGED' ? { chatId: payload.chatId } : payload);
    this.post('toWorker', () => { for (const handler of this.handlers.get(event) ?? []) handler(given, user); });
  }

  // --------------------------------------------------------------- chats --
  newChat(user = 'u1', { character = 'mira' as string | null, metadata = {}, greeting = '*Mira waves.* "Hello."' } = {}): string {
    // Lumiverse names a chat without a name after its character.
    const chat: Chat = { id: this.id('chat'), user, character_id: character, name: this.characters.get(character!)?.name ?? '', metadata, created_at: this.clock, updated_at: this.clock };
    this.chats.set(chat.id, chat);
    if (greeting) this.create(chat.id, { is_user: false, name: 'Mira', content: greeting, extra: { greeting: true } });
    return chat.id;
  }
  messages(chatId: string): Row[] { return this.rows.filter(row => row.chat_id === chatId).sort((a, b) => a.index_in_chat - b.index_in_chat); }
  row(id: string): Row { const row = this.rows.find(item => item.id === id); if (!row) throw new Error(`no message ${id}`); return row; }
  last(chatId: string): Row { return this.messages(chatId).at(-1)!; }
  private user(chatId: string): string { return this.chats.get(chatId)!.user; }
  create(chatId: string, { is_user, name, content, extra = {} }: { is_user: boolean; name: string; content: string; extra?: Record<string, any> }): Row {
    const row: Row = { id: this.id('m'), chat_id: chatId, index_in_chat: Math.max(-1, ...this.messages(chatId).map(item => item.index_in_chat)) + 1, is_user, name, content,
      send_date: this.clock, swipe_id: 0, swipes: [content], swipe_dates: [this.clock], extra, parent_message_id: null, branch_id: null, created_at: this.clock };
    this.rows.push(row);
    this.emit('MESSAGE_SENT', { chatId, message: row }, this.user(chatId));
    return row;
  }
  say(chatId: string, content: string): Row {
    this.later();
    const user = this.user(chatId);
    return this.create(chatId, { is_user: true, name: this.persona(user)?.name ?? 'User', content, extra: { persona_id: this.persona(user)?.id } });
  }
  update(id: string, patch: { content?: string; contentSwipeId?: number; swipe_id?: number; swipes?: string[]; extra?: Record<string, any> }): void {
    const row = this.row(id), before = row.swipe_id, shaped = patch.swipe_id !== undefined || patch.swipes !== undefined;
    if (patch.swipes) row.swipes = [...patch.swipes];
    if (patch.swipe_id !== undefined) { if (patch.swipe_id < 0 || patch.swipe_id >= row.swipes.length) throw new Error('updateMessage: swipe_id out of range'); row.swipe_id = patch.swipe_id; }
    if (patch.content !== undefined) row.swipes[patch.contentSwipeId ?? row.swipe_id] = patch.content;
    if (patch.extra) row.extra = patch.extra;
    row.content = row.swipes[row.swipe_id]!;
    this.emit('MESSAGE_EDITED', { chatId: row.chat_id, message: row }, this.user(row.chat_id));
    if (shaped) this.emit('SWIPE_EDITED', { chatId: row.chat_id, message: row, previousSwipeId: before }, this.user(row.chat_id));
  }
  edit(id: string, content: string): void { this.update(id, { content }); }
  hide(id: string, hidden: boolean): void { this.update(id, { extra: { ...this.row(id).extra, hidden } }); }
  remove(id: string): void {
    const { chat_id } = this.row(id);
    this.rows = this.rows.filter(row => row.id !== id);
    this.emit('MESSAGE_DELETED', { chatId: chat_id, messageId: id }, this.user(chat_id));
  }
  private swiped(row: Row, action: string, swipeId: number, previousSwipeId?: number): void { row.content = row.swipes[row.swipe_id]!; this.emit('MESSAGE_SWIPED', { chatId: row.chat_id, message: row, action, swipeId, previousSwipeId }, this.user(row.chat_id)); }
  addSwipe(id: string, content: string, select = true): void { const row = this.row(id); row.swipes.push(content); row.swipe_dates.push(this.clock); if (select) row.swipe_id = row.swipes.length - 1; this.swiped(row, 'added', row.swipes.length - 1); }
  swipeTo(id: string, index: number): void { const row = this.row(id), before = row.swipe_id; row.swipe_id = index; this.swiped(row, 'navigated', index, before); }
  deleteSwipe(id: string, index: number): void {
    const row = this.row(id), before = row.swipe_id;
    row.swipes.splice(index, 1); row.swipe_dates.splice(index, 1);
    if (index < before) row.swipe_id--; else if (index === before) row.swipe_id = Math.min(before, row.swipes.length - 1);
    this.swiped(row, 'deleted', index, before);
  }
  branch(chatId: string, atMessage: string): string {
    const source = this.chats.get(chatId)!, id = this.id('chat');
    this.chats.set(id, { ...copy(source), id, metadata: { ...copy(source.metadata), branched_from: chatId, branch_at_message: atMessage } });
    for (const row of this.messages(chatId)) if (row.index_in_chat <= this.row(atMessage).index_in_chat) this.rows.push({ ...copy(row), id: this.id('m'), chat_id: id });
    this.emit('CHAT_FORKED', { sourceChatId: chatId, forkedChatId: id }, source.user);
    return id;
  }
  deleteChat(id: string): void { const user = this.user(id); for (const row of this.messages(id)) for (const item of row.extra.attachments ?? []) if (item.type === 'audio') this.audio.delete(item.image_id); this.chats.delete(id); this.rows = this.rows.filter(row => row.chat_id !== id); this.emit('CHAT_DELETED', { id }, user); }
  /** Its chats go first, each with an event of its own; a group's chats stay. */
  deleteCharacter(id: string, user = 'u1'): void { for (const chat of [...this.chats.values()]) if (chat.user === user && chat.character_id === id && !chat.metadata.group) this.deleteChat(chat.id); this.characters.delete(id); this.emit('CHARACTER_DELETED', { id, status: 'completed' }, user); }
  /** A setting an extension's backend is not told about; pages are. */
  set(user: string, key: string, value: any): void { this.settings.set(`${user} ${key}`, value); this.emit('SETTINGS_UPDATED', { key, value }, user); }
  persona(user: string): any { return this.personas.get(this.settings.get(`${user} activePersonaId`)) ?? [...this.personas.values()].find(item => item.user === user && item.is_default) ?? null; }

  // ---------------------------------------------------------------- REST --
  /** What a signed-in page of this user can ask (chats.routes.ts, preset-profiles.routes.ts), as far as the port does. */
  fetch(user: string) {
    return async (url: string, init: RequestInit = {}): Promise<Response> => {
      await hop();
      const method = init.method ?? 'GET', path = url.replace('/api/v1/', ''), body = init.body ? JSON.parse(String(init.body)) : undefined;
      const request = `${method} ${path}`;
      this.requests.push(request);
      this.bodies.set(request, body);
      const held = this.stall(request);
      if (held) await new Promise((resolve, reject) => { void held.then(resolve); init.signal?.addEventListener('abort', () => reject(init.signal!.reason)); });
      if (this.refuse(request)) return Response.json({ error: 'Internal Server Error' }, { status: 500 });
      const missing = () => Response.json({ error: 'Not found' }, { status: 404 });
      const own = (id: string) => this.chats.get(id)?.user === user ? this.chats.get(id)! : null;
      let found: RegExpExecArray | null;
      if ((found = /^preset-profiles\/chat\/([^/]+)$/.exec(path))) {
        const id = found[1]!;
        if (method === 'GET') return this.bindings.has(id) ? Response.json(this.bindings.get(id)) : missing();
        if (method === 'DELETE') { if (!this.bindings.delete(id)) return missing(); this.emit('PRESET_PROFILE_CHANGED', { key: `presetProfile:chat:${id}`, binding: null }, user); return Response.json({ success: true }); }
        if (!own(id) || !this.presets.has(body.preset_id)) return missing();
        this.bindings.set(id, copy({ ...body, captured_at: this.clock }));
        this.emit('PRESET_PROFILE_CHANGED', { key: `presetProfile:chat:${id}` }, user);
        return Response.json(this.bindings.get(id));
      }
      if ((found = /^chats\/character-chats\/([^/]+)$/.exec(path))) return Response.json([...this.chats.values()].filter(chat => chat.user === user && chat.character_id === found![1] && !chat.metadata.group).map(({ id, name }) => ({ id, name })));
      if (request === 'POST chats/import') {
        const id = this.id('chat');
        this.chats.set(id, { id, user, character_id: body.character_id, name: body.chat.name || 'Imported Chat', metadata: copy(body.chat.metadata ?? {}), created_at: this.clock, updated_at: this.clock });
        // New ids, places counted from 0, and no event at all (bulkInsertMessages).
        body.messages.forEach((message: any, index: number) => this.rows.push({ ...copy(message), id: this.id('m'), chat_id: id, index_in_chat: index, parent_message_id: null, branch_id: null, created_at: message.send_date }));
        return Response.json({ chat_id: id, name: this.chats.get(id)!.name, message_count: body.messages.length }, { status: 201 });
      }
      // An edit of a message deletes no file (updateMessage).
      if (method === 'PUT' && (found = /^chats\/([^/]+)\/messages\/([^/]+)$/.exec(path)) && own(found[1]!)) {
        const row = this.row(found[2]!);
        row.extra = copy(body.extra);
        this.emit('MESSAGE_EDITED', { chatId: row.chat_id, message: row }, user);
        return Response.json(row);
      }
      found = /^chats\/([^/]+)(\/export|\/metadata)?$/.exec(path);
      const chat = found && own(found[1]!);
      if (!chat) return missing();
      if (method === 'DELETE') { this.deleteChat(chat.id); return Response.json({ success: true }); }
      if (method === 'PATCH') { for (const [key, value] of Object.entries(copy(body))) if (value === null) delete chat.metadata[key]; else chat.metadata[key] = value; this.emit('CHAT_CHANGED', { chatId: chat.id }, user); return Response.json(chat); }
      return Response.json(copy({ chat, messages: this.messages(chat.id) }));
    };
  }

  // --------------------------------------------------------- generations --
  /** What Lumiverse itself changes in a message on its way into a prompt: context filters, open font tags, regex scripts. */
  alter: (text: string) => string = text => text;
  /** The history as prompt assembly hands it on, and a preset with a block before and one after it. */
  private assemble(chatId: string, type: string, exclude: string | undefined, continued: string | undefined, upTo?: string): any[] {
    const end = upTo === undefined ? Infinity : this.row(upTo).index_in_chat;
    const history = this.messages(chatId).filter(row => row.id !== exclude && row.extra.hidden !== true && row.index_in_chat <= end)
      .map(row => ({ role: row.is_user ? 'user' : 'assistant', content: this.alter(row.content), __isChatHistory: true, sourceMessageId: row.id, sourceIndexInChat: row.index_in_chat }));
    const out: any[] = [{ role: 'system', content: 'Core engine.' }, ...history, { role: 'system', content: 'Formatting rules.' }];
    if (type === 'continue') {
      // finalizeContinuePrompt: the reply moves to the end and is no history any more.
      const [reply] = out.splice(out.findIndex(item => item.sourceMessageId === continued), 1);
      out.push({ role: 'assistant', content: reply.content }, { role: 'system', content: '[Continue your last message.]' });
    }
    return out;
  }
  /** Which entries of the chat's books an extension leaves out of the scan. It runs before the prompt is built. */
  async scanLore(chatId: string, { exclude, purpose = 'prompt', ...settings }: { exclude?: string; purpose?: string; globalScanDepth?: number | null; maxRecursionPasses?: number } = {}): Promise<string[]> {
    if (!this.lore) return [];
    const chat = this.chats.get(chatId)!, entries = (chat.metadata.chat_world_book_ids ?? []).flatMap((id: string) => this.books.get(id)?.entries ?? []);
    const messages = this.messages(chatId).filter(row => row.id !== exclude).map(({ id, is_user, content, swipe_id, index_in_chat }) => ({ id, role: is_user ? 'user' : 'assistant', content, is_user, is_greeting: false, swipe_id, index_in_chat }));
    const context = { purpose, chatId, characterId: chat.character_id, userId: chat.user, entries, messages, chatTurn: messages.length, chatMetadata: chat.metadata, activationSettings: { globalScanDepth: null, maxRecursionPasses: 3, ...settings } };
    return new Promise(resolve => this.post('toWorker', () => void this.lore!(copy(context)).then(result => this.post('toHost', () => resolve(result?.disabled ?? [])))));
  }
  private async intercept(messages: any[], context: any, signal: AbortSignal): Promise<{ messages: any[]; breakdown?: any[] }> {
    if (!this.interceptor || !this.granted.has('interceptor')) return { messages };
    const worker = this.worker;
    return new Promise((resolve, reject) => {
      signal.addEventListener('abort', () => reject(signal.reason), { once: true });
      const given = copy(messages);
      this.post('toWorker', () => {
        const inner = new AbortController();
        signal.addEventListener('abort', () => inner.abort(signal.reason), { once: true });
        void this.interceptor!(given, { ...copy(context), signal: inner.signal }).then(result => {
          if (worker === this.worker) this.post('toHost', () => resolve(copy(Array.isArray(result) ? { messages: result } : result)));
        }, error => { this.logs.push(`interceptor: ${error}`); this.post('toHost', () => resolve({ messages })); });
      });
    });
  }
  /** One reply, from the button to the saved message. Gives the prompt that would go to the model. */
  async generate(chatId: string, type: string = 'normal', options: GenerateOptions = {}): Promise<{ prompt: any[]; breakdown: any[]; messageId?: string; left?: string[] }> {
    const chat = this.chats.get(chatId)!, { user } = chat, { dry = false } = options;
    let { text = 'She nods.' } = options;
    if (!dry && ['swipe', 'regenerate', 'continue'].includes(type) && !options.messageId && this.last(chatId)?.is_user !== false) type = 'normal';
    const controller = new AbortController(), generationId = this.id('gen');
    if (!dry) {
      const other = this.running.get(chatId);
      if (other) { other.controller.abort(new Error('replaced')); await other.done; }
    }
    let finish!: () => void;
    if (!dry) this.running.set(chatId, { id: generationId, controller, done: new Promise(resolve => { finish = resolve; }) });
    const presetId = options.presetId !== undefined ? options.presetId : this.bindings.get(chatId)?.preset_id ?? this.settings.get(`${user} activeLoomPresetId`) ?? null, preset = presetId ? this.presets.get(presetId) : null;
    const speaker = options.speaker ?? chat.character_id ?? undefined, name = this.characters.get(speaker!)?.name ?? 'Assistant';
    const target = options.messageId ? this.row(options.messageId) : ['swipe', 'regenerate', 'continue'].includes(type) ? this.messages(chatId).findLast(row => !row.is_user) : undefined;
    let targetMessageId: string | undefined, exclude: string | undefined, swipe = target?.swipe_id ?? 0;
    this.later(1);
    if (dry) exclude = ['swipe', 'regenerate'].includes(type) ? target?.id : undefined;
    else if (type === 'swipe' || type === 'regenerate') { this.addSwipe(target!.id, '', !options.background); swipe = target!.swipes.length - 1; targetMessageId = exclude = target!.id; }
    else if (type === 'normal' && options.upTo === undefined) targetMessageId = exclude = this.create(chatId, { is_user: false, name, content: '', extra: speaker ? { character_id: speaker } : {} }).id;
    if (!dry) this.emit('GENERATION_STARTED', { generationId, chatId, targetMessageId, targetSwipeId: swipe, backgroundSwipe: options.background === true, characterId: speaker, characterName: name, generationType: type }, user);

    const save = (content: string) => {
      if (type === 'continue') this.update(target!.id, { content: `${target!.swipes[swipe]}${content}`, contentSwipeId: swipe });
      else if (type === 'normal' && options.upTo !== undefined) return this.create(chatId, { is_user: false, name, content, extra: speaker ? { character_id: speaker } : {} }).id;
      else if (type === 'normal') this.update(targetMessageId!, { content, contentSwipeId: 0 });
      else if (type !== 'impersonate' && type !== 'quiet') { const row = this.row(targetMessageId!); row.swipes[swipe] = content; this.swiped(row, 'updated', swipe); }
      return targetMessageId ?? target?.id;
    };
    try {
      if (options.stopAfter === 0) setImmediate(() => controller.abort(new Error('stopped')));
      const left = await this.scanLore(chatId, { exclude }), messages = this.assemble(chatId, type, exclude, target?.id, options.upTo);
      const context = { chatId, connectionId: 'c1', personaId: options.personaId ?? this.settings.get(`${user} activePersonaId`), generationType: type, [options.dryName ?? 'dryRun']: dry, userId: user, presetId, presetMetadata: preset?.metadata?.[IDENTIFIER] };
      const { messages: prompt, breakdown = [] } = await this.intercept(messages, context, controller.signal);
      if (dry) return { prompt, breakdown, left };
      if (options.answer) text = options.answer(prompt.map(item => item.content).join('\n'));
      await options.meanwhile?.();
      await hop();
      if (controller.signal.aborted) throw controller.signal.reason;
      if (options.stopAfter !== undefined || options.fail) {
        const messageId = save(text.slice(0, options.stopAfter ?? Math.ceil(text.length / 2)));
        if (options.fail) this.emit('GENERATION_ENDED', { generationId, chatId, messageId, error: 'The provider failed.', generationType: type }, user);
        else this.emit('GENERATION_STOPPED', { generationId, chatId, content: '' }, user);
        return { prompt, breakdown, messageId, left };
      }
      this.later();
      const messageId = save(text);
      this.running.delete(chatId);
      this.emit('GENERATION_ENDED', { generationId, chatId, messageId, content: text, generationType: type }, user);
      return { prompt, breakdown, messageId, left };
    } catch (error) {
      if (type === 'normal' && targetMessageId) this.remove(targetMessageId);
      this.emit('GENERATION_STOPPED', { generationId, chatId, content: '' }, user);
      return { prompt: [], breakdown: [] };
    } finally {
      if (this.running.get(chatId)?.id === generationId) this.running.delete(chatId);
      finish?.();
    }
  }
  stop(chatId: string): void { this.running.get(chatId)?.controller.abort(new Error('stopped')); }

  // ----------------------------------------------------------- extension --
  /** The extension runs again (lifecycle.ts): every page of every user is told. */
  started(): void { for (const user of new Set([...this.pages.values()].map(page => page.user))) this.emit('SPINDLE_EXTENSION_LOADED', { extensionId: 'x', identifier: IDENTIFIER, name: 'Radiance Within' }, user); }
  /** The extension stops at once, as Lumiverse stops it: whatever was under way is lost. */
  crash(): void { this.worker++; this.handlers.clear(); this.interceptor = null; this.lore = null; this.frontend = null; this.changed = []; this.toWorker = []; }
  permit(permission: string, granted: boolean): void {
    if (granted) this.granted.add(permission); else this.granted.delete(permission);
    if (permission === 'interceptor' && !granted) this.interceptor = null;
    this.post('toWorker', () => { for (const handler of this.changed) handler({ extensionId: 'x', permission, granted, allGranted: [...this.granted] }); });
  }
  private file(path: string, user: string): string { if (path.split('/').some(part => !part || part === '..')) throw new Error('Path traversal detected'); return `${user}/${path}`; }
  readonly spindle: SpindleAPI = this.api();
  private api(): SpindleAPI {
    const own = (chatId: string, user: string) => { const chat = this.chats.get(chatId); return chat?.user === user ? chat : null; };
    const page = <T>(list: T[], { limit = 50, offset = 0 }: { limit?: number; offset?: number } = {}) => ({ data: list.slice(offset, offset + Math.min(200, limit)), total: list.length });
    const script = ({ user: _, owner, ...row }: any) => ({ ...row, can_mutate: owner === IDENTIFIER });
    const metadataOf = (row: Row, options: any) => {
      const { spindle_metadata, ...extra } = row.extra;
      const metadata = options?.ownMetadataOnly ? (spindle_metadata?.[IDENTIFIER] !== undefined ? { [IDENTIFIER]: spindle_metadata[IDENTIFIER] } : undefined) : spindle_metadata;
      return { ...row, extra, role: row.is_user ? 'user' : row.extra.spindle_role === 'system' ? 'system' : 'assistant', hidden: row.extra.hidden === true, metadata,
        swipes: options?.light ? row.swipes.map((text, index) => index === row.swipe_id ? text : null) : row.swipes };
    };
    const api = {
      host: { descriptorVersion: 1, lumiverseVersion: '1.3.0', capabilities: this.capabilities, extensionInstallationId: 'x' },
      manifest: { version: '0.1.0', identifier: IDENTIFIER, permissions: ['chats', 'chat_mutation', 'generation', 'interceptor', 'presets', 'characters', 'personas', 'world_books', 'ui_panels'] },
      log: { info: (text: string) => this.logs.push(`info: ${text}`), warn: (text: string) => this.logs.push(`warn: ${text}`), error: (text: string) => this.logs.push(`error: ${text}`) },
      toast: Object.fromEntries(['success', 'warning'].map(kind => [kind, (text: string, options: any) => { if (!options?.userId) throw new Error('a toast for nobody'); this.toasts.push(kind === 'warning' ? text : `${kind}: ${text}`); }])),
      on: (event: string, handler: any) => {
        const permission = FakeLumiverse.needs[event];
        if (permission && !this.granted.has(permission)) throw new Error(`subscribed to ${event} without ${permission}`);
        (this.handlers.get(event) ?? this.handlers.set(event, new Set()).get(event)!).add(handler);
        return () => { this.handlers.get(event)?.delete(handler); };
      },
      registerWorldInfoInterceptor: (handler: any) => { if (!this.granted.has('generation')) throw new Error('registered without generation'); this.lore = handler; },
      registerInterceptor: (handler: any) => { this.interceptor = handler; return () => { if (this.interceptor === handler) this.interceptor = null; }; },
      onFrontendMessage: (handler: any) => { this.frontend = handler; return () => { this.frontend = null; }; },
      sendToFrontend: (payload: any, user: string, options?: { frontendSessionId?: string }) => {
        const given = copy(payload);
        if (!user) throw new Error('A message to every user.');
        this.post('toHost', () => { for (const [session, target] of this.pages) if (target.user === user && (options?.frontendSessionId === undefined || options.frontendSessionId === session)) target.receive(copy(given)); });
      },
      permissions: { has: (name: string) => this.granted.has(name), getGranted: async () => [...this.granted], onChanged: (handler: any) => { this.changed.push(handler); return () => { this.changed = this.changed.filter(item => item !== handler); }; }, onDenied: () => () => {} },
      chats: { get: (id: string, user: string) => this.ask('chats', () => own(id, user)) },
      chat: {
        getMessages: (chatId: string, options?: any) => this.ask('chat_mutation', () => { if (!this.chats.has(chatId)) throw new Error('Chat not found'); const all = this.messages(chatId); return (options?.tail ? all.slice(-options.tail) : all).map(row => metadataOf(row, options)); }),
        updateMessage: (chatId: string, id: string, patch: any) => this.ask('chat_mutation', () => {
          const row = this.row(id);
          if (row.chat_id !== chatId) throw new Error('Message not found');
          this.updates++;
          let extra: Record<string, any> | undefined;
          if (patch.ownMetadata !== undefined) {
            const bag = { ...row.extra.spindle_metadata };
            if (patch.ownMetadata === null) delete bag[IDENTIFIER]; else bag[IDENTIFIER] = patch.ownMetadata;
            extra = { ...row.extra, spindle_metadata: bag };
          }
          this.update(id, { content: patch.content, swipe_id: patch.swipe_id, swipes: patch.swipes, extra });
        }),
      },
      characters: { get: (id: string) => this.ask('characters', () => this.characters.get(id) ?? null), list: (options: any) => this.ask('characters', () => page([...this.characters.values()], options)) },
      personas: {
        get: (id: string, user: string) => this.ask('personas', () => { const found = this.personas.get(id); return found?.user === user ? found : null; }),
        getActive: (user: string) => this.ask('personas', () => this.personas.get(this.settings.get(`${user} activePersonaId`)) ?? null),
        getDefault: (user: string) => this.ask('personas', () => [...this.personas.values()].find(item => item.user === user && item.is_default) ?? null),
      },
      presets: {
        get: (id: string) => this.ask('presets', () => this.presets.get(id) ?? null),
        list: (options: any) => this.ask('presets', () => page([...this.presets.values()], options)),
        getActive: (chatId: string | undefined, user: string) => this.ask('presets', () => {
          if (chatId && !own(chatId, user)) throw new Error('Chat not found');
          const bound = chatId ? this.bindings.get(chatId) : undefined;
          if (bound) return { preset_id: bound.preset_id, source: 'chat', source_id: chatId, block_states: bound.block_states };
          return { preset_id: this.settings.get(`${user} activeLoomPresetId`) ?? null, source: 'none', source_id: null, block_states: this.blockStates.get(user) ?? {} };
        }),
        create: (input: any, user: string) => this.ask('presets', () => { const preset = { ...input, id: this.id('preset'), cache_revision: 1, updated_at: this.clock }; this.presets.set(preset.id, preset); this.emit('PRESET_CHANGED', { id: preset.id, preset }, user); return preset; }),
        update: (id: string, input: any, user: string) => this.ask('presets', () => { const preset = Object.assign(this.presets.get(id), input, { cache_revision: this.presets.get(id).cache_revision + 1 }); this.emit('PRESET_CHANGED', { id, preset }, user); return preset; }),
      },
      macros: {
        // An environment made for this one call: nothing a macro sets is kept (handleMacrosResolve).
        resolve: (text: string, { chatId, characterId, userId, commit = true }: any = {}) => this.ask(null, async () => {
          for (const [given, permission] of [[chatId, 'chats'], [characterId, 'characters']]) if (given && !this.granted.has(permission)) throw new Error(`PERMISSION_DENIED: ${permission}`);
          if (!userId) throw new Error('userId is required for contextual macro resolution');
          if (chatId && !own(chatId, userId)) throw new Error('Chat not found');
          if (characterId && !this.characters.has(characterId)) throw new Error('Character not found');
          this.asked.push({ method: 'macros.resolve', user: userId, input: { text, chatId, characterId, commit } });
          return { text: await this.macros(text), diagnostics: [] };
        }),
      },
      regex_scripts: {
        list: ({ userId, ...options }: any = {}) => this.ask('regex_scripts', () => page(this.scripts.filter(row => row.user === userId).map(script), options)),
        get: (id: string, user: string) => this.ask('regex_scripts', () => { const row = this.scripts.find(item => item.id === id && item.user === user); return row ? script(row) : null; }),
        create: (input: any, user: string) => this.ask('regex_scripts', () => {
          new RegExp(input.find_regex, input.flags ?? 'gi');
          if (this.scripts.some(row => row.user === user && input.script_id && row.script_id === input.script_id)) throw new Error('script_id already exists');
          this.asked.push({ method: 'regex_scripts.create', user, input });
          const row = { placement: ['ai_output'], target: ['response'], flags: 'gi', replace_string: '', scope: 'global', scope_id: null, disabled: false, ...input, id: this.id('regex'), user, owner: IDENTIFIER };
          this.scripts.push(row);
          return script(row);
        }),
        update: (id: string, input: any, user: string) => this.ask('regex_scripts', () => {
          const row = this.scripts.find(item => item.id === id && item.user === user);
          if (!row) throw new Error('Regex script not found');
          if (row.owner !== IDENTIFIER) throw new Error('PERMISSION_DENIED: not the owner');
          this.asked.push({ method: 'regex_scripts.update', user, input });
          return script(Object.assign(row, input));
        }),
      },
      world_books: {
        get: (id: string) => this.ask('world_books', () => this.books.get(id) ?? null),
        getGlobal: (user: string) => this.ask('world_books', () => this.settings.get(`${user} globalWorldBooks`) ?? []),
        entries: {
          list: (id: string, options: any) => this.ask('world_books', () => page(this.books.get(id)?.entries ?? [], options)),
          get: (id: string) => this.ask('world_books', () => [...this.books.values()].flatMap(book => book.entries).find(entry => entry.id === id) ?? null),
        },
      },
      userStorage: {
        exists: (path: string, user: string) => this.ask(null, () => this.files.has(this.file(path, user))),
        read: (path: string, user: string) => this.ask(null, () => { const text = this.files.get(this.file(path, user)); if (this.broken.has(path)) throw new Error('EIO: i/o error'); if (text === undefined) throw new Error('File not found'); return text; }),
        write: (path: string, data: string, user: string) => this.ask(null, () => { if (this.fullDisk) throw new Error('ENOSPC: no space left on device'); this.files.set(this.file(path, user), data); }),
        move: (from: string, to: string, user: string) => this.ask(null, () => { const text = this.files.get(this.file(from, user)); if (text === undefined) throw new Error('File not found'); this.files.delete(this.file(from, user)); this.files.set(this.file(to, user), text); }),
        delete: (path: string, user: string) => this.ask(null, () => { const at = this.file(path, user); for (const key of [...this.files.keys()]) if (key === at || key.startsWith(`${at}/`)) this.files.delete(key); }),
        list: (prefix: string | undefined, user: string) => this.ask(null, () => { const at = prefix ? `${this.file(prefix, user)}/` : `${user}/`; return [...this.files.keys()].filter(key => key.startsWith(at)).map(key => key.slice(at.length)); }),
      },
    };
    return api as unknown as SpindleAPI;
  }
  fullDisk = false;

  // --------------------------------------------------------------- pages --
  /** One loaded page of a user, with as much of the frontend API as the client uses. */
  page(user: string, open: string | null, session = this.id('page')) {
    const events = new Map<string, Set<(payload: any) => void>>(), inbox = new Set<(payload: any) => void>(), seen: any[] = [], said: any[] = [];
    const active = (chatId: string | null, character: string | null) => ({ chatId, characterId: character, avatarImageId: null }), characterOf = (chatId: string | null) => this.chats.get(chatId!)?.character_id ?? null;
    const watching = new Set<(value: any) => void>();
    let shown = active(open, characterOf(open));
    /** state-selectors.ts: told at once, and again whenever one of the three fields changes. */
    const show = (next: typeof shown) => { if (JSON.stringify(next) === JSON.stringify(shown)) return; shown = next; for (const listener of [...watching]) listener({ ...next }); };
    const state = { open, online: true, drop: 0, held: null as ((payload: any) => void) | null };
    const deliver = (payload: any) => { seen.push(payload); for (const listener of [...inbox]) listener(payload); };
    this.pages.set(session, { user, events, receive: payload => { if (!state.online) return; if (state.held) { state.held(payload); return; } if (state.drop > 0) { state.drop--; return; } deliver(payload); } });
    const on = (event: string, listener: (payload: any) => void) => { const list = events.get(event) ?? events.set(event, new Set()).get(event)!; list.add(listener); return () => { list.delete(listener); }; };
    const tell = (event: string, payload: any = {}) => { for (const listener of [...(events.get(event) ?? [])]) listener(payload); };
    const self = this;
    const ctx = {
      // host-actions.ts: a route of Lumiverse's own, opened as its links open it.
      host: { extensionInstallationId: 'x', surfaces: { invoke: (ref: { kind: string; id: string }, params: { chatId: string }) => {
        if (self.noRoute || ref.kind !== 'route' || ref.id !== '/chat/:chatId') throw new Error(`HOST_ACTION_UNMAPPED:${ref.kind}:${ref.id}`);
        if (!self.chats.has(params.chatId)) throw new Error('no such chat');
        opened.open(params.chatId);
      } } },
      getActiveChat: () => ({ ...shown }),
      state: { get: () => ({ ...shown }), subscribe: (id: string, listener: (value: any) => void) => { if (id !== 'chat.active') throw new Error(`no selector ${id}`); watching.add(listener); return () => { watching.delete(listener); }; } },
      sendToBackend: (payload: any) => { const given = copy(payload); said.push(given); if (state.online) this.post('toWorker', () => this.frontend?.(given, user, session)); },
      onBackendMessage: (listener: any) => { inbox.add(listener); return () => { inbox.delete(listener); }; },
      events: { on },
    };
    const opened = {
      ctx: ctx as any, seen, said, session, state, deliver,
      /** What comes for the page goes elsewhere until the returned function is called. */
      hold: (elsewhere: (payload: any) => void) => { state.held = elsewhere; return () => { state.held = null; }; },
      /** The page knows of the chat at once and of its character once the chat is fetched; every page of the user hears of it when it is saved. */
      open: (chatId: string | null) => {
        state.open = chatId;
        show(active(chatId, null));
        setImmediate(() => {
          if (state.open === chatId) show(active(chatId, characterOf(chatId)));
          this.set(user, 'activeChatId', chatId);
          this.emit('CHAT_SWITCHED', { chatId }, user);
        });
      },
      /** The socket is open, and then signed in. */
      reconnect: () => { state.online = true; tell('CONNECTED'); setImmediate(() => tell('CONNECTED', { message: 'Connected to Lumiverse event bus', userId: user, role: 'user' })); },
      lose: () => { state.online = false; this.post('toWorker', () => { for (const handler of this.handlers.get('FRONTEND_SESSION_CLOSED') ?? []) handler({ frontendSessionId: session }, user); }); },
      close: () => { this.pages.delete(session); this.post('toWorker', () => { for (const handler of this.handlers.get('FRONTEND_SESSION_CLOSED') ?? []) handler({ frontendSessionId: session }, user); }); },
    };
    return opened;
  }
}
