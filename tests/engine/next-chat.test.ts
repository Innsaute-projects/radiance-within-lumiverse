// "Continue in a new chat" (src/frontend/next-chat.ts), as upstream's dev/host-tests/next-chat.test.mjs has it: the
// new chat tells the AI what the old one did, counts nothing twice, and the old chat stays as it was.
import { describe, expect, spyOn, test } from 'bun:test';
import { createBridge } from '../../src/workspace/bridge';
import { continueChat, continueInNewChat, type NextChat } from '../../src/frontend/next-chat';
import { bondsView } from '#up/ui/bonds-panels.js';
import { switchSystem, takeInStory } from '#up/ui/system-switch.js';
import { SYSTEMS } from '#up/ui/systems.js';
import { normalizeState } from '#up/ui/workspace-state.js';
import { worldView } from '#up/ui/world-panels.js';
import { Table, change, hidden } from './harness';

const REPLIES = [
  hidden(
    ['World_Update', 'Date: 14 Emberfall 812\nTime: 09:10\nLoc: Arlen Vale, Lantern Rest Inn, Common Room\nOdric.Role: Peddler\nOdric.Position: By the hearth'],
    ['Inventory_Update', 'Item+: Sealed letter x1 (pack) | Why: bought\nItem+: Rope x3 (pack) | Why: bought'],
    ['Quests_Update', 'Accepted: The missing caravan | Type: Quest | From: Warden Hale | Goal: Look around 0/3'],
    ['Abilities_Update', 'Learned: Ember Ward | Type: Spell | Does: A shell of warm air | Known to: only Ari'],
    ['Body_Update', 'Left arm: injured | bleeding | cut by a scythe'],
    ['Bonds_Update', 'Sela.Known: Affection 38, Trust 52 (three winters)'],
    ['Fame_Update', 'Deed: Held the north bridge | Among: Harrow millers | Seen as: admired | Weight: major | Source: a carter | About: It was seen by many.'],
    ['Rivals_Update', 'Julius.New: envious | Cause: competition | Tie: acquaintance | Said: "I will not lose to you." | Wants: to win'],
    ['Notebook_Update', 'Truth+: The bridge keeper lit the fire himself.\nHidden from: Ari, Mira'],
    ['Seeds_Update', 'Planted: S1 | threat | A tax man comes to the inn | When: within 3 days'],
    ['Family_Update', 'Family: Edda | Cousin of Ari | Kind: story | Age: 51'],
    ['Relations_Update', 'New: Mildred (baker) & Edwin (miller) | Love interest, warm | He brings flour every week. | Ari knows: yes'],
    ['Colors_Update', 'Odric = #b7894a'],
    ['Room_Update', 'Room: Common Room, Lantern Rest Inn\nSize: 7 x 5 m\nState: the hearth is lit\nStory: Peddlers sleep on its benches\nItem: bench | left wall']),
  hidden(['World_Update', 'Time: 11:30\nOdric.Position: At the gate'], ['Bonds_Update', 'Sela.Trust: +4 (kept a promise)'], ['Quests_Update', 'Progress: The missing caravan | Look around 1/3']),
  hidden(['World_Update', 'Time: 13:00'], ['Inventory_Update', 'Item-: Rope x1 | Why: used']),
  hidden(['World_Update', 'Time: 15:45'], ['Bonds_Update', 'Sela.Affection: +3 (a shared meal)']),
  hidden(['World_Update', 'Time: 18:20'], ['Inventory_Update', 'Item+: Lantern x1 (belt) | Why: found'], ['Notebook_Update', 'Truth+: The carter was paid.\nHidden from: Ari']),
  hidden(['World_Update', 'Time: 20:05'], ['Bonds_Update', 'Sela.Trust: +2 (told the truth)'], ['Body_Update', 'Left arm: injured | bandaged | cut by a scythe'], ['Room_Update', 'Room: Common Room, Lantern Rest Inn\nState: the shutters are barred\nItem: Sela\u2019s cloak | on the bench | left by Sela']),
].map(text => `Mira nods and pours the tea.${text}`);

const READERS = { worldState: 'readWorldState', bonds: 'readBonds', abilities: 'readAbilities', reputation: 'readReputation', rivals: 'readRivals', family: 'readFamily', relations: 'readRelations', seeds: 'readSeeds', rooms: 'readRooms', body: 'readBody', quests: 'readQuests', notebook: 'readNotebook', colors: 'readColors', writing: 'readWriting' };
type View = Awaited<ReturnType<Table['view']>>;

/** The workspace of the chat a page shows, as the frame holds it. */
function workspace(view: View) {
  const { bridge } = createBridge(view.core, { call: async () => [] as never, close() {}, chatPage: () => ({ room: 'panel', dialogue: [] }), storyUpdated() {}, statusChanged() {} });
  const state: any = { ...normalizeState(bridge.load() ?? bridge.fresh(), { strict: false, nativeMode: true }), nativeMode: true, host: {} };
  for (const [name, read] of Object.entries(READERS)) Object.defineProperty(state.host, name, { get: () => bridge[read](), enumerable: true });
  return { bridge, state };
}
/** What main.js sends with "Start the new chat". */
const sent = (view: View) => { const { state } = workspace(view); return normalizeState(takeInStory({ ...state, values: structuredClone(state.values) }), { nativeMode: true }); };

async function story({ replies = REPLIES, sharing = false } = {}) {
  const table = new Table(), { host } = table, chat = host.newChat(), view = await table.view(chat);
  await change(view.client, host, values => { for (const { id } of SYSTEMS) switchSystem({ values, nativeMode: true, host: {} }, id, true); });
  if (sharing) { view.core.setSharing(true, view.core.workspaceScope()!); await host.settle(); }
  for (const text of replies) await table.play(chat, 'Go on.', text);
  const go = async (count: number, more: Partial<NextChat> = {}) => {
    const name = await continueInNewChat({ ctx: view.page.ctx, client: view.client, state: sent(view), count, wanted: () => true, request: host.fetch('u1'), ...more });
    await host.settle(80);
    return name;
  };
  return { table, host, chat, view, go };
}
const open = (view: View) => view.core.snapshot.context.chatId!;
/** What the next reply would be told, after the player said the same thing. */
async function asks(table: Table, chat: string): Promise<string> {
  const said = table.host.say(chat, 'Go on.');
  await table.host.settle();
  const told = await table.peek(chat);
  table.host.remove(said.id);
  await table.host.settle();
  return told;
}
// A chat that goes on from saved records is told that they are newer than its messages, as in the original's test.
const SAVED = ' It was saved after the chat’s last reply, so what it says now is right, also against older messages.';
const lines = (text: string) => text.replace(SAVED, '').replace(/\b(Reply|reply|message) \d+( of the chat before)?\b|\bearlier(?= (Trust|Affection) )/g, 'Reply #').split('\n');
function same(after: string, before: string): void {
  const now = lines(after), then = lines(before);
  expect(now.filter(line => !then.includes(line))).toEqual(then.filter(line => !now.includes(line)));
  expect(now.length).toBe(then.length);
}
/** Everything Lumiverse and the extension hold of one chat. */
const everything = (table: Table, chat: string) => JSON.stringify([table.host.chats.get(chat), table.host.messages(chat), [...table.host.files].filter(([path]) => path.includes(`/${chat}/`)).sort(), table.host.bindings.get(chat)]);
const toasts = (table: Table) => table.host.toasts.join('\n');

describe('the new chat goes on where the old one stopped', () => {
  for (const sharing of [false, true]) test(`it tells the AI what the old one did, system by system${sharing ? ', with the same settings in all chats' : ''}`, async () => {
    const { table, host, chat, view, go } = await story({ sharing });
    const before = await asks(table, chat), old = everything(table, chat), texts = host.messages(chat).map(row => [row.is_user, row.content, row.send_date, row.swipes]);
    expect(before).toContain('Sealed letter');
    // What the first reply said of the room, which stays behind, and what the last one changed there.
    expect(before).toContain('Peddlers sleep on its benches');
    expect(before).toContain('the shutters are barred');
    expect(await go(2)).toBe('Mira - Part 2');
    const next = open(view);
    expect(next).not.toBe(chat);
    expect(host.messages(next).map(row => row.is_user)).toEqual([true, false, true, false]);
    expect(host.messages(next).map(row => [row.is_user, row.content, row.send_date, row.swipes])).toEqual(texts.slice(-4));
    expect(host.chats.get(next)!.metadata).toEqual({ branched_from: chat, branch_at_message: host.last(chat).id });
    expect(everything(table, chat)).toBe(old);
    expect(toasts(table)).toContain('Your story goes on here. The old chat is still in your chat list.');
    same(await asks(table, next), before);
    const { state } = workspace(view);
    const sela = bondsView(state).people.find((person: any) => person.name === 'Sela')!;
    expect(sela.values).toEqual({ Affection: 41, Trust: 56.5 });
    expect(state.values['dialogueColors.assignments'].find((item: any) => item.name === 'Odric')?.color.toLowerCase()).toBe('#b7894a');
    expect(table.errors()).toEqual([]);
  });

  test('new replies count once, a new swipe of a copied one takes its changes back, and a third part goes on', async () => {
    const { table, host, view, go } = await story();
    await go(2);
    const second = open(view);
    await table.play(second, 'Go on.', `A song.${hidden(['World_Update', 'Time: 21:00'], ['Bonds_Update', 'Sela.Trust: +1 (a song)'], ['Inventory_Update', 'Item+: Rope x1 (pack) | Why: found'])}`);
    const sela = () => bondsView(workspace(view).state).people.find((person: any) => person.name === 'Sela')!.values;
    expect(sela()).toEqual({ Affection: 41, Trust: 57.3 });
    expect(worldView(workspace(view).state).items.find((item: any) => item.name === 'Rope')!.qty).toBe(3);
    // Back to the last copied reply, then another version of it.
    host.remove(host.last(second).id); host.remove(host.last(second).id); await host.settle(80);
    expect(sela()).toEqual({ Affection: 41, Trust: 56.5 });
    await table.redo(second, 'swipe', `A lie.${hidden(['Bonds_Update', 'Sela.Trust: -5 (a lie)'])}`);
    expect(sela()).toEqual({ Affection: 41, Trust: 50 });
    expect(await go(1)).toBe('Mira - Part 3');
    expect(sela()).toEqual({ Affection: 41, Trust: 50 });
    expect(table.errors()).toEqual([]);
  });

  test('what counts messages stays behind, and the history anchor keeps to its message', async () => {
    const { table, host, chat, view, go } = await story({ replies: REPLIES.slice(0, 4) });
    const rows = host.messages(chat), keep = rows.at(-3)!;
    Object.assign(host.chats.get(chat)!.metadata, {
      context_history_anchor_message_id: keep.id, wi_state: { 1: { stickyLeft: 3 } }, loom_summary: 'So far: they met.',
      loom_last_summarized_at: { messageCount: 8, timestamp: 1 }, authors_note: { content: 'Keep it calm.' }, chat_world_book_ids: ['b1'],
      _swipe_variable_state: { messageId: rows[1]!.id, stateId: 's' },
    });
    await go(2);
    const next = open(view), metadata = host.chats.get(next)!.metadata;
    expect(metadata).toEqual({
      branched_from: chat, branch_at_message: rows.at(-1)!.id, loom_summary: 'So far: they met.', authors_note: { content: 'Keep it calm.' },
      chat_world_book_ids: ['b1'], context_history_anchor_message_id: host.messages(next).at(-3)!.id,
    });
    expect(host.messages(next).at(-3)!.content).toBe(keep.content);
  });

  test('an anchor on a message that stays behind is dropped', async () => {
    const { host, chat, view, go } = await story({ replies: REPLIES.slice(0, 3) });
    host.chats.get(chat)!.metadata.context_history_anchor_message_id = host.messages(chat)[0]!.id;
    await go(1);
    expect(host.chats.get(open(view))!.metadata).not.toHaveProperty('context_history_anchor_message_id');
    expect(host.bodies.get(host.requests.find(request => request.startsWith('PATCH'))!)).not.toHaveProperty('context_history_anchor_message_id');
  });
});

describe('the old chat’s own preset binding', () => {
  test('goes along with its block switches, so that the new chat runs on the same preset', async () => {
    const { table, host, chat, view, go } = await story();
    // Bound to this chat, while another preset is selected.
    host.bindings.set(chat, { preset_id: 'p-ours', block_states: { colors: false }, prompt_variables: { colors: { tone: 'warm' } }, captured_at: 1 });
    host.set('u1', 'activeLoomPresetId', 'p-other');
    await host.settle(80);
    const before = await asks(table, chat);
    expect(before).toContain('World_');
    await go(2);
    const next = open(view);
    expect(host.bindings.get(next)).toMatchObject({ preset_id: 'p-ours', block_states: { colors: false }, prompt_variables: { colors: { tone: 'warm' } } });
    expect(host.bindings.get(chat)).toMatchObject({ block_states: { colors: false }, captured_at: 1 });
    same(await asks(table, next), before);
  });

  test('is not made up when the old chat has none', async () => {
    const { host, go } = await story({ replies: REPLIES.slice(0, 2) });
    await go(1);
    expect(host.bindings.size).toBe(0);
    expect(host.requests.filter(request => request.includes('preset-profiles')).map(request => request.split(' ')[0])).toEqual(['GET']);
  });
});

describe('the audio of the old chat', () => {
  /** A voice on the last reply, which goes along. */
  async function voiced(refuse: (request: string) => boolean) {
    const s = await story({ replies: REPLIES.slice(0, 2) });
    s.host.last(s.chat).extra.attachments = [{ type: 'audio', image_id: 'voice-1' }, { type: 'image', image_id: 'picture-1' }];
    s.host.audio.add('voice-1');
    s.host.refuse = refuse;
    return s;
  }

  test('stays when the new chat is taken away again: its messages let go of it first', async () => {
    const { host, chat, go } = await voiced(request => request.startsWith('PATCH'));
    await expect(go(1)).rejects.toThrow(/^The new chat could not be saved\. This chat is as it was\.$/);
    await host.settle(80);
    expect([...host.audio]).toEqual(['voice-1']);
    expect([...host.chats.keys()]).toEqual([chat]);
    const changes = host.requests.filter(request => /^(PUT|DELETE) chats/.test(request));
    expect(changes.map(request => request.split(' ')[0])).toEqual(['PUT', 'DELETE']);
    expect(host.bodies.get(changes[0]!).extra.attachments).toEqual([{ type: 'image', image_id: 'picture-1' }]);
    expect(host.last(chat).extra.attachments).toHaveLength(2);
  });

  test('keeps the new chat standing when they cannot let go, and says its name', async () => {
    const { host, go } = await voiced(request => request.startsWith('PATCH') || /^PUT chats/.test(request));
    await expect(go(1)).rejects.toThrow('The new chat could not be finished, but “Mira - Part 2” is in your chat list. What was tracked may be missing there. Do not delete it: this chat’s audio would go with it.');
    await host.settle(80);
    expect(host.chats.size).toBe(2);
    expect([...host.audio]).toEqual(['voice-1']);
    expect(host.requests.some(request => request.startsWith('DELETE'))).toBe(false);
  });
});

describe('the new chat becomes a branch only once its records are there', () => {
  test('it is made without the mark, also of a chat that is a branch itself, and gets it before it is opened', async () => {
    const { table, host, chat, view, go } = await story({ replies: REPLIES.slice(0, 2) });
    Object.assign(host.chats.get(chat)!.metadata, { branched_from: 'an-older-one', branch_at_message: 'm-0' });
    let records = 0;
    host.refuse = request => { if (request.startsWith('PATCH')) records = [...host.files.keys()].filter(path => path.includes(`/${[...host.chats.keys()].at(-1)}/`)).length; return false; };
    await go(1);
    const imported = host.bodies.get('POST chats/import').chat.metadata;
    expect(imported).not.toHaveProperty('branched_from');
    expect(imported).not.toHaveProperty('branch_at_message');
    expect(records).toBe(1);
    expect(host.chats.get(open(view))!.metadata).toMatchObject({ branched_from: chat, branch_at_message: host.last(chat).id });
    expect(table.errors()).toEqual([]);
  });
});

describe('when only the opening fails', () => {
  test('the chat is there with everything: the player is told where, and the window closes', async () => {
    const { table, host, chat, view, go } = await story({ replies: REPLIES.slice(0, 2) });
    host.noRoute = true;
    let closed = 0;
    expect(await go(1, { close: () => { closed++; } })).toBe('Mira - Part 2');
    expect(closed).toBe(1);
    expect(open(view)).toBe(chat);
    const next = [...host.chats.keys()].at(-1)!;
    expect(host.chats.get(next)!.metadata.branched_from).toBe(chat);
    expect([...host.files.keys()].some(path => path.includes(`/${next}/`))).toBe(true);
    expect(toasts(table)).toContain('Your story goes on in “Mira - Part 2”. You find it in your chat list.');
    expect(host.requests.some(request => request.startsWith('DELETE'))).toBe(false);
  });
});

describe('asked twice', () => {
  test('there is one new chat for each chat, and a request that hangs for one holds up no other', async () => {
    const { table, host, chat, view } = await story({ replies: REPLIES.slice(0, 1) });
    const second = host.newChat(), other = await table.view(second);
    let release = () => {};
    const held = new Promise<void>(resolve => { release = resolve; });
    host.stall = request => request === `GET chats/${chat}/export` ? held : undefined;
    const ask = (of: View) => continueChat({ ctx: of.page.ctx, client: of.client, state: sent(of), count: 1, wanted: () => true, request: host.fetch('u1') });
    const first = ask(view);
    expect(ask(view)).toBe(first);
    expect(await ask(other)).toStartWith('Mira - Part ');
    release();
    await first;
    await host.settle(80);
    expect(host.requests.filter(request => request === `GET chats/${chat}/export`)).toHaveLength(1);
    expect(host.chats.size).toBe(4);
  });

  test('from a window opened anew, not without a reply that came while it waited', async () => {
    const { table, host, chat, view } = await story({ replies: REPLIES.slice(0, 2) });
    let release = () => {}, wanted = true;
    const held = new Promise<void>(resolve => { release = resolve; });
    host.stall = request => request.startsWith('PATCH') ? held : undefined;
    const ask = (wanted: () => boolean) => continueChat({ ctx: view.page.ctx, client: view.client, state: sent(view), count: 1, wanted, request: host.fetch('u1') }).catch(error => error.message);
    const first = ask(() => wanted);
    await host.settle(80);
    wanted = false;
    const second = ask(() => true);
    await table.play(chat, 'Go on.', REPLIES[2]!);
    release();
    expect([await first, await second]).toEqual(['The new chat could not be saved. This chat is as it was.', 'The new chat could not be saved. This chat is as it was.']);
    expect([...host.chats.keys()]).toEqual([chat]);
  });

  test('from a window opened anew, it is made for that one, after the first has taken its chat back', async () => {
    const { host, chat, view } = await story({ replies: REPLIES.slice(0, 2) });
    let release = () => {}, wanted = true;
    const held = new Promise<void>(resolve => { release = resolve; });
    host.stall = request => request.startsWith('PATCH') ? held : undefined;
    const ask = (count: number, wanted: () => boolean) => continueChat({ ctx: view.page.ctx, client: view.client, state: sent(view), count, wanted, request: host.fetch('u1') });
    const first = ask(1, () => wanted).catch(error => error.message);
    await host.settle(80);
    wanted = false;
    const second = ask(2, () => true);
    release();
    expect(await first).toBe('The new chat could not be saved. This chat is as it was.');
    expect(await second).toBe('Mira - Part 2');
    await host.settle(80);
    expect(host.chats.size).toBe(2);
    expect(host.messages(open(view))).toHaveLength(4);
    expect(open(view)).not.toBe(chat);
  });
});

describe('what cannot be seen from the answers', () => {
  test('a message sent meanwhile is not lost: the new chat is taken back', async () => {
    const { host, chat, go } = await story({ replies: REPLIES.slice(0, 2) });
    host.stall = request => { if (!request.startsWith('PATCH')) return; host.say(chat, 'From my phone.'); return new Promise(resolve => setTimeout(resolve, 100)); };
    await expect(go(1)).rejects.toThrow('The new chat could not be saved.');
    expect([...host.chats.keys()]).toEqual([chat]);
    expect(host.last(chat).content).toBe('From my phone.');
  });

  test('a chat whose import lost its answer is found and taken back', async () => {
    const { host, chat, go } = await story({ replies: REPLIES.slice(0, 2) }), send = host.fetch('u1');
    await expect(go(1, { request: async (url, init) => { const answer = await send(url, init); if (url.endsWith('/import')) throw new Error('timeout'); return answer; } })).rejects.toThrow('The new chat could not be saved.');
    expect([...host.chats.keys()]).toEqual([chat]);
  });

  test('a chat of the same name that another device made meanwhile is left alone', async () => {
    const { host, chat, go } = await story({ replies: REPLIES.slice(0, 2) }), other = host.fetch('u1');
    await expect(go(1, { request: async (url, init) => {
      if (!url.endsWith('/import')) return other(url, init);
      const theirs = JSON.parse(String(init!.body));
      theirs.chat.metadata = { radiance_within_new_chat: 'theirs' };
      await other(url, { ...init, body: JSON.stringify(theirs) });
      throw new Error('timeout');
    } })).rejects.toThrow('The new chat could not be saved.');
    expect([...host.chats.values()].map(item => item.name)).toEqual([host.chats.get(chat)!.name, 'Mira - Part 2']);
  });

  test('one that cannot be deleted is named', async () => {
    const { host, go } = await story({ replies: REPLIES.slice(0, 2) });
    host.refuse = request => /^(PATCH|DELETE chats)/.test(request);
    await expect(go(1)).rejects.toThrow('but “Mira - Part 2” is in your chat list. Do not go on there');
    expect(host.chats.size).toBe(2);
  });
});

describe('nothing is made when it cannot be finished', () => {
  /** The old chat and everything else is as before, the old chat stays open, and nothing is left of a new one. */
  async function refused(prepare: (s: Awaited<ReturnType<typeof story>>) => unknown, message: RegExp, more: Partial<NextChat> = {}) {
    const s = await story({ replies: REPLIES.slice(0, 2) }), { table, host, chat, view, go } = s;
    host.chats.get(chat)!.metadata.context_history_anchor_message_id = host.last(chat).id;
    host.bindings.set(chat, { preset_id: 'p-ours', block_states: {} });
    await host.settle(60);
    const old = everything(table, chat), chats = [...host.chats.keys()], files = [...host.files.keys()].sort(), bindings = [...host.bindings.keys()];
    await prepare(s);
    await expect(go(1, more)).rejects.toThrow(message);
    host.fullDisk = false; host.refuse = () => false;
    await host.settle(1200);
    expect([...host.chats.keys()]).toEqual(chats);
    expect([...host.files.keys()].sort()).toEqual(files);
    expect([...host.bindings.keys()]).toEqual(bindings);
    expect(everything(table, chat)).toBe(old);
    expect(open(view)).toBe(chat);
    expect(toasts(table)).not.toContain('goes on here');
    return s;
  }

  test('while a reply is being written', async () => {
    const s = await story({ replies: REPLIES.slice(0, 2) });
    s.host.say(s.chat, 'Go on.');
    let said: unknown;
    await s.host.generate(s.chat, 'normal', { text: 'More.', meanwhile: async () => { await s.host.settle(); said = await s.go(1).catch(error => error.message); } });
    expect(said).toBe('Wait until the reply is finished.');
    expect(s.host.chats.size).toBe(1);
    expect(s.host.requests).toEqual([]);
  });

  test('when Lumiverse does not answer', async () => {
    await refused(({ host }) => { host.refuse = request => request.startsWith('GET chats/character-chats'); }, /^Lumiverse did not answer\. Check that it is still running\.$/);
  });
  test('when the new chat cannot be made', async () => {
    await refused(({ host }) => { host.refuse = request => request === 'POST chats/import'; }, /^The new chat could not be saved\. This chat is as it was\.$/);
  });
  test('when its preset cannot be bound', async () => {
    const { host } = await refused(({ host }) => { host.refuse = request => request.startsWith('PUT'); }, /could not be saved/);
    expect(host.requests.filter(request => request.startsWith('DELETE chats/'))).toHaveLength(1);
  });
  test('when the old chat’s binding cannot be read', async () => {
    await refused(({ host }) => { host.refuse = request => request.startsWith('GET preset-profiles'); }, /could not be saved/);
  });
  test('when its history anchor cannot be set', async () => {
    await refused(({ host }) => { host.refuse = request => request.startsWith('PATCH'); }, /could not be saved/);
  });
  test('when its records cannot be saved: the new chat and its binding are taken away again', async () => {
    // Whatever kept them from the disk: the player is not told to delete chats for it.
    const { host } = await refused(({ host }) => { host.fullDisk = true; }, /^The new chat could not be saved\. This chat is as it was\.$/);
    expect(host.requests.filter(request => request.startsWith('DELETE')).map(request => request.split('/')[0])).toEqual(['DELETE preset-profiles', 'DELETE chats']);
  });
  test('when the window is closed after the records are saved, right before the new chat would open', async () => {
    let closed = false;
    const { host } = await refused(s => { s.host.refuse = request => { if (request.startsWith('PATCH')) closed = true; return false; }; }, /could not be saved/, { wanted: () => !closed });
    expect(host.requests.filter(request => request.startsWith('PATCH'))).toHaveLength(1);
  });
  test('when the window that asked is closed while the chat is read', async () => {
    let requests: string[] = [];
    const { host } = await refused(s => { requests = s.host.requests; }, /could not be saved/, { wanted: () => requests.length === 0 });
    expect(host.requests.filter(request => !request.startsWith('GET'))).toEqual([]);
  });

  test('without a reply, in a group and with no chat', async () => {
    const table = new Table(), { host } = table;
    for (const chat of [host.newChat('u1', { greeting: '' }), host.newChat('u1', { metadata: { group: true, character_ids: ['mira', 'tomas'] } }), null]) {
      const view = await table.view(chat);
      await expect(continueInNewChat({ ctx: view.page.ctx, client: view.client, state: {}, count: 1, wanted: () => true, request: host.fetch('u1') })).rejects.toThrow('Open a chat with one character first.');
      view.dispose();
    }
    expect(host.requests).toEqual([]);
  });

  test('a request that is never answered ends by itself, and every one has a limit', async () => {
    const original = AbortSignal.timeout.bind(AbortSignal), limits: number[] = [];
    const spy = spyOn(AbortSignal, 'timeout').mockImplementation(ms => { limits.push(ms); return original(30); });
    try {
      const { host } = await refused(({ host }) => { host.stall = request => request === 'POST chats/import' ? new Promise(() => {}) : undefined; }, /could not be saved/);
      expect(limits).toEqual(host.requests.map(request => request === 'POST chats/import' ? 60_000 : 30_000));
      host.stall = request => request.startsWith('GET chats/character-chats') ? new Promise(() => {}) : undefined;
      const { go } = await story({ replies: REPLIES.slice(0, 1) });
      await expect(go(1, { request: host.fetch('u1') })).rejects.toThrow('Lumiverse did not answer.');
    } finally { spy.mockRestore(); }
  });

  test('records are kept for no chat of somebody else’s, and for none that is gone', async () => {
    const { host, chat, view } = await story({ replies: REPLIES.slice(0, 1) });
    const theirs = host.newChat('u2'), records = JSON.stringify(sent(view));
    for (const chatId of [theirs, 'no-such-chat']) expect(await view.client.call('saveRecords', { chatId, text: records })).toBe(false);
    const gone = host.newChat('u1');
    host.deleteChat(gone); await host.settle();
    expect(await view.client.call('saveRecords', { chatId: gone, text: records })).toBe(false);
    expect([...host.files.keys()].filter(path => path.includes(`/${theirs}/`) || path.includes(`/${gone}/`))).toEqual([]);
    expect(open(view)).toBe(chat);
  });

  test('the extension stopping ends a wait for the disk', async () => {
    const { table, host, view } = await story({ replies: REPLIES.slice(0, 1) });
    const user = table.backend.users.get('u1')!, key = view.core.workspaceScope()!;
    host.fullDisk = true;
    user.files.write(key, 'x', 99);
    table.backend.dispose();
    expect(await user.files.written(key)).toBe(false);
    host.fullDisk = false;
    await host.settle(1200);
  });
});
