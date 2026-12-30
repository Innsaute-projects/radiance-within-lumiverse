// The same story through the original and through the port. The original's own index.js runs in its authors' small SillyTavern
// (upstream/dev/host-tests/st-sim.mjs), the port's backend and one page in the make-believe Lumiverse of the tests. Random stories,
// the same on both sides; at every reply the trackers' instructions must be the same text. A difference is cut down to the
// fewest actions that still show it.
//   scripts/bun.sh lab/hunt/twin.ts [--rounds 200] [--seed 1] [--steps 14] [--only 17] [--stream] [--chat export.json] [--verbose]
// --only: one seed, told in full. --chat: an exported chat comes first; then nothing of any text is printed, only the kind of each line.
// What it cannot see: the history, the lorebook scan, the preset and the place of the instruction (a lab does), and faults that
// both make-believe hosts share.
import { makeContext, makeHost, Sim, tick } from '../../upstream/dev/host-tests/st-sim.mjs';
import { mountHost } from '../../upstream/index.js';
import { createHostVersionStore } from '../../upstream/engine-versions.js';
import { normalizeState } from '#up/ui/workspace-state.js';
import { Table, change } from '../../tests/engine/harness';
import { PRESET } from '../../tests/engine/fake-spindle';
import { isoDate } from '../../src/compat/messages';

const flag = (name: string) => { const at = process.argv.indexOf(`--${name}`); return at < 0 ? undefined : process.argv[at + 1] ?? ''; };
const has = (name: string) => process.argv.includes(`--${name}`);
const file = flag('chat'), given: any = file ? await Bun.file(file).json() : null, told = has('verbose') && !given;

// ------------------------------------------------------------------ stories --
type Rng = () => number;
const rng = (seed: number): Rng => () => { seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const pick = <T>(r: Rng, list: readonly T[]): T => list[Math.floor(r() * list.length)]!;
const some = <T>(r: Rng, list: readonly T[], most: number): T[] => Array.from({ length: 1 + Math.floor(r() * most) }, () => pick(r, list));
const num = (r: Rng, from: number, to: number) => from + Math.floor(r() * (to - from + 1));
const NPC = ['Mira', 'Tomas', 'Dorian', 'Old Hale', 'Petra'], PARTS = ['Left forearm', 'Right knee', 'Head', 'Ribs', 'Heart', 'Left hand'], ITEMS = ['iron lantern', 'rope', 'healing salve', 'Healing Salves', 'letter from Hale'];
const QUESTS = ['The missing caravan', 'Hale’s letter', 'Missing caravan'], SPELLS = ['Ember Ward', 'Veil Step', 'ember ward'];
const LINES: Record<string, (r: Rng, you: string) => string> = {
  World_Update: (r, you) => pick(r, [`Clock: ${num(r, 0, 23)}:${String(num(r, 0, 59)).padStart(2, '0')}`, `Date: ${num(r, 1, 28)} October, Year 1204`, 'Season: Winter', `Loc: ${pick(r, ['kitchen', 'river ford', 'upstairs room'])}, Harrow`, 'Wx: Heavy rain', `${pick(r, NPC)}.Mood: ${pick(r, ['Calm', 'Bitter', 'Worried'])}`,
    `${pick(r, NPC)}.Outfit: Black oilskin`, `${you}.Condition: ${pick(r, ['Fine', 'Tired', 'Soaked'])}`, `${you}.Hands: Empty`, `Left: ${pick(r, NPC)}`, `Offscreen: ${pick(r, NPC)} = at the gate, back soon`, `Thread+: Who sold the route ${num(r, 1, 4)}?`, `Thread-: #${num(r, 1, 3)}`, 'Scene phase: Climax', `${pick(r, NPC)}.Opinion: Reckless`]),
  Inventory_Update: r => pick(r, [`Item+: ${pick(r, ITEMS)}${pick(r, ['', ' x2', ' (in the pack)'])}`, `Item-: ${pick(r, ITEMS)}${pick(r, ['', ' x1'])} | Why: used up`, `Wealth: ${num(r, 0, 90)} silver`]),
  Bonds_Update: r => pick(r, [`${pick(r, NPC)}.Start: Affection ${num(r, 0, 60)}, Trust ${num(r, 0, 60)}, Standing ${num(r, -20, 40)} (from before)`, `${pick(r, NPC)}.${pick(r, ['Trust', 'Affection', 'Standing', 'Tension'])}: ${pick(r, ['+', '-'])}${num(r, 1, 6)} (that look)`, `${pick(r, NPC)}.Known: Affection 38, Trust 52 (old friends)`]),
  Quests_Update: (r, you) => pick(r, [`Offered: ${pick(r, QUESTS)} | Type: Quest | From: ${pick(r, NPC)} | Goal: find the tracks 0/2 | Reward: 20 silver`, `Accepted: ${pick(r, QUESTS)} (${you} said yes)`, `Progress: ${pick(r, QUESTS)} | Goal: find the tracks ${num(r, 0, 2)}/2 | Why: at the ford`, `Completed: ${pick(r, QUESTS)} | Reward: received | Why: done`, `Failed: ${pick(r, QUESTS)} (too late)`]),
  Body_Update: r => pick(r, [`${pick(r, PARTS)}: ${pick(r, ['light', 'injured', 'severe', 'critical', 'healthy', 'lost'])} | ${pick(r, ['', 'bleeding', 'bandaged, treated', 'broken', 'poisoned'])} | a cut`, `Blood: ${num(r, 1500, 5000)}/5000 | the wound`, `Stamina: ${num(r, 0, 100)}/100 | running`, `Mana: ${num(r, 0, 80)}/80`]),
  Abilities_Update: r => pick(r, [`Learned: ${pick(r, SPELLS)} | Type: Spell | Level: Novice | Does: a shell of warm air | Drawbacks: thirst | Known to: ${pick(r, NPC)}`, `Used: ${pick(r, SPELLS)} | Seen by: ${pick(r, NPC)} | Why: the rain`, `Changed: ${pick(r, SPELLS)} | Level: Adept | Why: practice`, `Lost: ${pick(r, SPELLS)} | Why: a curse`]),
  Notebook_Update: r => { const id = `T${num(r, 1, 4)}`; return pick(r, [`Truth+: ${id} Somebody sold the route ${num(r, 1, 9)}.\nHidden from: ${pick(r, NPC)}, Ari\nComes out when: they talk`, `Clue ${id}: a torn page`, `Learned ${id}: ${pick(r, NPC)}`, `Truth-: ${id} player (told at the fire)`]); },
  Seeds_Update: r => { const id = `S${num(r, 1, 4)}`; return pick(r, [`Planted: ${id} | ${pick(r, ['threat', 'promise', 'event'])} | an ambush at the ford | When: within ${num(r, 1, 4)} days | Changes it: a warning | Known: no`, `Happened: ${id} | they came`, `Averted: ${id} | they were warned`, `Changed: ${id} | When: tomorrow`]); },
  Fame_Update: r => pick(r, [`Deed: Saved ${pick(r, NPC)} | Among: Harrow | Seen as: admired | Weight: ${pick(r, ['minor', 'notable', 'major'])} | Source: ${pick(r, NPC)} | About: at the river`, `Rumor: a thief | Among: Harrow, The Watch | Seen as: condemned | Source: ${pick(r, NPC)} | About: talk`, `Bounty: Wanted | Among: The Watch | Amount: ${num(r, 1, 9)}00 coins | Issuer: the Watch | Side: lawful | Terms: alive`, 'Known as: courier | Type: occupation | Among: Harrow | Seen as: neutral | About: carries letters']),
  Rivals_Update: r => pick(r, [`${pick(r, NPC)}.New: ${pick(r, ['friendly', 'envious', 'hostile'])} | Cause: declared | Tie: stranger | Said: I will not lose to you twice | Wants: the post`, `${pick(r, NPC)}.Event: Blades at the ford | Kind: conflict | About: ended in a draw`]),
  Family_Update: (r, you) => `Family: ${pick(r, ['Elsa', 'Bram'])} | ${pick(r, ['Mother', 'Brother', 'Sister'])} of ${pick(r, [you, ...NPC])} | Kind: story | Age: ${num(r, 10, 70)}`,
  Relations_Update: r => pick(r, [`New: ${pick(r, NPC)} (smith) & ${pick(r, NPC)} (guard) | Friends, warm | They met at the gate | Ari knows: ${pick(r, ['yes', 'no'])}`, `Person: ${pick(r, NPC)} | Likes: rain | Wants: rest`]),
  NPC_Inner_Chatter: r => `${pick(r, NPC)}: Keep smiling. ${num(r, 1, 99)}`,
  Colors_Update: r => `${pick(r, NPC)} = #${num(r, 100000, 999999)}`,
};
const TAGS = Object.keys(LINES);
/** A reply: story, and mostly blocks. Now and then what a model gets wrong. */
const reply = (r: Rng, you: string): string => raw(r, you).trim(); // both hosts save a reply without blanks around it
function raw(r: Rng, you: string): string {
  const story = `${pick(r, ['She nods.', '*The rain is loud.* "Well?"', 'He says nothing at all.', 'Mira raises an eyebrow.\n\nThe door opens.'])} ${num(r, 1, 999)}`;
  if (r() < .12) return story;
  const blocks = some(r, TAGS, 5).map(tag => `<${tag}>\n${some(r, [0, 1, 2], 3).map(() => LINES[tag]!(r, you)).join('\n')}\n</${tag}>`), odd = r();
  if (odd < .04) return `${story}\n\n<!--\n${blocks.join('\n').replace(/<\/\w+>$/, '')}`;              // never closed
  if (odd < .08) return `${story}\n\n${blocks.join('\n')}`;                                              // no comment around it
  if (odd < .11) return `<!--\n${blocks.join('\n')}\n-->\n\n${story}`;                                   // before the story
  if (odd < .14) return `${story}\n\n<!--\n${blocks.join('\n')}\n-->`.replaceAll('\n', '\r\n');
  if (odd < .18) return `${story}\n\n${blocks.map(block => `<!--\n${block}\n-->`).join('\n')}`;
  return `${story}\n\n<!--\n${blocks.join('\n')}\n-->`;
}
const FLAGS = ['addons.color', 'onomatopoeia.enabled', 'bonds.tracking', 'world.tracking', 'world.clockRuns', 'inventory.tracking', 'notebook.tracking', 'bodyState.enabled', 'bodyState.tracking', 'familyTree.enabled', 'familyTree.tracking', 'reputation.enabled',
  'reputation.tracking', 'questState.tracking', 'rivalState.enabled', 'rivalState.tracking', 'npcRelations.enabled', 'npcRelations.tracking', 'abilities.enabled', 'abilities.tracking', 'seeds.enabled', 'seeds.planting', 'writing.enabled', 'writing.note'];
/** Actions carry all they need, so that any of them can be left out. An action that does not fit the chat is skipped on both sides. */
export interface Act { do: string; n: number; text: string; says: string; key?: string }
const DOES: [string, number][] = [['say', 40], ['swipe', 9], ['regenerate', 6], ['continue', 5], ['swipeTo', 6], ['dropSwipe', 3], ['edit', 6], ['editUser', 2], ['delete', 4], ['deleteMiddle', 2], ['hide', 3], ['stop', 4], ['flag', 7], ['order', 3], ['language', 1], ['block', 2], ['branch', 3], ['restart', 4], ['peek', 4]];
export function story(seed: number, steps: number, you: string): Act[] {
  const r = rng(seed), all = DOES.reduce((sum, [, weight]) => sum + weight, 0);
  return Array.from({ length: steps }, () => {
    let at = r() * all; const what = DOES.find(([, weight]) => (at -= weight) < 0)![0];
    return { do: what, n: num(r, 0, 9999), text: reply(r, you), says: `I wait. ${num(r, 1, 999)}`, ...(what === 'flag' ? { key: pick(r, FLAGS) } : {}) };
  });
}

/** st-sim's boot(), with the original's real store of preset texts: its stand-in has none, and character thoughts take their words from there. */
async function boot(chat: any[], install: (at: any) => void): Promise<any> {
  const ctx: any = makeContext(chat), map = new Map<string, any[]>(), errors: string[] = [], list = (type: string) => map.get(type) ?? map.set(type, []).get(type)!;
  ctx.eventSource = { on: (type: string, fn: any) => { list(type).push(fn); }, makeFirst: (type: string, fn: any) => { list(type).unshift(fn); }, removeListener: (type: string, fn: any) => { const at = list(type).indexOf(fn); if (at >= 0) list(type).splice(at, 1); },
    emit: async (type: string, ...args: any[]) => { for (const fn of [...list(type)]) try { await fn(...args); } catch (error: any) { errors.push(`${type}: ${error.name}: ${error.message}`); } } };
  const { hostWindow, document, store } = makeHost(ctx) as any;
  document.body.dataset = {}; hostWindow.document = document;
  install({ ctx, hostWindow, document });
  const versionStore = createHostVersionStore(() => ctx);
  await versionStore.ensureLoaded();
  const host = mountHost({ hostWindow, document, getContext: () => ctx, identityLoader: async () => () => ({ account: 'acct', persona: 'ari.png' }), attachRuntime: async () => () => {}, versionStore } as any);
  await tick(5);
  return Object.assign(new Sim(ctx, hostWindow, document, store, host), { errors });
}

// ---------------------------------------------------------------- both sides --
const clone = (value: any) => JSON.parse(JSON.stringify(value));
class Twin {
  table = new Table(); view: any; chat = ''; st: any; seen = ''; slots = new Map<string, any>(); you = 'Ari'; they = 'Mira'; chatId = 'chat-1'; meta: any = {};
  constructor(private streaming: boolean) {}
  async open() {
    const { host } = this.table;
    this.you = host.persona('u1').name; this.chat = host.newChat();
    if (given) {
      this.you = given.messages.findLast((row: any) => row.is_user).name; this.they = given.messages.findLast((row: any) => !row.is_user).name;
      host.persona('u1').name = this.you; host.characters.get('mira').name = this.they;
      (host as any).rows = (host as any).rows.filter((row: any) => row.chat_id !== this.chat);
      for (const row of given.messages) (host as any).rows.push({ ...clone(row), id: `real-${row.index_in_chat}`, chat_id: this.chat });
      (host as any).clock = Math.max((host as any).clock, given.messages.at(-1).send_date + 1000);
    } else this.they = host.characters.get('mira').name;
    this.view = await this.table.view(this.chat);
    await this.mount(host.messages(this.chat).map((row: any) => {
      const date = (at: number) => { const text = isoDate(row.swipe_dates?.[at] ?? row.send_date); return { send_date: text, ...(row.is_user ? {} : { gen_started: text, gen_finished: text }) }; };
      return { name: row.name, is_user: row.is_user, is_system: false, mes: row.content, extra: {}, ...date(row.swipe_id), ...(row.is_user ? {} : { swipe_id: row.swipe_id, swipes: [...row.swipes], swipe_info: row.swipes.map((_: any, at: number) => ({ ...date(at), extra: {} })) }) };
    }), new Map());
  }
  /** SillyTavern's page loaded anew over the same saves. */
  private async mount(chat: any[], saves: Map<string, string>) {
    const clock = this.st?.clock ?? Math.max(Date.parse('2026-03-01T10:00:00Z'), given ? given.messages.at(-1).send_date * 1000 + 1e6 : 0);
    this.slots.clear();
    const install = ({ ctx, hostWindow, document }: any) => {
      Object.assign(document, { querySelector: () => null, querySelectorAll: () => [] });
      for (const [key, value] of saves) hostWindow.localStorage.setItem(key, value);
      Object.assign(ctx, { chatId: this.chatId, chatMetadata: this.meta, name1: this.you, name2: this.they, characters: [{ avatar: 'mira.png', name: this.they }], mainApi: 'openai', chatCompletionSettings: { preset_settings_openai: PRESET, prompts: [], prompt_order: [] },
        getPresetManager: () => ({ getSelectedPresetName: () => PRESET, getAllPresets: () => [PRESET] }),
        substituteParams: (text: string) => String(text).replace(/\{\{user\}\}/gi, this.you).replace(/\{\{char\}\}/gi, this.they),
        setExtensionPrompt: (name: string, value: string, _position: number, _depth: number, _scan: boolean, _role: number, filter: any) => { if (value) this.slots.set(name, { value, filter }); else this.slots.delete(name); } });
    };
    this.st = await boot(chat, install); this.st.clock = clock;
    // st-sim writes its own two names on whatever it adds.
    Object.defineProperty(this.st.chat, 'push', { value: (...all: any[]) => Array.prototype.push.apply(this.st.chat, all.map(message => Object.assign(message, { name: message.is_user ? this.you : this.they }))) });
    // SillyTavern reads the slots when the request is built: after the old reply is gone and the player's message is in.
    const save = this.st.saveReply.bind(this.st);
    this.st.saveReply = async (type: string, ...rest: any[]) => { await this.request(type); return save(type, ...rest); };
  }
  private async request(type: string) {
    const out: string[] = [];
    for (const name of [...this.slots.keys()].sort()) { const slot = this.slots.get(name); if (slot && (!slot.filter || await slot.filter()) && slot.value.trim()) out.push(this.st.ctx.substituteParams(slot.value.trim())); }
    this.seen = out.join('\n');
    await this.st.emit('CHAT_COMPLETION_SETTINGS_READY', { type: type === 'appendFinal' ? 'continue' : type, messages: [] });
  }
  /** The workspace opened, changed and closed, on both sides. */
  private async set(edit: (values: any) => void) {
    const bridge = await this.st.bridge(), state = normalizeState(clone(bridge.load() ?? bridge.fresh()), { strict: true, nativeMode: true });
    edit(state.values); bridge.save(state);
    this.st.document.body.children.findLast((node: any) => node.id === 'radiance-within-dialog').children[0].children[1].listeners.click[0]();
    await change(this.view.client, this.table.host, edit);
  }
  /** What differs between the two chats themselves: then the tool is wrong, not the port. */
  apart(): string | null {
    const theirs = this.st.chat, ours = this.table.host.messages(this.chat);
    if (theirs.length !== ours.length) return `the chats have ${theirs.length} and ${ours.length} messages`;
    const at = theirs.findIndex((message: any, n: number) => message.mes !== ours[n]!.content || !!message.is_system !== (ours[n]!.extra.hidden === true));
    return at < 0 ? null : `message ${at} differs`;
  }
  /** null: nothing was asked for. Otherwise what each side told the model. */
  async act({ do: what, n, text, says, key }: Act): Promise<{ theirs: string; ours: string } | null | 'skip'> {
    const { st, table } = this, { host } = table, chat = st.chat, last = chat.at(-1), row = host.last(this.chat), streaming = this.streaming;
    const written = (result: any) => ({ theirs: this.seen, ours: result.told });
    const onReply = last && !last.is_user && !last.is_system && chat.length > 1, sameSwipes = onReply && last.swipes?.length === row.swipes.length;
    const settle = async () => { await tick(); await host.settle(); };
    this.seen = '(nothing asked)';
    if (what === 'say') { const [, result] = [await st.generate('normal', { streaming, user: says, text }), await table.play(this.chat, says, text)]; return written(result); }
    if (what === 'stop') {
      await st.generate('normal', { streaming: true, user: says, text, stop: 'mid' }); host.say(this.chat, says);
      const result = await host.generate(this.chat, 'normal', { text, stopAfter: Math.ceil(text.length / 2) }); await host.settle(); return { theirs: this.seen, ours: Table.told(result.prompt) };
    }
    if (what === 'peek') { await table.peek(this.chat); return null; }
    if (what === 'swipe') { if (!onReply) return 'skip'; await st.swipeNew({ streaming, text }); return written(await table.redo(this.chat, 'swipe', text)); }
    if (what === 'regenerate') { if (!onReply) return 'skip'; await st.generate('regenerate', { streaming, text }); return written(await table.redo(this.chat, 'regenerate', text)); }
    if (what === 'continue') { if (!onReply) return 'skip'; await st.generate('continue', { streaming, text: ` ${text}` }); return written(await table.redo(this.chat, 'continue', ` ${text}`)); }
    if (what === 'swipeTo') { if (!sameSwipes || last.swipes.length < 2) return 'skip'; const to = n % last.swipes.length; if (to === last.swipe_id) return 'skip'; await st.swipeTo(to); host.swipeTo(row.id, to); await settle(); return null; }
    if (what === 'dropSwipe') {
      if (!sameSwipes || last.swipes.length < 2) return 'skip';
      const at = last.swipe_id; st.syncMesToSwipe(last); last.swipes.splice(at, 1); last.swipe_info.splice(at, 1);
      const to = Math.min(at, last.swipes.length - 1), info = last.swipe_info[to]; last.swipe_id = to;
      Object.assign(last, { mes: last.swipes[to], send_date: info.send_date, gen_started: info.gen_started, gen_finished: info.gen_finished, extra: clone(info.extra ?? {}) });
      await st.emit('MESSAGE_SWIPE_DELETED', { messageId: chat.length - 1, swipeId: at, newSwipeId: to }); host.deleteSwipe(row.id, at); await settle(); return null;
    }
    const pickFrom = (fits: (message: any) => boolean) => { const all = chat.flatMap((message: any, at: number) => fits(message) ? [at] : []); return all.length ? all[n % all.length] : -1; };
    if (what === 'edit' || what === 'editUser') {
      const at = pickFrom(message => !message.is_user === (what === 'edit') && !message.is_system); if (at < 0) return 'skip';
      const message = chat[at], mes = what === 'edit' ? text : says; message.mes = mes; if (message.swipe_id !== undefined) message.swipes[message.swipe_id] = mes;
      await st.emit('MESSAGE_EDITED', at); await st.emit('MESSAGE_UPDATED', at); host.edit(host.messages(this.chat)[at]!.id, mes); await settle(); return null;
    }
    if (what === 'delete' || what === 'deleteMiddle') {
      if (chat.length < 3) return 'skip';
      const at = what === 'delete' ? chat.length - 1 : 1 + n % (chat.length - 2);
      chat.splice(at, 1); await st.emit('MESSAGE_DELETED', chat.length); host.remove(host.messages(this.chat)[at]!.id); await settle(); return null;
    }
    if (what === 'hide') { if (chat.length < 2) return 'skip'; const at = n % chat.length, on = !chat[at].is_system; chat[at].is_system = on; host.hide(host.messages(this.chat)[at]!.id, on); await settle(); return null; }
    if (what === 'flag') { await this.set(values => { values[key!] = !values[key!]; }); return null; }
    if (what === 'language') { await this.set(values => { values['story.language'] = n % 2 ? 'German' : 'English'; }); return null; }
    if (what === 'order') { const block = ['world', 'inventory', 'quests', 'body', 'bonds', 'chatter'][n % 6]!; await this.set(values => { const all: string[] = values['blockStack.order']; values['blockStack.order'] = all.includes(block) ? all.filter(id => id !== block) : [...all, block]; }); return null; }
    if (what === 'block') {
      await this.set(values => { const own = values['blockStack.custom'].length;
        if (own) { values['blockStack.custom'] = []; values['blockStack.order'] = values['blockStack.order'].filter((id: string) => id !== 'custom_mood'); values['blockStack.oldTags'] = [...new Set([...values['blockStack.oldTags'], 'MoodRing'])]; }
        else { values['blockStack.custom'] = [{ id: 'custom_mood', label: 'Mood', tag: 'MoodRing', instructions: 'Say the mood of {{char}} for {{user}}.', visibility: 'open' }]; values['blockStack.order'] = [...values['blockStack.order'], 'custom_mood']; } });
      return null;
    }
    if (what === 'restart') { const saved = clone(chat), { store } = st; await this.mount(saved, store); await table.restart(); this.view.dispose(); this.view = await table.view(this.chat); return null; }
    if (what === 'branch') {
      if (chat.length < 2) return 'skip';
      const at = n % chat.length, kept = clone(chat.slice(0, at + 1)), from = this.chatId;
      this.chatId = `${from}-b`; this.meta = { main_chat: from }; Object.assign(st.ctx, { chatId: this.chatId, chatMetadata: this.meta });
      chat.length = 0; chat.push(...kept); await st.emit('CHAT_CHANGED', this.chatId); await st.emit('CHAT_LOADED', {});
      this.chat = host.branch(this.chat, host.messages(this.chat)[at]!.id); this.view.dispose(); this.view = await table.view(this.chat); await settle(); return null;
    }
    throw new Error(`no action ${what}`);
  }
  close() { this.view?.dispose(); this.table.backend.dispose(); this.st?.host?.dispose?.(); }
}

export { Twin };

// ----------------------------------------------------------------- comparing --
/** Of a private chat only what kind of line it is. */
const code = given ? new Set((await Promise.all([...new Bun.Glob('{*.js,ui/*.js}').scanSync(`${import.meta.dir}/../../upstream`)].map(name => Bun.file(`${import.meta.dir}/../../upstream/${name}`).text()))).join(' ').match(/[A-Za-z]{2,}/g)) : null;
const names = new Set(given ? given.messages.flatMap((row: any) => String(row.name).split(/\W+/)) : []);
/** Of a private chat only the words that the extension itself writes, and no name. Not for anybody else's eyes all the same. */
const shown = (line: string) => (given ? line.replace(/[^\W\d_]+/g, word => code!.has(word) && !names.has(word) ? word : '·') : line).slice(0, 220);
export function difference(theirs: string, ours: string): string[] {
  if (theirs === ours) return [];
  const a = theirs.split('\n'), b = ours.split('\n'), only = (x: string[], y: string[]) => { const left = new Map<string, number>(); for (const line of y) left.set(line, (left.get(line) ?? 0) + 1); return x.filter(line => { const n = left.get(line) ?? 0; if (n) left.set(line, n - 1); return !n; }); };
  const section = (all: string[], line: string) => all.slice(0, all.indexOf(line) + 1).findLast(item => /^<[A-Z]\w+>/.test(item))?.slice(0, 40) ?? '';
  const out = [...only(a, b).map(line => `- original ${section(a, line)} ${shown(line)}`), ...only(b, a).map(line => `+ port     ${section(b, line)} ${shown(line)}`)];
  return out.length ? out : ['the same lines in another order'];
}
interface Result { at: number; lines: string[]; kind: 'prompt' | 'tool' | 'error' }
async function play(acts: Act[], streaming: boolean, count?: { asked: number; skipped: number }): Promise<Result | null> {
  const twin = new Twin(streaming);
  try {
    await twin.open();
    for (const [at, act] of acts.entries()) {
      const got = await twin.act(act);
      if (got === 'skip') { if (count) count.skipped++; continue; }
      if (told) console.log(`${at} ${act.do} ${act.key ?? ''}${got ? ` ${got.theirs.length}/${got.ours.length}` : ''}`);
      if (got) { if (count) count.asked++; const lines = difference(got.theirs, got.ours); if (lines.length) return { at, lines, kind: 'prompt' }; }
      const apart = twin.apart(); if (apart) return { at, lines: [apart], kind: 'tool' };
      const errors = [...twin.table.errors(), ...twin.st.errors.filter((line: string) => !/radiance-before-close/.test(line))]; if (errors.length) return { at, lines: given ? [`${errors.length} errors in the log`] : errors.slice(0, 5), kind: 'error' };
    }
    return null;
  } catch (error) { return { at: -1, lines: [given ? 'threw' : String((error as Error).stack).slice(0, 900)], kind: 'error' }; } finally { twin.close(); }
}
/** Leaves out actions, larger pieces first, for as long as something of the same kind still goes wrong. */
async function shrink(acts: Act[], kind: string, streaming: boolean): Promise<Act[]> {
  for (let size = Math.ceil(acts.length / 2); size >= 1; size = size === 1 ? 0 : Math.ceil(size / 2)) for (let at = 0; at < acts.length;) {
    const fewer = [...acts.slice(0, at), ...acts.slice(at + size)];
    if (fewer.length && (await play(fewer, streaming))?.kind === kind) acts = fewer; else at += size;
  }
  return acts;
}

if (import.meta.main) {
  const only = flag('only'), first = Number(only ?? flag('seed') ?? 1), rounds = only ? 1 : Number(flag('rounds') ?? 200), steps = Number(flag('steps') ?? 14), streaming = has('stream');
  const you = given ? given.messages.findLast((row: any) => row.is_user).name : 'Ari', count = { asked: 0, skipped: 0 }, seenAt = new Map<string, number[]>(); let bad = 0; const began = Date.now();
  for (let seed = first; seed < first + rounds; seed++) {
    const acts = story(seed, steps, you), found = await play(acts, streaming, count);
    if (!found) continue;
    bad++;
    // One report for each kind of difference: the numbers in a line do not make it another one.
    const small = await shrink(acts.slice(0, found.at < 0 ? undefined : found.at + 1), found.kind, streaming), end = (await play(small, streaming)) ?? found;
    const sign = `${end.kind} ${end.lines[0]!.replace(/\d+/g, '#').slice(0, 110)}`, before = seenAt.get(sign);
    if (before) { before.push(seed); continue; }
    seenAt.set(sign, [seed]);
    console.log(`\n== seed ${seed}: ${end.kind}, in ${small.length} actions: ${small.map(act => `${act.do}${act.key ? ` ${act.key}` : ''}`).join(', ')}`);
    for (const line of end.lines.slice(0, 8)) console.log(`   ${line}`);
    if (!given) for (const [at, act] of small.entries()) if (/^(?:say|swipe|regenerate|continue|edit|stop)$/.test(act.do)) console.log(`   ${at} ${act.do}: ${JSON.stringify(act.text).slice(0, only ? 3000 : 420)}`);
  }
  console.log(`\n${rounds} stories, ${count.asked} requests compared, ${count.skipped} actions skipped, ${bad} stories differ, ${seenAt.size} kinds, ${((Date.now() - began) / 1000).toFixed(0)} s`);
  for (const [sign, seeds] of seenAt) if (seeds.length > 1) console.log(`   also seeds ${seeds.slice(1, 12).join(' ')}: ${given ? sign.slice(0, 60) : sign.slice(0, 110)}`);
  process.exit(bad ? 1 : 0);
}
