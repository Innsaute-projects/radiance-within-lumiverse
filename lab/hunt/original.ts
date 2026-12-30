// The original, whole: its index.js in its authors' small SillyTavern (upstream/dev/host-tests/st-sim.mjs), with what it keeps
// to itself opened for reading. Nothing on disk is changed: two lines are laid over the files while they are loaded.
import { existsSync } from 'node:fs';
import { plugin } from 'bun';

const up = `${import.meta.dir}/../../upstream`.replace(/\/lab\/hunt\/\.\.\/\.\./, '');
// The authors' tests want a copy of the extension beside them (git ignores it).
if (!existsSync(`${up}/dev/extension/index.js`)) await Bun.spawn([process.execPath, 'sync.mjs'], { cwd: `${up}/dev` }).exited;
const LAID: Record<string, [from: string, to: string]> = {
  [`${up}/index.js`]: [`return {dispose, leave:`, `return {inside: () => ({ services: { story, requests, dialogue, notebook, worldState, bonds, abilities, fame, seeds, body, quests, palette, scene, rivals, family, relations, writing, publicContext }, storage: settled, currentScope, didSave, sharing }), dispose, leave:`],
  // SillyTavern's list of the books that are on everywhere.
  [`${up}/native-active-lore.js`]: [`import('/scripts/world-info.js')`, `Promise.resolve(globalThis.radianceGlobalBooks ?? {})`],
};
plugin({ name: 'original', setup(build) {
  build.onLoad({ filter: /\/upstream\/(?:index|native-active-lore)\.js$/ }, async args => {
    const text = await Bun.file(args.path).text(), laid = LAID[args.path];
    if (laid && text.split(laid[0]).length !== 2) throw new Error(`${args.path} is not as this tool knows it`);
    return { contents: laid ? text.replace(laid[0], () => laid[1]) : text, loader: 'js' };
  });
} });

const { makeContext, makeHost, Sim, tick } = await import('../../upstream/dev/host-tests/st-sim.mjs') as any;
const { mountHost } = await import('../../upstream/index.js') as any;
const { createHostVersionStore } = await import('../../upstream/engine-versions.js') as any;
export { tick };

export interface Card { id: string; name: string; book?: string }
export interface Entry { uid: string; key: string[]; comment: string; content: string; constant: boolean }
/** One SillyTavern: who plays, which chats there are, and the browser's storage. */
export class SillyTavern {
  st: any; errors: string[] = []; slots = new Map<string, any>(); asked = ''; sent: any[] = [];
  chats = new Map<string, { messages: string; meta: any; group: string[] | null; character: string }>();
  chatId = ''; persona = { id: '', name: '', text: '' }; cards: Card[] = []; books = new Map<string, Entry[]>(); preset = ''; settings: any = {};
  private clock = Date.parse('2026-03-01T10:00:00Z');
  /** Runs once, when the request is out and nothing of the reply is there yet. */
  meanwhile: (() => Promise<unknown>) | null = null;
  /** strict: as SillyTavern does it. Without it a group's message is there before the reply is announced, as the port took it to be until 0.11.2 (A-H1). */
  constructor(readonly account: string, private strict = true) {}

  get chat(): any[] { return this.st.ctx.chat; }
  get group(): string[] | null { return this.chats.get(this.chatId)?.group ?? null; }
  private store(chat: any[] = this.chat) { const known = this.chats.get(this.chatId); if (known) known.messages = JSON.stringify(chat); }
  /** The page is loaded anew, over the same saves. */
  async load(saves: Map<string, string> = this.st?.store ?? new Map()): Promise<void> {
    if (this.st) { this.store(); this.clock = this.st.clock; this.st.host.dispose(); }
    this.slots.clear();
    const { messages, meta } = this.chats.get(this.chatId)!, ctx: any = makeContext(JSON.parse(messages)), lists = new Map<string, any[]>(), errors = this.errors;
    const list = (type: string) => lists.get(type) ?? lists.set(type, []).get(type)!;
    // SillyTavern's emitter: listeners in turn, each awaited, errors caught.
    ctx.eventSource = { on: (type: string, fn: any) => { list(type).push(fn); }, makeFirst: (type: string, fn: any) => { list(type).unshift(fn); }, removeListener: (type: string, fn: any) => { const at = list(type).indexOf(fn); if (at >= 0) list(type).splice(at, 1); },
      emit: async (type: string, ...args: any[]) => { for (const fn of [...list(type)]) try { await fn(...args); } catch (error: any) { errors.push(`${type}: ${error.name}: ${error.message}`); } } };
    ctx.eventTypes = { ...ctx.eventTypes, WORLDINFO_UPDATED: 'worldinfo_updated' };
    const { hostWindow, document, store } = makeHost(ctx);
    document.body.dataset = {}; hostWindow.document = document;
    Object.assign(document, { querySelector: () => null, querySelectorAll: () => [] });
    for (const [key, value] of saves) hostWindow.localStorage.setItem(key, value);
    Object.assign(ctx, { mainApi: 'openai', extensionSettings: this.settings,
      getPresetManager: () => ({ getSelectedPresetName: () => this.preset, getAllPresets: () => [this.preset] }),
      loadWorldInfo: async (name: string) => this.books.has(name) ? { entries: Object.fromEntries(this.books.get(name)!.map((entry, at) => [at, { ...entry, keysecondary: [], disable: false }])) } : null,
      substituteParams: (text: string) => String(text).replace(/\{\{user\}\}/gi, ctx.name1).replace(/\{\{char\}\}/gi, ctx.name2),
      setExtensionPrompt: (name: string, value: string, _position: number, _depth: number, _scan: boolean, _role: number, filter: any) => { if (value) this.slots.set(name, { value, filter }); else this.slots.delete(name); } });
    const versionStore = createHostVersionStore(() => ctx);
    await versionStore.ensureLoaded();
    const host = mountHost({ hostWindow, document, getContext: () => ctx, identityLoader: async () => () => ({ account: this.account, persona: this.persona.id }), attachRuntime: async () => () => {}, versionStore });
    const st = this.st = Object.assign(new Sim(ctx, hostWindow, document, store, host), {});
    st.clock = this.clock;
    // The hunt sets the clock itself (twin.ts), to what the other side's will be.
    st.now = () => new Date(st.clock);
    this.context(meta);
    await tick(5);
    // st-sim writes its own two names on whatever it adds; a group's replies name their card.
    Object.defineProperty(ctx.chat, 'push', { value: (...all: any[]) => Array.prototype.push.apply(ctx.chat, all.map(message => message.known ? message.known : Object.assign(message, { name: message.is_user ? this.persona.name : ctx.name2 }, message.is_user ? { send_date: new Date(st.clock - 1000).toISOString() } : {}, !message.is_user && this.group ? { original_avatar: ctx.characters[ctx.characterId].avatar } : {}))) });
    // SillyTavern reads the slots when the request is built: after the old reply is gone and the player's message is in.
    const save = st.saveReply.bind(st);
    st.saveReply = async (type: string, ...rest: any[]) => { await this.request(type === 'appendFinal' ? 'continue' : type); return save(type, ...rest); };
  }
  /** Who and what the open page knows. */
  private context(meta: any): void {
    const { ctx } = this.st, { group, character } = this.chats.get(this.chatId)!;
    Object.assign(ctx, { chatId: this.chatId, chatMetadata: meta, name1: this.persona.name, powerUserSettings: { persona_description: this.persona.text }, chatCompletionSettings: { preset_settings_openai: this.preset, prompts: [], prompt_order: [] },
      characters: this.cards.map(card => ({ avatar: card.id, name: card.name, data: { extensions: { world: card.book } } })), groupId: group ? 'group' : null, groups: group ? [{ id: 'group', members: group }] : [] });
    this.speaker(group ? null : character);
  }
  /** Between a group's replies no card is the open one (group-chats.js, generateGroupWrapper). */
  private speaker(id: string | null): void { const at = this.cards.findIndex(card => card.id === id); Object.assign(this.st.ctx, { characterId: at < 0 ? undefined : at, name2: this.cards[at]?.name ?? '' }); }
  emit(name: string, ...args: any[]): Promise<void> { return this.st.emit(name, ...args); }
  private async request(type: string): Promise<void> {
    const out: string[] = [], { ctx } = this.st;
    for (const name of [...this.slots.keys()].sort()) { const slot = this.slots.get(name); if (slot && (!slot.filter || await slot.filter()) && slot.value.trim()) out.push(ctx.substituteParams(slot.value.trim())); }
    const last = this.chat.at(-1), text = out.join('\n'), messages = [...(last?.is_user ? [{ role: 'user', content: last.mes }] : []), ...(text ? [{ role: 'system', content: text }] : [])], before = new Set(messages);
    await this.emit('CHAT_COMPLETION_PROMPT_READY', { chat: messages, dryRun: false });
    await this.emit('CHAT_COMPLETION_SETTINGS_READY', { type, messages });
    this.asked = [text, ...messages.filter(message => !before.has(message)).map(message => message.content)].filter(Boolean).join('\n====\n');
    const { meanwhile } = this; this.meanwhile = null; await meanwhile?.();
  }
  /**
   * One reply. In a group the wrapper announces it once by itself, and then its member does. The player's message is added by the first
   * member's own Generate(), after it has announced itself, as with one character (SillyTavern 1.12 to 1.20, group-chats.js and script.js).
   */
  async generate(type: string, options: { text: string; user?: string; streaming: boolean; stop?: string | false }, speaker?: string): Promise<string> {
    this.asked = '';
    if (type === 'swipe') {
      // swipe() makes room for the new version and says so before anything is generated (st-sim, swipeNew).
      const last = this.chat.at(-1);
      this.st.syncMesToSwipe(last); last.swipe_id = last.swipes.length; delete last.gen_started; delete last.gen_finished;
      await this.emit('MESSAGE_SWIPED', this.chat.length - 1);
    }
    if (!this.group) { await this.st.generate(type, options); return this.asked; }
    await this.emit('GENERATION_STARTED', type, {}, false);
    const { user } = options;
    if (user && !this.strict) { await this.st.userSays(user); options = { ...options, user: undefined }; }
    this.speaker(speaker!);
    await this.st.generate(type, options);
    this.speaker(null);
    return this.asked;
  }
  async open(chatId: string): Promise<void> {
    this.store();
    this.chatId = chatId;
    const { messages, meta } = this.chats.get(chatId)!;
    this.context(meta);
    this.chat.length = 0; this.chat.push(...JSON.parse(messages).map((known: any) => ({ known })));
    await this.emit('CHAT_CHANGED', chatId); await this.emit('CHAT_LOADED', {});
  }
  async choosePersona(persona: { id: string; name: string; text: string }): Promise<void> {
    const other = persona.id !== this.persona.id;
    this.persona = persona;
    Object.assign(this.st.ctx, { name1: persona.name, powerUserSettings: { persona_description: persona.text } });
    if (other) await this.emit('PERSONA_CHANGED', persona.id);
  }
  async choosePreset(name: string): Promise<void> { this.preset = name; this.st.ctx.chatCompletionSettings.preset_settings_openai = name; await this.emit('OAI_PRESET_CHANGED_AFTER', { presetName: name }); }
  async rewriteBook(name: string, entries: Entry[]): Promise<void> { this.books.set(name, entries); await this.emit('WORLDINFO_UPDATED', name, {}); }
  /** The workspace, open: the bridge its page works through, and how to close it. */
  async workspace(): Promise<{ bridge: any; close(): Promise<void> }> {
    const bridge = await this.st.bridge();
    return { bridge, close: async () => { this.st.document.body.children.findLast((node: any) => node.id === 'radiance-within-dialog' && node.isConnected)?.children[0].children[1].listeners.click[0](); } };
  }
  get inside(): { services: any; storage: any; currentScope(): string | null; didSave(): void; sharing(): boolean } { return this.st.host.inside(); }
  get storage(): Map<string, string> { return this.st.store; }
  dispose(): void { this.st?.host?.dispose?.(); }
}
