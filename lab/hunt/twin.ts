// The same story through the original and through the port. The original runs whole in its authors' small SillyTavern
// (original.ts), the port's backend, one page and its workspace in the make-believe Lumiverse of the tests. Random stories, the
// same on both sides. Compared after each action: the trackers' instruction of a request, every saved text, the settings a chat
// runs on, and what each tracker reads out of the chat (the backend's and the page's). Differences are cut down to the fewest
// actions that still show them.
//   scripts/bun.sh lab/hunt/twin.ts [--rounds 200] [--seed 1] [--steps 14] [--only 17] [--stream] [--chat export.json]
//                                   [--do say,edit,...] [--strict] [--verbose] [--quick] [--prompts] [--keep]
// --strict: also what is known already (A-H1 to A-H3 in tasks/hunt/A-state.md). --only: one seed, told in full. --do: only these actions. --chat: an exported chat comes first; then nothing of any text is
// printed, only the kind of each line. --quick: stop at the first difference, uncut. --prompts: compare instructions only.
// --keep: do not cut down. What it can see is proven by faults.ts.
// What it cannot see: the history, the lorebook scan, the preset and the place of the instruction (a lab does), and faults that
// both make-believe hosts share. The clocks of the two hosts are the same.
import { SillyTavern, type Card, type Entry } from './original';
import { EDITS, page } from './edits';
import { Table } from '../../tests/engine/harness';
import { PRESET } from '../../tests/engine/fake-spindle';
import { isoDate } from '../../src/compat/messages';
import { createViewCore } from '../../src/core/view-core';
import { createBridge } from '../../src/workspace/bridge';
import { pathOf } from '../../src/backend/files';

const flag = (name: string) => { const at = process.argv.indexOf(`--${name}`); return at < 0 ? undefined : process.argv[at + 1] ?? ''; };
const has = (name: string) => process.argv.includes(`--${name}`);
/** Without --strict the tool goes along where the port is known to differ (tasks/hunt/A-state.md, A-H1 to A-H3), so that it finds what is new. */
const strict = has('strict');
const file = flag('chat'), given: any = file ? await Bun.file(file).json() : null, told = has('verbose') && !given;

// Short waits of the code under test pass faster, in the same order.
const wait = globalThis.setTimeout;
(globalThis as any).setTimeout = (fn: any, ms = 0, ...rest: any[]) => wait(fn, ms > 0 && ms <= 1000 ? Math.ceil(ms / 40) : ms, ...rest);

// ------------------------------------------------------------------ stories --
type Rng = () => number;
const rng = (seed: number): Rng => () => { seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const pick = <T>(r: Rng, list: readonly T[]): T => list[Math.floor(r() * list.length)]!;
const some = <T>(r: Rng, list: readonly T[], most: number): T[] => Array.from({ length: 1 + Math.floor(r() * most) }, () => pick(r, list));
const num = (r: Rng, from: number, to: number) => from + Math.floor(r() * (to - from + 1));
/** Stands in a text for the name the player has when it is said, and for the id of a requested update. */
const YOU = '@@YOU@@', ID = '@@ID@@';
const NPC = ['Mira', 'Tomas', 'Dorian', 'Old Hale', 'Petra'], PARTS = ['Left forearm', 'Right knee', 'Head', 'Ribs', 'Heart', 'Left hand'], ITEMS = ['iron lantern', 'rope', 'healing salve', 'Healing Salves', 'letter from Hale'];
const QUESTS = ['The missing caravan', 'Hale’s letter', 'Missing caravan'], SPELLS = ['Ember Ward', 'Veil Step', 'ember ward'];
const LINES: Record<string, (r: Rng, you: string) => string> = {
  World_Update: (r, you) => pick(r, [`Clock: ${num(r, 0, 23)}:${String(num(r, 0, 59)).padStart(2, '0')}`, `Date: ${num(r, 1, 28)} October, Year 1204`, `Date: Day ${num(r, 1, 9)}`, 'Season: Winter', `Loc: ${pick(r, ['kitchen', 'river ford', 'upstairs room'])}, Harrow`, 'Wx: Heavy rain', `${pick(r, NPC)}.Mood: ${pick(r, ['Calm', 'Bitter', 'Worried'])}`,
    `${pick(r, NPC)}.Outfit: Black oilskin`, `${you}.Condition: ${pick(r, ['Fine', 'Tired', 'Soaked'])}`, `${you}.Hands: Empty`, `Left: ${pick(r, NPC)}`, `Offscreen: ${pick(r, NPC)} = at the gate, back soon`, `Thread+: Who sold the route ${num(r, 1, 4)}?`, `Thread-: #${num(r, 1, 3)}`, 'Scene phase: Climax', `${pick(r, NPC)}.Opinion: Reckless`]),
  Inventory_Update: r => pick(r, [`Item+: ${pick(r, ITEMS)}${pick(r, ['', ' x2', ' (in the pack)'])}`, `Item-: ${pick(r, ITEMS)}${pick(r, ['', ' x1'])} | Why: used up`, `Wealth: ${num(r, 0, 90)} silver`]),
  Bonds_Update: r => pick(r, [`${pick(r, NPC)}.Start: Affection ${num(r, 0, 60)}, Trust ${num(r, 0, 60)}, Standing ${num(r, -20, 40)} (from before)`, `${pick(r, NPC)}.${pick(r, ['Trust', 'Affection', 'Standing', 'Tension'])}: ${pick(r, ['+', '-'])}${num(r, 1, 6)} (that look)`, `${pick(r, NPC)}.Known: Affection 38, Trust 52 (old friends)`]),
  Quests_Update: (r, you) => pick(r, [`Offered: ${pick(r, QUESTS)} | Type: Quest | From: ${pick(r, NPC)} | Goal: find the tracks 0/2 | Reward: 20 silver`, `Accepted: ${pick(r, QUESTS)} (${you} said yes)`, `Progress: ${pick(r, QUESTS)} | Goal: find the tracks ${num(r, 0, 2)}/2 | Why: at the ford`, `Completed: ${pick(r, QUESTS)} | Reward: received | Why: done`, `Failed: ${pick(r, QUESTS)} (too late)`]),
  Body_Update: r => pick(r, [`${pick(r, PARTS)}: ${pick(r, ['light', 'injured', 'severe', 'critical', 'healthy', 'lost'])} | ${pick(r, ['', 'bleeding', 'bandaged, treated', 'broken', 'poisoned'])} | a cut`, `Blood: ${num(r, 1500, 5000)}/5000 | the wound`, `Stamina: ${num(r, 0, 100)}/100 | running`, `Mana: ${num(r, 0, 80)}/80`]),
  Abilities_Update: r => pick(r, [`Learned: ${pick(r, SPELLS)} | Type: Spell | Level: Novice | Does: a shell of warm air | Drawbacks: thirst | Known to: ${pick(r, NPC)}`, `Used: ${pick(r, SPELLS)} | Seen by: ${pick(r, NPC)} | Why: the rain`, `Changed: ${pick(r, SPELLS)} | Level: Adept | Why: practice`, `Lost: ${pick(r, SPELLS)} | Why: a curse`]),
  Notebook_Update: (r, you) => { const id = `T${num(r, 1, 4)}`; return pick(r, [`Truth+: ${id} Somebody sold the route ${num(r, 1, 9)}.\nHidden from: ${pick(r, NPC)}, ${you}\nComes out when: they talk`, `Clue ${id}: a torn page`, `Learned ${id}: ${pick(r, NPC)}`, `Truth-: ${id} player (told at the fire)`]); },
  Seeds_Update: r => { const id = `S${num(r, 1, 4)}`; return pick(r, [`Planted: ${id} | ${pick(r, ['threat', 'promise', 'event', 'canon'])} | ${pick(r, ['an ambush at the ford', 'The Night Watch: the ford is empty'])} | When: ${pick(r, [`within ${num(r, 1, 4)} days`, 'Day 6, 22:00', 'tomorrow'])} | Changes it: a warning | Known: no`, `Happened: ${id} | they came`, `Averted: ${id} | they were warned`, `Changed: ${id} | When: tomorrow`]); },
  Fame_Update: r => pick(r, [`Deed: Saved ${pick(r, NPC)} | Among: Harrow | Seen as: admired | Weight: ${pick(r, ['minor', 'notable', 'major'])} | Source: ${pick(r, NPC)} | About: at the river`, `Rumor: a thief | Among: Harrow, The Watch | Seen as: condemned | Source: ${pick(r, NPC)} | About: talk`, `Bounty: Wanted | Among: The Watch | Amount: ${num(r, 1, 9)}00 coins | Issuer: the Watch | Side: lawful | Terms: alive`, 'Known as: courier | Type: occupation | Among: Harrow | Seen as: neutral | About: carries letters']),
  Rivals_Update: r => pick(r, [`${pick(r, NPC)}.New: ${pick(r, ['friendly', 'envious', 'hostile'])} | Cause: declared | Tie: stranger | Said: I will not lose to you twice | Wants: the post`, `${pick(r, NPC)}.Event: Blades at the ford | Kind: conflict | About: ended in a draw`]),
  Family_Update: (r, you) => `Family: ${pick(r, ['Elsa', 'Bram'])} | ${pick(r, ['Mother', 'Brother', 'Sister'])} of ${pick(r, [you, ...NPC])} | Kind: story | Age: ${num(r, 10, 70)}`,
  Relations_Update: (r, you) => pick(r, [`New: ${pick(r, NPC)} (smith) & ${pick(r, NPC)} (guard) | Friends, warm | They met at the gate | ${you} knows: ${pick(r, ['yes', 'no'])}`, `Person: ${pick(r, NPC)} | Likes: rain | Wants: rest`]),
  NPC_Inner_Chatter: r => `${pick(r, NPC)}: Keep smiling. ${num(r, 1, 99)}`,
  Colors_Update: r => `${pick(r, NPC)} = #${num(r, 100000, 999999)}`,
};
const TAGS = Object.keys(LINES);
/** A reply: story, and mostly blocks. Now and then what a model gets wrong. */
const reply = (r: Rng, you: string, tags = TAGS): string => raw(r, you, tags).trim(); // both hosts save a reply without blanks around it
function raw(r: Rng, you: string, tags: string[]): string {
  const story = `${pick(r, ['She nods.', '<font color="#C8B5F1">"Go on."</font> Tomas waits.', 'WORLD STATE\nTime: 14:20\nPlace: Old mill\nPresent: Mira, Petra\n\nShe waits.', 'The Long Winter arc goes on. Day 4.', '*The rain is loud.* "Well?"', 'He says nothing at all.', 'Mira raises an eyebrow.\n\nThe door opens.'])} ${num(r, 1, 999)}`;
  if (r() < .12) return story;
  const blocks = some(r, tags, 5).map(tag => `<${tag}>\n${some(r, [0, 1, 2], 3).map(() => LINES[tag]!(r, you)).join('\n')}\n</${tag}>`), odd = r();
  if (odd < .04) return `${story}\n\n<!--\n${blocks.join('\n').replace(/<\/\w+>$/, '')}`;              // never closed
  if (odd < .08) return `${story}\n\n${blocks.join('\n')}`;                                              // no comment around it
  if (odd < .11) return `<!--\n${blocks.join('\n')}\n-->\n\n${story}`;                                   // before the story
  if (odd < .14) return `${story}\n\n<!--\n${blocks.join('\n')}\n-->`.replaceAll('\n', '\r\n');
  if (odd < .18) return `${story}\n\n${blocks.map(block => `<!--\n${block}\n-->`).join('\n')}`;
  return `${story}\n\n<!--\n${blocks.join('\n')}\n-->`;
}

const TRACKER = ['world', 'inventory', 'quests', 'body', 'bonds', 'chatter'];
/** Actions carry all they need, so that any of them can be left out. An action that does not fit the chat is skipped on both sides. */
export interface Act { do: string; n: number; text: string; says: string; key: string; /** Compare what is saved and read after it, not only the instruction. */ look: boolean }
const chosen = flag('do')?.split(',');
const DOES: [string, number][] = [['say', 40], ['swipe', 9], ['regenerate', 5], ['continue', 5], ['swipeTo', 7], ['dropSwipe', 3], ['edit', 5], ['editUser', 2], ['delete', 4], ['deleteMiddle', 2], ['hide', 3], ['stop', 4], ['page', 22], ['branch', 5],
  ['restart', 3], ['peek', 3], ['open', 6], ['newChat', 2], ['persona', 3], ['rename', 2], ['preset', 3], ['lore', 2], ['sharing', 3], ['report', 5], ['request', 3], ['fact', 3], ['again', 4], ['stopEarly', 3], ['rival', 3], ['pause', 2], ['look', 3], ['damage', 1], ['long', 1], ['burst', 1], ['during', 5],
  // Known (A-H3), so only with --strict or --do: messages without a reply, which Lumiverse calls queued.
  ...(strict || chosen?.includes('queue') ? [['queue', 5] as [string, number]] : [])];
const PAGES = Object.keys(EDITS);
const PEOPLE = ['Ari', 'Ari', 'Ari', "D'Arcy O'Neil", 'Äri-Lou', 'Kai (the Grey)', '王小明', 'Mr. X.', 'Ann: B', 'A|B $& Vale', 'you', 'Mira Vale'];
export function story(seed: number, steps: number): Act[] {
  const r = rng(seed), weight = ([name, much]: [string, number]): [string, number] => [name, name === 'say' ? much : Math.sqrt(much) * 6];
  // Most stories use only a few kinds of actions and pages, over and over: so what belongs together meets more often.
  const few = !chosen && r() < .75, kept = new Set(['say', ...some(r, DOES.map(([name]) => name), 9), ...some(r, ['swipe', 'swipeTo', 'page', 'branch', 'open', 'restart'], 3)]);
  const does = chosen ? DOES.filter(([name]) => chosen.includes(name)) : few ? DOES.filter(([name]) => kept.has(name)).map(weight) : DOES, all = does.reduce((sum, [, much]) => sum + much, 0), pages = few ? some(r, PAGES, 5) : PAGES, blocks = few && r() < .6 ? some(r, TAGS, 4) : TAGS;
  const setup: Act = { do: 'setup', n: num(r, 0, 9999), text: '', says: pick(r, PEOPLE), key: r() < .2 ? 'group' : '', look: true };
  let before = reply(r, YOU, blocks);
  return [setup, ...Array.from({ length: steps }, () => {
    let at = r() * all; const what = does.find(([, much]) => (at -= much) < 0)![0];
    // Now and then the very same words again.
    const text = r() < .1 ? before : before = reply(r, YOU, blocks);
    return { do: what, n: num(r, 0, 9999), text, says: what === 'rename' ? pick(r, PEOPLE) : pick(r, [`I wait. ${num(r, 1, 999)}`, `I look at the door. ${num(r, 1, 999)}`, '(OOC: how long is this?)', `*I walk to Petra.* "Well?" ${num(r, 1, 99)}`]), key: pick(r, pages), look: r() < .7 };
  })];
}

// ---------------------------------------------------------------- both sides --
const clone = <T>(value: T): T => JSON.parse(JSON.stringify(value));
const ARC: Entry = { uid: '1', key: ['Long Winter', 'winter arc'], comment: 'Arc 4: The Long Winter', constant: false, content: '## ARC 4: The Long Winter\n1. **The Village Errand (Day 5, ~10:00, Harrow):** Mira goes to the mill.\n2. **The Night Watch (Day 6, 22:00, Harrow):** The watch finds the ford empty.\n3. **The Summons (Day 9, 09:30, Harrow):** A carriage pulls up.' };
const REPORT = `I look about.\n\nThe left arm is bleeding slowly.\n<Blocks>\n<Body_State>\n["${ID}",[["left arm","bleeding slowly","The left arm is bleeding slowly."]]]\n</Body_State>\n</Blocks>`;
const PRESETS = { 'p-ours': PRESET, 'p-rays': 'Radiant Rays V3.4', 'p-short': 'Radiance Within Holo Alpha 1 Experimental', 'p-older': 'Radiance Within v3.2.1', 'p-other': 'Something else' };
const idBytes = (n: number) => new Uint8Array(16).fill(n % 251 + 1, 0, 8).fill(Math.floor(n / 251) + 1, 8);
/** The same "random" ids and the same time on both sides, while one of them works something out. */
async function same<T>(n: number, now: number, task: () => T | Promise<T>): Promise<T> {
  const { random } = Math, { now: clock } = Date, bytes = crypto.getRandomValues, r = rng(n);
  Math.random = r; Date.now = () => now; crypto.getRandomValues = ((list: Uint8Array) => { if (list.length !== 16) return bytes.call(crypto, list); list.set(idBytes(n)); return list; }) as any;
  try { return await task(); } finally { Math.random = random; Date.now = clock; crypto.getRandomValues = bytes; }
}
const idOf = (n: number) => [...idBytes(n)].map(byte => byte.toString(16).padStart(2, '0')).join('');

class Twin {
  table = new Table(); host = this.table.host; view: any; chat = ''; st = new SillyTavern('u1', strict); personas: { id: string; name: string; text: string }[] = []; persona = 0; asked = 0; chats: string[] = []; loose = new Set<string>();
  private windows = 0; private began = 0; waiting: 'request' | 'fact' | false = false;
  constructor(private streaming: boolean) {}
  get core(): any { return this.table.backend.users.get('u1')?.loadedChat(this.chat)?.core; }
  async open({ n, says, key }: Act): Promise<void> {
    const { host, st } = this, you = given ? given.messages.findLast((row: any) => row.is_user).name : says, they = given ? given.messages.findLast((row: any) => !row.is_user).name : 'Mira';
    this.personas = [{ id: 'persona-u1', name: you, text: n % 2 ? 'A tall woman with grey eyes. She/her.' : '' }, { id: 'persona-2', name: 'Bram', text: 'He carries letters.' }];
    Object.assign(host.personas.get('persona-u1'), { name: you, description: this.personas[0]!.text });
    host.personas.set('persona-2', { id: 'persona-2', user: 'u1', name: 'Bram', description: this.personas[1]!.text, is_default: false, attached_world_book_id: null });
    host.characters.get('mira').name = they;
    for (const [id, name] of Object.entries(PRESETS)) host.presets.set(id, { id, name, metadata: {}, prompt_order: [], cache_revision: 1 });
    st.preset = PRESET;
    st.cards = [...host.characters.values()].map(({ id, name }) => ({ id, name }) as Card);
    if (!given && n % 3 === 0) { st.cards[0]!.book = 'b'; host.characters.get('mira').world_book_ids = ['b']; this.write([ARC]); st.books.set('b', [ARC]); }
    st.persona = this.personas[0]!;
    this.chat = host.newChat('u1', key === 'group' && !given ? { metadata: { group: true, character_ids: ['mira', 'tomas'] } } : {});
    if (key === 'group') for (const row of host.messages(this.chat)) row.extra.greeting_character_id = 'mira';
    if (given) {
      (host as any).rows = host.rows.filter(row => row.chat_id !== this.chat);
      for (const row of given.messages) host.rows.push({ ...clone(row), id: `real-${row.index_in_chat}`, chat_id: this.chat });
      host.clock = Math.max(host.clock, given.messages.at(-1).send_date + 1000);
    }
    this.view = await this.table.view(this.chat);
    this.learn(this.chat); st.chatId = this.chat;
    await st.load(new Map());
    if (given) st.st.clock = host.clock * 1000;
  }
  private write(entries: Entry[]): void { this.host.books.set('b', { id: 'b', name: 'Harrow', entries: entries.map(entry => ({ ...entry, id: entry.uid, keysecondary: [], disabled: false })) }); }
  /** SillyTavern gets a chat that Lumiverse has, as it would have written it itself. */
  private learn(id: string): void {
    const { metadata, character_id } = this.host.chats.get(id)!, group = metadata.group ? metadata.character_ids : null;
    this.chats.push(id);
    this.st.chats.set(id, { group, character: character_id!, meta: metadata.branched_from ? { main_chat: metadata.branched_from } : {}, messages: JSON.stringify(this.host.messages(id).map(row => {
      const date = (at: number) => { const text = isoDate(row.swipe_dates?.[at] ?? row.send_date); return { send_date: text, ...(row.is_user ? {} : { gen_started: text, gen_finished: text }) }; };
      return { name: row.name, is_user: row.is_user, is_system: row.extra.hidden === true, mes: row.content, extra: {}, ...date(row.swipe_id), ...(row.is_user ? {} : { swipe_id: row.swipe_id, swipes: [...row.swipes], swipe_info: row.swipes.map((_: any, at: number) => ({ ...date(at), extra: {} })), ...(group ? { original_avatar: row.extra.character_id ?? row.extra.greeting_character_id } : {}) }) };
    })) });
  }
  /** The port's workspace, open: a frame's own core over a copy of the page's, as workspace-window.ts and boot.ts make it. */
  private async window(): Promise<{ bridge: any; close(): Promise<void> }> {
    const { client } = this.view, ask = `${client.clientId}:open-${++this.windows}`, chatId = client.core.snapshot.context.chatId;
    await new Promise<void>(resolve => { const stop = client.onBackendMessage((message: any) => { if (message.type === 'rw:snapshot' && message.ask === ask) { stop(); resolve(); } }); client.send({ type: 'rw:hello', clientId: client.clientId, chatId, ask, opening: true }); });
    const core = createViewCore(structuredClone(client.core.snapshot), { clientId: client.clientId, send: message => client.send(structuredClone(message)) });
    const frame = createBridge(core, { call: (method: any, ...args: any[]) => client.call(method, ...args), close() {}, chatPage: () => ({ room: 'none', dialogue: [] }), storyUpdated() {}, statusChanged() {} } as any), stop = client.onBackendMessage((message: any) => { frame.receive(structuredClone(message)); });
    return { bridge: frame.bridge, close: async () => { await this.settle(); stop(); core.dispose(); } };
  }
  /** Something done in the workspace, which is opened for it and closed after it, on both sides. */
  private async workspace(n: number, task: (bridge: any, side: 'theirs' | 'ours') => unknown): Promise<void> {
    await this.inWorkspace('theirs', n, task); await this.inWorkspace('ours', n, task); await this.settle();
  }
  private async inWorkspace(side: 'theirs' | 'ours', n: number, task: (bridge: any, side: 'theirs' | 'ours') => unknown): Promise<void> {
    const open = side === 'theirs' ? await this.st.workspace() : await this.window();
    await same(n, this.began, () => task(open.bridge, side));
    await open.close();
  }
  /** One change on the pages, or of the one set of settings. */
  private change(n: number, kind: string, key: string) {
    return async (bridge: any, side: 'theirs' | 'ours') => {
      const open = page(bridge);
      if (kind === 'sharing') { bridge.setSharing(!bridge.sharing); return; }
      await EDITS[key]!(open, n);
      if (told && side === 'theirs') console.log(`     ${key}: ${open.said.join(' | ')}`);
      // A button whose person or thing is gone meanwhile changes nothing, and nothing is saved.
      if (open.changed()) open.save();
    };
  }
  /** soon: something the backend answers after a short wait of its own. */
  async settle(soon = false): Promise<void> { await this.host.settle(); await this.host.settle(soon ? 400 : 40); }
  /** What differs between the two chats themselves: then the tool is wrong, not the port. */
  apart(): string | null {
    const theirs = this.st.chat, ours = this.host.messages(this.chat);
    if (theirs.length !== ours.length) return `the chats have ${theirs.length} and ${ours.length} messages`;
    const at = theirs.findIndex((message: any, n: number) => { const row = ours[n]!; return message.mes !== row.content || !!message.is_system !== (row.extra.hidden === true) || message.name !== row.name || (!message.is_user && (message.swipe_id !== row.swipe_id || message.swipes.length !== row.swipes.length)); });
    if (at < 0) return null;
    const message = theirs[at], row = ours[at]!;
    return `message ${at} differs: ${message.mes !== row.content ? 'text' : message.name !== row.name ? 'name' : `swipe ${message.swipe_id}/${row.swipe_id} of ${message.swipes?.length}/${row.swipes.length}`}`;
  }
  private speaker(n: number): string | undefined { const { group } = this.st; return group ? group[n % group.length] : undefined; }
  /** null: nothing was asked for. Otherwise what each side told the model. */
  async act({ do: what, n, text: raw, says, key }: Act): Promise<{ theirs: string; ours: string } | null | 'skip'> {
    const { st, host } = this, { chat } = st, last = chat.at(-1), row = host.last(this.chat), { streaming } = this, group = !!st.group, you = this.personas[this.persona]!.name, text = raw.replaceAll(YOU, () => you);
    const ours = ({ prompt, breakdown }: { prompt: any[]; breakdown: any[] }) => { const own = breakdown.map(item => prompt[item.messageIndex]).sort((a, b) => Number(b.role === 'system') - Number(a.role === 'system')); return own.map(message => message.content).join('\n====\n'); };
    const onReply = last && !last.is_user && !last.is_system && chat.length > 1, writer = group ? last?.original_avatar : undefined;
    /** One reply, first here and then there. */
    const both = async (type: string, options: { text: string; user?: string; stop?: 'mid' | 'before' }, speaker?: string, other?: { theirs(): Promise<unknown>; ours(): Promise<unknown> }) => {
      st.meanwhile = other?.theirs ?? null;
      // The date Lumiverse will give the reply, so that names made of dates are the same on both sides.
      st.st.clock = (host.clock + (options.user === undefined ? 1 : 8)) * 1000;
      const theirs = await same(n, st.st.clock, () => st.generate(type, { ...options, ...(options.stop === 'before' ? { error: 'before' } : {}), streaming: streaming || !!options.stop }, speaker));
      const result = await same(n, host.clock * 1000, async () => {
        if (options.user !== undefined) host.say(this.chat, options.user);
        const made = await host.generate(this.chat, type, { text: options.text, ...(other ? { meanwhile: other.ours } : {}), ...(speaker ? { speaker } : {}), ...(options.stop ? { stopAfter: options.stop === 'before' ? 0 : Math.ceil(options.text.length / 2) } : {}) }); await host.settle(); return made;
      });
      return { theirs, ours: ours(result) };
    };
    this.began = host.clock * 1000;
    if (what === 'say') return both('normal', { user: says, text }, this.speaker(n));
    if (what === 'report') {
      // Asked for on the page, only while Body State is on and the story may not change it.
      await this.workspace(n, async bridge => { const state = page(bridge); state.state.values['bodyState.enabled'] = true; state.state.values['bodyState.tracking'] = false; if (!state.state.values['blockStack.order'].includes('body')) state.state.values['blockStack.order'].push('body'); state.save(); const queued = await bridge.requestStoryUpdate('body'); if (told) console.log('     queued', queued); });
      const got = await both('normal', { user: 'I look at my arm.', text: n % 4 ? REPORT.replace(ID, idOf(n)) : text }, this.speaker(n));
      // Its receipt is written once both texts are counted, beside everything else.
      await this.settle(true); return got;
    }
    if (what === 'request') { this.waiting ||= 'request'; await this.workspace(n, async bridge => { const open = page(bridge), v = open.state.values; if (v['bodyState.tracking'] !== false) { v['bodyState.tracking'] = false; open.save(); } await bridge.requestStoryUpdate('body'); }); return null; }
    if (what === 'fact') {
      // A fact of the scene that an earlier version was asked for and that is still in the story, sent along with the next reply.
      const id = idOf(n), words = pick(rng(n), ['It is 14:20.', 'The weather is heavy rain.']), field = words.includes(':') ? 'time' : 'weather', value = /is (.*)\.$/.exec(words)![1], asks = `I look at the sky. ${n}`;
      const got = await both('normal', { user: asks, text: `${words}\n<Blocks>\n<World_Update>\n["${id}",[["${field}","${value}","${words}"]]]\n</World_Update>\n</Blocks>` }, this.speaker(n));
      // It can wait through several replies: one that answers no message of the story does not take it.
      this.waiting = 'fact';
      const scope = st.inside.currentScope(), key = `radiance-within:hud-receipt:v1:${JSON.stringify([scope, id])}`, digest = new Bun.CryptoHasher('sha256').update(asks).digest('hex');
      const receipt = (message: any) => JSON.stringify(['world', JSON.stringify([...[message.send_date, message.gen_started, message.gen_finished].map(date => new Date(date).toISOString()), message.swipe_id ?? 0, message.original_avatar ?? null]), new Date(chat.at(-2).send_date).toISOString(), digest]);
      const { core } = this.view.client; if (!scope) return got;
      st.storage.set(key, receipt(chat.at(-1))); core.rawStorage.setItem(key, receipt(core.getContext().chat.at(-1))); await this.settle();
      await this.workspace(n, async (bridge, side) => {
        bridge.load(); bridge.readStoryUpdates([]); await this.settle(true);
        const row = bridge.readStoryUpdates([])?.world?.at(-1), ask = () => bridge.queuePublicContext({ kind: 'world', sourceId: row.sourceId, revision: row.revision, field: row.field, value: row.value });
        // The port's backend has not counted the texts yet at the first try, and says no (such a fact cannot come up any more: A-state.md, Checked).
        const queued = row && (await ask() || (await this.settle(true), await ask()));
        if (told) console.log(`     ${side}: ${row ? `${row.field} ${row.value}` : 'no fact'}, queued ${queued}, ${JSON.stringify(bridge.publicContextStatus())}`);
      });
      return got;
    }
    if (what === 'during') {
      // Known (A-H2): an edit made meanwhile drops a waiting update in the original only.
      if (this.waiting && !strict) return 'skip';
      // Something else while the reply is being written: a save in the workspace, or a change of an earlier message.
      const kind = ['page', 'edit', 'hide', 'sharing', 'persona'][n % 5]!, at = n % chat.length;
      const other: { theirs(): Promise<unknown>; ours(): Promise<unknown> } = {
        theirs: async () => {
          if (kind === 'page' || kind === 'sharing') await this.inWorkspace('theirs', n, this.change(n, kind, key));
          else if (kind === 'edit') { const message = chat[at]; message.mes = `${message.mes} Then.`; if (message.swipes) message.swipes[message.swipe_id] = message.mes; await st.emit('MESSAGE_EDITED', at); await st.emit('MESSAGE_UPDATED', at); }
          else if (kind === 'hide') chat[at].is_system = !chat[at].is_system;
          else { this.persona = 1 - this.persona; await st.choosePersona(this.personas[this.persona]!); }
        },
        ours: async () => {
          if (kind === 'page' || kind === 'sharing') await this.inWorkspace('ours', n, this.change(n, kind, key));
          else if (kind === 'edit') { const { id, content } = host.messages(this.chat)[at]!; host.edit(id, `${content} Then.`); await this.settle(); }
          else if (kind === 'hide') { const { id, extra } = host.messages(this.chat)[at]!; host.hide(id, extra.hidden !== true); await this.settle(); }
          else { this.alone(); host.set('u1', 'activePersonaId', this.personas[this.persona]!.id); host.emit('PERSONA_CHANGED', { id: this.personas[this.persona]!.id }, 'u1'); await this.settle(true); }
        } };
      if (told) console.log(`     meanwhile ${kind}${kind === 'page' ? ` ${key}` : ''}`);
      return both('normal', { user: says, text }, this.speaker(n), other);
    }
    if (what === 'queue') { st.st.clock = (host.clock + 8) * 1000; await st.st.userSays(says); host.say(this.chat, says); host.later(1); await this.settle(); return null; }
    if (what === 'again') return last?.is_system ? 'skip' : both('normal', { text }, this.speaker(n));
    // Whether the request was out by then is up to the moment, and a requested update waits or not by that.
    if (what === 'stopEarly') return this.waiting ? 'skip' : both('normal', { user: says, text, stop: 'before' }, this.speaker(n));
    if (what === 'long') return both('normal', { user: says, text: `${'The rain goes on and on. '.repeat(n % 2 ? 5000 : 3500)}\n\n${text}` }, this.speaker(n));
    if (what === 'burst') { let got; for (let k = 0; k < 8 + n % 40; k++) got = await both('normal', { user: `${says} ${k}`, text: text.replace(/\d+/g, digits => String((Number(digits) + k) % 97)) }, this.speaker(n + k)); return got!; }
    if (what === 'stop') return both('normal', { user: says, text, stop: 'mid' }, this.speaker(n));
    if (what === 'peek') { await host.generate(this.chat, 'normal', { dry: true }); await host.settle(); return null; }
    if (what === 'look') return null;
    if (what === 'swipe') {
      if (!onReply) return 'skip';
      // The very same words in a new version: the original goes on with the names of the old one until the page is loaded again (its own).
      return both('swipe', { text: text === last.mes ? `${text}\n\nSo.` : text }, writer);
    }
    if (what === 'regenerate') {
      // A group's Regenerate deletes and writes anew in SillyTavern and is a swipe here: another action, not another result.
      if (!onReply || group) return 'skip';
      const { swipes, swipe_info } = (st.st.syncMesToSwipe(last), clone(last)), got = await both('regenerate', { text }), now = chat.at(-1);
      // Lumiverse keeps the old version as a swipe.
      now.swipes = [...swipes, now.mes]; now.swipe_info = [...swipe_info, clone(now.swipe_info[0])]; now.swipe_id = swipes.length;
      return got;
    }
    if (what === 'continue') return onReply ? both('continue', { text: ` ${text}` }, writer) : 'skip';
    if (what === 'swipeTo') { if (!onReply || last.swipes.length < 2) return 'skip'; const to = n % last.swipes.length; if (to === last.swipe_id) return 'skip'; await st.st.swipeTo(to); host.swipeTo(row.id, to); await this.settle(); return null; }
    if (what === 'dropSwipe') {
      // Known (A-H2): SillyTavern then swipes to the next version, which drops a requested update; the port keeps it.
      if (!onReply || last.swipes.length < 2 || this.waiting && !strict) return 'skip';
      const at = last.swipe_id; st.st.syncMesToSwipe(last); last.swipes.splice(at, 1); last.swipe_info.splice(at, 1);
      const to = Math.min(at, last.swipes.length - 1), info = last.swipe_info[to]; last.swipe_id = to;
      Object.assign(last, { mes: last.swipes[to], send_date: info.send_date, gen_started: info.gen_started, gen_finished: info.gen_finished, extra: clone(info.extra ?? {}) });
      await st.emit('MESSAGE_SWIPE_DELETED', { messageId: chat.length - 1, swipeId: at, newSwipeId: to }); await st.emit('MESSAGE_SWIPED', chat.length - 1); host.deleteSwipe(row.id, at); await this.settle(); return null;
    }
    const pickFrom = (fits: (message: any) => boolean) => { const all = chat.flatMap((message: any, at: number) => fits(message) ? [at] : []); return all.length ? all[n % all.length]! : -1; };
    if (what === 'edit' || what === 'editUser') {
      const at = pickFrom(message => !message.is_user === (what === 'edit') && !message.is_system); if (at < 0) return 'skip';
      const message = chat[at], mes = what === 'edit' ? text : says; message.mes = mes; if (message.swipe_id !== undefined) message.swipes[message.swipe_id] = mes;
      await st.emit('MESSAGE_EDITED', at); await st.emit('MESSAGE_UPDATED', at); host.edit(host.messages(this.chat)[at]!.id, mes); await this.settle(); return null;
    }
    if (what === 'delete' || what === 'deleteMiddle') {
      if (chat.length < 3) return 'skip';
      const at = what === 'delete' ? chat.length - 1 : 1 + n % (chat.length - 2);
      chat.splice(at, 1); await st.emit('MESSAGE_DELETED', chat.length); host.remove(host.messages(this.chat)[at]!.id); await this.settle(); return null;
    }
    // Known (A-H2): hiding a message drops what waits for the next reply, in the port only.
    if (what === 'hide') { if (chat.length < 2 || this.waiting && !strict) return 'skip'; const at = n % chat.length, on = !chat[at].is_system; chat[at].is_system = on; host.hide(host.messages(this.chat)[at]!.id, on); await this.settle(); return null; }
    if (what === 'page' || what === 'sharing') { await this.workspace(n, this.change(n, what, key)); return null; }
    if (what === 'rival') {
      // The answer in the notice under a reply, without the workspace.
      const { services, didSave } = st.inside, { core } = this.view.client, id = [...services.rivals.waiting()?.values() ?? []].flat().at(-1)?.id;
      if (!id) return 'skip';
      await same(n, host.clock * 1000, () => { if (services.rivals.answer(id, n % 2 === 0)) didSave(); });
      await same(n, host.clock * 1000, () => { if (core.services.rivals.answer(id, n % 2 === 0)) core.refresh(); });
      await this.settle(); return null;
    }
    if (what === 'damage') {
      // A save that does not read: nothing is tracked, and the page offers to start over.
      const scope = st.inside.currentScope()!, broken = n % 2 ? '{"schemaVersion":3,"values":' : '{"schemaVersion":3,"values":{"world.cast":7}}';
      st.storage.set(scope, broken); this.view.client.core.rawStorage.setItem(scope, broken); await this.settle(true); await this.reload();
      const got = n % 3 ? await both('normal', { user: says, text }, this.speaker(n)) : null;
      await this.workspace(n, bridge => {
        try { const restored = bridge.load(); if (restored) { page({ ...clone(restored), load: () => restored, fresh: () => bridge.fresh() }); } } catch { bridge.markDamaged(); }
        bridge.damagedText(); if (bridge.startOver()) { const open = page(bridge, { fresh: true }); open.save(); }
      });
      return got;
    }
    if (what === 'restart') { await this.reload(); return null; }
    if (what === 'pause') { host.later(3600 * n); return null; }
    if (what === 'open') { const to = this.chats[n % this.chats.length]!; if (to === this.chat) return 'skip'; await this.go(to); return null; }
    if (what === 'newChat') { const id = host.newChat('u1', { character: 'mira', greeting: '*She waves.* "Again?"' }); this.learn(id); await this.go(id); return null; }
    if (what === 'branch') {
      if (chat.length < 2) return 'skip';
      const at = n % chat.length, id = host.branch(this.chat, host.messages(this.chat)[at]!.id);
      this.chats.push(id); st.chats.set(id, { ...st.chats.get(this.chat)!, meta: { main_chat: this.chat }, messages: JSON.stringify(chat.slice(0, at + 1)) });
      await this.go(id); return null;
    }
    if (what === 'persona' || what === 'rename') {
      if (what === 'persona') this.alone();
      if (what === 'persona') this.persona = 1 - this.persona; else { if (given) return 'skip'; this.personas[this.persona] = { ...this.personas[this.persona]!, name: says }; }
      const now = this.personas[this.persona]!;
      await st.choosePersona(now); host.personas.get(now.id).name = now.name;
      if (what === 'persona') host.set('u1', 'activePersonaId', now.id);
      host.emit('PERSONA_CHANGED', { id: now.id }, 'u1'); await this.settle(true); return null;
    }
    if (what === 'preset') { const id = Object.keys(PRESETS)[n % 5]!; await st.choosePreset(PRESETS[id as keyof typeof PRESETS]); host.set('u1', 'activeLoomPresetId', id); await this.settle(true); return null; }
    if (what === 'lore') {
      if (!st.books.has('b')) return 'skip';
      const entries = n % 3 ? [{ ...ARC, content: `${ARC.content}\n4. **The Thaw (Day ${10 + n % 9}, 08:00, Harrow):** The ford opens.` }] : [];
      await st.rewriteBook('b', entries); this.write(entries); host.emit('WORLD_BOOK_ENTRY_CHANGED', { id: '1', worldBookId: 'b' }, 'u1'); await this.settle(); return null;
    }
    throw new Error(`no action ${what}`);
  }
  /**
   * A branch that is still in the backend's memory takes its parent's records for another persona as soon as that one is chosen, and in
   * SillyTavern when the branch is opened with it. Both are right; here only the open chat is in memory when the persona changes.
   */
  private alone(): void { const { chats } = this.table.backend.users.get('u1') as any; for (const [id, session] of chats) if (id !== this.chat) { session.dispose(); chats.delete(id); } }
  /** The page is loaded anew, and with it the extension. */
  private async reload(): Promise<void> { await this.st.load(); await this.table.restart(); this.view.dispose(); this.view = await this.table.view(this.chat); await this.settle(); }
  private async go(id: string): Promise<void> {
    // Known (A-H2): what waits for the next reply is forgotten in SillyTavern when the chat is left, and still waits in the port.
    if (!strict) await this.core?.compat.emit('CHAT_CHANGED');
    await this.st.open(id); const { storage, currentScope } = this.st.inside, scope = currentScope(); if (scope) storage.getItem(scope); this.chat = id; this.view.page.open(id); await this.settle();
  }
  close(): void { this.view?.dispose(); this.table.backend.dispose(); this.st.dispose(); }

  /** Everything both sides hold and read now: [what, theirs, ours]. */
  async state(): Promise<[string, any, any][]> {
    const { st } = this, inside = st.inside, user = this.table.backend.users.get('u1')!, { core } = this, view = this.view.client.core, out: [string, any, any][] = [];
    if (!core || !view) return [['the port', 'a story', `${core ? 'no page' : 'no session'}`]];
    const scope = inside.currentScope();
    // A branch takes its parent's records at the first look, whoever looks first.
    if (scope) { inside.storage.getItem(scope); core.storage.getItem(scope); await this.settle(); }
    const parsed = (text: string | null | undefined) => { if (typeof text !== 'string') return null; try { return JSON.parse(text); } catch { return text; } };
    out.push(['workspace', scope, core.currentScope()], ['page workspace', scope, view.currentScope()], ['sharing', inside.sharing(), core.sharing()], ['page sharing', inside.sharing(), view.sharing()]);
    const saves = (keys: Iterable<string>) => [...keys].filter(key => /^radiance-within:(?:host-manual:v1:|preferences|hud-receipt)/.test(key)), entries = new Map(user.store.entries().map(({ key, value }) => [key, value]));
    // What this backend did not need yet stands on disk.
    const disk = (key: string) => parsed(this.host.files.get(`u1/${pathOf(key)}`))?.value as string | undefined;
    for (const key of new Set([...saves(st.storage.keys()), ...saves(entries.keys())])) {
      const name = key.includes(scope!) ? 'saved' : /preferences/.test(key) ? 'your settings' : /hud-receipt/.test(key) ? 'receipt' : 'saved for another chat';
      // A receipt names the card of a reply; SillyTavern writes it on a group's messages only.
      const receipt = (text: string | undefined) => { const value = parsed(text); if (value && !key.includes('\\"group\\"')) value[1] = JSON.parse(value[1]).slice(0, 4); return value; };
      if (name === 'receipt') { out.push([name, receipt(st.storage.get(key)), receipt(entries.get(key) ?? disk(key))]); continue; }
      out.push([name, parsed(st.storage.get(key)), parsed(entries.get(key) ?? disk(key))], [`${name}, on disk`, parsed(st.storage.get(key)), parsed(disk(key))]);
      if (scope === key) out.push(['page saved', parsed(st.storage.get(key)), parsed(view.rawStorage.getItem(key))]);
    }
    if (scope) { const runs = parsed(inside.storage.getItem(scope)); out.push(['runs on', runs, parsed(core.storage.getItem(scope))], ['page runs on', runs, parsed(view.storage.getItem(scope))]); }
    // A receipt is believed at the second look, once the texts it names were counted.
    const readers = () => [read(inside.services, st.st.ctx), read(core.services, core.getContext()), read(view.services, view.getContext())] as const;
    readers(); await this.settle(st.storage.size > 3);
    const [theirs, ours, seen] = readers();
    for (const name of Object.keys(theirs)) out.push([name, theirs[name], ours[name]], [`page ${name}`, theirs[name], seen[name]]);
    return out;
  }
}
export { Twin, shown, rng, pick, num };

/** What every tracker reads out of the chat, for the pages, the World State window, the bars and the notices. */
function read(services: any, ctx: any): Record<string, any> {
  const { story, requests, notebook, worldState, bonds, abilities, fame, seeds, body, quests, palette, scene, rivals, family, relations, writing, dialogue } = services, { chat } = ctx, end = chat.length - 1;
  const history = bonds.history(), met = relations.read(), told = scene.read(), bar = scene.bar();
  // Between a group's replies SillyTavern knows no "other"; here it is the last one who spoke.
  if (told && ctx.groupId != null) delete told.char;
  // Who was there, and when; the bars and Fame ask for nothing else, and things are not kept up to date in it.
  const past = (index: number) => { const found = worldState.at(index); if (found?.view) { const { items, wealth, log, unsaid, inventoryStarted, ...view } = found.view; return { ...found, view }; } return found; };
  return { world: worldState.read(), 'world view': worldState.view(), 'world at the last': past(end), 'world at the middle': past(end >> 1), met: worldState.met(), notebook: notebook.read(), bonds: bonds.read(), 'bonds history': history && { fields: history.fields, at: chat.map((_: any, at: number) => history.at?.(at)), askers: history.askers(end) }, 'bonds names': bonds.names(),
    abilities: abilities.read(), 'abilities view': abilities.view(), fame: fame.read(), 'fame turns': fame.turns(), seeds: seeds.read(), body: body.read(), 'body view': body.view(), 'body turns': body.turns(), quests: quests.read(), 'quests view': quests.view(), 'quest turns': quests.turns(), 'quest askers': quests.askers(),
    colors: palette.read(), scene: scene.view(), blocks: told, bar: bar && { ...bar, thoughts: bar.thoughts && chat.map((message: any) => bar.thoughts(message)) }, rivals: rivals.read(), 'rivals waiting': rivals.waiting(), family: family.read(), relations: { ...met, regulars: met.regulars() }, writing: writing.read(), reports: story.read(chat, requests.receiptFor), speaker: ctx.groupId == null ? dialogue.currentSpeaker() : null };
}

// ----------------------------------------------------------------- comparing --
/** Of a private chat only what kind of line it is. */
const code = given ? new Set((await Promise.all([...new Bun.Glob('{*.js,ui/*.js}').scanSync(`${import.meta.dir}/../../upstream`)].map(name => Bun.file(`${import.meta.dir}/../../upstream/${name}`).text()))).join(' ').match(/[A-Za-z]{2,}/g)) : null;
const names = new Set(given ? given.messages.flatMap((row: any) => String(row.name).split(/\W+/)) : []);
/** Of a private chat only the words that the extension itself writes, and no name. Not for anybody else's eyes all the same. */
const shown = (line: string) => (given ? line.replace(/[^\W\d_]+/g, word => code!.has(word) && !names.has(word) ? word : '·') : line).slice(0, 260);
export function difference(theirs: string, ours: string): string[] {
  if (theirs === ours) return [];
  const a = theirs.split('\n'), b = ours.split('\n'), only = (x: string[], y: string[]) => { const left = new Map<string, number>(); for (const line of y) left.set(line, (left.get(line) ?? 0) + 1); return x.filter(line => { const n = left.get(line) ?? 0; if (n) left.set(line, n - 1); return !n; }); };
  const section = (all: string[], line: string) => all.slice(0, all.indexOf(line) + 1).findLast(item => /^<[A-Z]\w+>/.test(item))?.slice(0, 40) ?? '';
  const out = [...only(a, b).map(line => `- original ${section(a, line)} ${shown(line)}`), ...only(b, a).map(line => `+ port     ${section(b, line)} ${shown(line)}`)];
  return out.length ? out : ['the same lines in another order'];
}
/** Pairs the names that are made of a counter both sides share (the page code runs once for both here): one of theirs is one of ours, all story long. */
class Pairs {
  /** A Continue gives a reply a new date in SillyTavern and none in Lumiverse. The original keeps the old one for its names, and shows the new. */
  continued = false;
  private there = new Map<string, string>(); private here = new Map<string, string>();
  fit(a: string, b: string): boolean {
    if (!this.there.has(a) && !this.here.has(b)) { this.there.set(a, b); this.here.set(b, a); return true; }
    return this.there.get(a) === b;
  }
}
const MADE = /^[a-z]+(?:_[a-z]+)*_[0-9a-z]{6,}(?:_[0-9a-z]+)+$/;
/** Under one set of settings a block that comes or goes leaves its tag among the retired ones, at the next page load in the original and in each new window here: ours may name more (A-state.md, Checked). */
const retired = (a: any, b: any): any => { const [one, two] = [a, b].map(values => values?.['blockStack.oldTags']); return Array.isArray(one) && Array.isArray(two) && one.every(tag => two.includes(tag)) ? { ...b, 'blockStack.oldTags': one } : b; };
const plain = (value: any): any => value instanceof Map ? Object.fromEntries([...value].map(([key, item]) => [String(key), item])) : value instanceof Set ? [...value] : typeof value === 'function' ? undefined : value;
function compare(a: any, b: any, pairs: Pairs, path = '', out: string[] = []): string[] {
  if (out.length > 6) return out;
  a = plain(a); b = plain(b);
  if (a === b) return out;
  const kind = (value: any) => value === null || value === undefined ? 'none' : Array.isArray(value) ? 'list' : typeof value;
  if (kind(a) !== kind(b)) { if (!(a === undefined && b === undefined)) out.push(`${path}: ${shown(String(JSON.stringify(a))).slice(0, 120)} / ${shown(String(JSON.stringify(b))).slice(0, 120)}`); return out; }
  if (kind(a) === 'list') { if (a.length !== b.length) { out.push(`${path}: ${a.length} / ${b.length} entries: ${shown(JSON.stringify(a)).slice(0, 260)} / ${shown(JSON.stringify(b)).slice(0, 260)}`); return out; } a.forEach((item: any, at: number) => compare(item, b[at], pairs, `${path}[${at}]`, out)); return out; }
  if (kind(a) === 'object') { for (const key of new Set([...Object.keys(a), ...Object.keys(b)])) { if (key === 'lastSaved' || pairs.continued && /^(?:sent|createdAt|stamps)$/.test(key)) continue; if (key === 'values') compare(a[key], retired(a[key], b[key]), pairs, `${path}.${key}`, out); else compare(a[key], b[key], pairs, `${path}.${key}`, out); } return out; }
  if (kind(a) === 'none') return out;
  if (typeof a === 'string' && MADE.test(a) && MADE.test(b) && pairs.fit(a, b)) return out;
  out.push(`${path}: ${shown(JSON.stringify(a)).slice(0, 200)} / ${shown(JSON.stringify(b)).slice(0, 200)}`);
  return out;
}
interface Result { at: number; lines: string[]; kind: string }
interface Count { asked: number; skipped: number; compared: number; did: Map<string, number> }
async function play(acts: Act[], streaming: boolean, count?: Count): Promise<Result | null> {
  const twin = new Twin(streaming), pairs = new Pairs(); let at = -1;
  const setup = acts[0]?.do === 'setup' ? acts[0] : { do: 'setup', n: 1, text: '', says: 'Ari', key: '', look: true };
  try {
    await twin.open(setup);
    for (const act of acts) {
      at++;
      if (act.do === 'setup') continue;
      const got = await twin.act(act);
      if (act.do === 'continue') pairs.continued = true;
      if (got !== 'skip' && /^(?:say|again|open|newChat|branch|persona|swipe|regenerate|edit|delete|dropSwipe|stop$|burst|long|restart|damage)/.test(act.do) && !(twin.waiting === 'fact' && /^(?:say|again|stop|burst|long)/.test(act.do))) twin.waiting = false;
      if (got === 'skip') { if (count) count.skipped++; if (told) console.log(`${at} ${act.do} skipped`); continue; }
      if (told) console.log(`${at} ${act.do}${act.do === 'page' ? ` ${act.key}` : ''}${got ? ` ${got.theirs.length}/${got.ours.length}` : ''}`);
      if (count) { const name = act.do === 'page' ? `page ${act.key}` : act.do; count.did.set(name, (count.did.get(name) ?? 0) + 1); }
      const apart = twin.apart(); if (apart) return { at, lines: [apart], kind: 'tool' };
      if (got) { if (count) count.asked++; const lines = difference(got.theirs, got.ours); if (lines.length) return { at, lines, kind: 'prompt' }; }
      if (act.look && !has('prompts')) {
        for (const [name, theirs, ours] of await twin.state()) { if (count) count.compared++; const lines = compare(theirs, ours, pairs, name); if (lines.length) return { at, lines, kind: name.replace(/^page /, 'page: ') }; }
      }
      const errors = [...twin.table.errors(), ...twin.st.errors]; if (errors.length) return { at, lines: given ? [`${errors.length} errors in the log`] : errors.slice(0, 5), kind: 'error' };
    }
    return null;
  } catch (error) { return { at, lines: [given ? 'threw' : String((error as Error).stack).slice(0, 900)], kind: 'error' }; } finally { twin.close(); }
}
/** Leaves out actions, larger pieces first, for as long as something of the same kind still goes wrong. */
export async function shrink(acts: Act[], kind: string, streaming: boolean): Promise<Act[]> {
  for (let size = Math.ceil(acts.length / 2); size >= 1; size = size === 1 ? 0 : Math.ceil(size / 2)) for (let at = 0; at < acts.length;) {
    const fewer = [...acts.slice(0, at), ...acts.slice(at + size)];
    if (fewer.length && (await play(fewer, streaming))?.kind === kind) acts = fewer; else at += size;
  }
  return acts;
}

if (import.meta.main) {
  const only = flag('only'), first = Number(only ?? flag('seed') ?? 1), rounds = only ? 1 : Number(flag('rounds') ?? 200), steps = Number(flag('steps') ?? 14), streaming = has('stream');
  const count: Count = { asked: 0, skipped: 0, compared: 0, did: new Map() }, seenAt = new Map<string, number[]>(); let bad = 0; const began = Date.now();
  for (let seed = first; seed < first + rounds; seed++) {
    const acts = story(seed, steps), found = await play(acts, streaming, count);
    if (!found) continue;
    bad++;
    const label = (act: Act | undefined) => act ? act.do === 'page' ? `"${act.key}"` : `${act.do}${act.do === 'setup' && act.key ? ` ${act.key}` : ''}` : '';
    if (has('quick')) { console.log(`\n== seed ${seed}, action ${found.at} (${label(acts[found.at])}): ${found.kind}: ${found.lines[0]}`); break; }
    // One report for each kind of difference: the numbers in a line do not make it another one.
    const small = has('keep') ? acts.slice(0, found.at + 1) : await shrink(acts.slice(0, found.at < 0 ? undefined : found.at + 1), found.kind, streaming), end = (await play(small, streaming)) ?? found;
    const sign = `${end.kind} ${end.lines[0]!.replace(/\d+/g, '#').slice(0, 110)}`, before = seenAt.get(sign);
    if (before) { before.push(seed); continue; }
    seenAt.set(sign, [seed]);
    console.log(`\n== seed ${seed}: ${end.kind}, in ${small.length} actions: ${small.map(label).join(', ')}`);
    for (const line of end.lines.slice(0, 8)) console.log(`   ${line}`);
    if (!given) for (const [at, act] of small.entries()) if (/^(?:setup|say|swipe|regenerate|continue|edit|stop|rename)$/.test(act.do)) console.log(`   ${at} ${act.do} ${act.n}: ${JSON.stringify(act.do === 'setup' || act.do === 'rename' ? act.says : act.text).slice(0, only ? 3000 : 420)}`);
  }
  console.log(`\n${rounds} stories, ${count.asked} requests and ${count.compared} readings compared, ${count.skipped} actions skipped, ${bad} stories differ, ${seenAt.size} kinds, ${((Date.now() - began) / 1000).toFixed(0)} s`);
  if (has('counts')) console.log([...count.did].sort((a, b) => b[1] - a[1]).map(([name, times]) => `${name} ${times}`).join(', '));
  for (const [sign, seeds] of seenAt) if (seeds.length > 1) console.log(`   also seeds ${seeds.slice(1, 12).join(' ')}: ${given ? sign.slice(0, 60) : sign.slice(0, 110)}`);
  process.exit(bad ? 1 : 0);
}
