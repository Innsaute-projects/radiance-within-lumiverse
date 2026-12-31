// Users, pages, saved texts and what happens to them when things go wrong.
import { describe, expect, test } from 'bun:test';
import { createViewCore } from '../../src/core/view-core';
import { createClient } from '../../src/frontend/client';
import type { BackendMessage, FrontendMessage } from '../../src/shared/contract';
import { preferencesKey } from '#up/preferences.js';
import { normalizeState } from '#up/ui/workspace-state.js';
import { takenIn } from '#up/ui/reputation.js';
import { Table, change, hidden, world } from './harness';
import { PRESET } from './fake-spindle';

const scene = (place: string) => world(`Loc: ${place}\nClock: 18:00`);
const place = (view: { core: any }) => view.core.services.worldState.view()?.view.scene.location;
const saved = (table: Table, part: string) => [...table.host.files.keys()].filter(name => name.includes(part)).sort();
const requested = (prompt: string) => /JSON \["([0-9a-f]{32})"/.exec(prompt)?.[1] ?? '';
const report = (prompt: string) => `Your left hand is bruised.\n<Blocks>\n<Body_State>${JSON.stringify([requested(prompt), [['left hand', 'bruised', 'Your left hand is bruised.']]])}</Body_State>\n</Blocks>`;
/** None before the page's first snapshot is in. */
const receipts = (client: any) => client.core?.snapshot.store.filter((entry: any) => entry.key.includes('hud-receipt')).length ?? 0;
/** Waits until a page has this many receipts. Each is hashed first, and on a busy machine that takes its time. One that never comes fails here. */
async function arrived(host: Table['host'], client: any, count: number) {
  for (const end = performance.now() + 1500; receipts(client) < count && performance.now() < end;) await host.settle(10);
  expect(receipts(client)).toBe(count);
}
/** A chat in which `count` requested reports were answered, each with a receipt. */
async function reported(count: number) {
  const table = new Table(), { host } = table, chat = host.newChat(), view = await table.view(chat);
  await change(view.client, host, values => { values['bodyState.tracking'] = false; });
  for (let i = 0; i < count; i++) {
    await view.client.call('requestStoryUpdate', 'body');
    host.say(chat, 'I look at my hands.');
    await host.generate(chat, 'normal', { answer: report }); await arrived(host, view.client, i + 1);
  }
  return { table, host, chat, view };
}
const seeds = (core: any) => core.values()['seeds.enabled'];
const backendCore = (table: Table, chat: string) => table.backend.users.get('u1')!.loadedChat(chat)!.core;
/** Two pages on two unsaved chats; a setting is changed in the second. */
async function twoUnsaved() {
  const table = new Table(), { host } = table, one = host.newChat(), a = await table.view(one), b = await table.view(host.newChat());
  const before = seeds(a.core);
  await change(b.client, host, values => { values['seeds.enabled'] = !before; });
  return { table, host, one, a, b, before };
}
/** What the workspace window says when it opens on a chat that was never saved. */
const openWorkspace = (view: { client: any }, chat: string, ask = 'open') => view.client.send({ type: 'rw:hello', clientId: view.client.clientId, chatId: chat, ask, opening: true });
/** A question of the page's own, past the client, which makes its own of one handed to it. */
const askAgain = (view: { page: any; client: any }, chat: string) => view.page.ctx.sendToBackend({ type: 'rw:hello', clientId: view.client.clientId, chatId: chat, ask: `own-${Math.random()}` });
/** The snapshots that reach a page from now on, whole also when they came in parts. */
function snapshots(view: { client: any }) {
  const got: any[] = [];
  view.client.onBackendMessage((message: any) => { if (message.type === 'rw:snapshot') got.push(message); });
  return got;
}
const startsFrom = (message: any) => JSON.parse(message.snapshot.fresh).values['seeds.enabled'];

describe('saving', () => {
  test('everything is there again after a restart, also for a page that stayed open', async () => {
    const table = new Table(), { host } = table, chat = host.newChat(), view = await table.view(chat);
    await table.play(chat, 'One.', `A.${scene('North Gate')}${hidden(['Inventory_Update', 'Gained: Brass key | Why: found'])}`);
    await change(view.client, host, values => { values['world.currencies'] = ['royal coin']; values['seeds.enabled'] = false; });
    view.core.setDock({ on: true, side: 'left' }); await host.settle();
    await table.restart();
    // The open page writes on what it knew. The backend has never heard of the page.
    await change(view.client, host, values => { values['world.currencies'] = ['royal coin', 'credit']; });
    await host.settle(60);
    expect(view.core.values()!['world.currencies']).toEqual(['royal coin', 'credit']);
    const fresh = await table.view(chat);
    expect(fresh.core.values()!['world.currencies']).toEqual(['royal coin', 'credit']);
    expect(fresh.core.values()!['seeds.enabled']).toBe(false);
    expect(fresh.core.dock()).toEqual({ on: true, size: 100, side: 'left', people: 'reply' });
    expect(place(fresh)).toBe('North Gate');
    const { told } = await table.play(chat, 'Two.', 'B.');
    expect(told).toContain('North Gate'); expect(told).toContain('Brass key');
    expect(table.errors()).toEqual([]);
  });

  test('two pages that ask at once after a restart both get every receipt', async () => {
    const { table, host, chat, view } = await reported(15);
    view.dispose(); await table.restart();
    const clients = [0, 1].map(() => createClient(host.page('u1', chat).ctx));
    for (const client of clients) await arrived(host, client, 15);
    clients.forEach(client => client.dispose());
  });

  test('a page that saves before it asks, after a restart, does not lose the receipts for everybody', async () => {
    const { table, host, chat, view } = await reported(2);
    await table.restart();
    await change(view.client, host, values => { values['seeds.enabled'] = false; }); await host.settle(100);
    const fresh = await table.view(chat);
    expect(receipts(fresh.client)).toBe(2);
    fresh.dispose(); view.dispose();
  });

  test('a chat keeps its receipts when a new branch of it was opened first', async () => {
    const { table, host, chat, view } = await reported(2);
    view.dispose(); await table.restart();
    const branch = host.branch(chat, host.last(chat).id); await host.settle(100);
    const other = await table.view(branch), parent = await table.view(chat);
    expect(receipts(parent.client)).toBe(2);
    other.dispose(); parent.dispose();
  });

  test('a setting saved in the moment the first reply ends is kept', async () => {
    const table = new Table(), { host } = table, chat = host.newChat(), view = await table.view(chat);
    host.say(chat, 'Hi');
    await host.generate(chat, 'normal', { text: 'A.' });
    const { core } = view, scope = core.workspaceScope()!;
    // Twice, before the first is answered: both are based on "nothing stored".
    for (const value of [2, 3]) { const state = JSON.parse(core.storage.getItem(scope)!); state.values['notebook.maxTruths'] = value; core.storage.setItem(scope, JSON.stringify(state)); }
    await host.settle(50);
    expect(view.page.seen.filter((message: any) => message.type === 'rw:store-conflict')).toEqual([]);
    expect(core.values()!['notebook.maxTruths']).toBe(3);
    expect(backendCore(table, chat).values()!['notebook.maxTruths']).toBe(3);
    view.dispose();
  });

  test('after the first reply only one of two pages may save on the text it was shown', async () => {
    const table = new Table(), { host } = table, chat = host.newChat(), a = await table.view(chat), b = await table.view(chat);
    host.say(chat, 'Hi');
    await host.generate(chat, 'normal', { text: 'A.' });
    const scope = a.core.workspaceScope()!;
    for (const [core, value] of [[a.core, 2], [b.core, 7]] as const) { const state = JSON.parse(core.storage.getItem(scope)!); state.values['notebook.maxTruths'] = value; core.storage.setItem(scope, JSON.stringify(state)); }
    await host.settle(50);
    expect(b.page.seen.filter((message: any) => message.type === 'rw:store-conflict' && message.entry.key === scope)).toHaveLength(1);
    expect(backendCore(table, chat).values()!['notebook.maxTruths']).toBe(2);
    a.dispose(); b.dispose();
  });

  test('Start over in a branch starts from its parent, also after a restart with a damaged file', async () => {
    const table = new Table(), { host } = table, chat = host.newChat(), view = await table.view(chat);
    await table.play(chat, 'Hi', 'She nods.');
    await change(view.client, host, values => { values['writing.ignore'] = ['a chill ran down']; values['seeds.enabled'] = false; });
    const other = await table.view(host.newChat());
    await change(other.client, host, values => { values['seeds.enabled'] = true; });
    const made = host.branch(chat, host.last(chat).id); await host.settle(50);
    view.dispose(); other.dispose();
    await table.restart();
    const file = [...host.files.keys()].find(name => name.includes('workspaces/') && name.includes(made))!;
    host.files.set(file, '{ damaged');
    const branch = await table.view(made), scope = branch.core.currentScope()!;
    expect(branch.core.rawStorage.getItem(scope)).toBe('{ damaged');
    const start = branch.core.freshState(scope, false), { values } = JSON.parse(start);
    expect([values['writing.ignore'], values['seeds.enabled']]).toEqual([['a chill ran down'], false]);
    // Nothing is written over the damaged file until the person starts over, and then it is set aside.
    expect(host.files.get(file)).toBe('{ damaged');
    branch.core.storage.setItem(scope, start); await host.settle(50);
    expect(saved(table, 'damaged').map(name => host.files.get(name))).toEqual(['{ damaged']);
    expect(JSON.parse(host.files.get(file)!).value).toContain('a chill ran down');
    branch.dispose();
  });

  test('one file per workspace, with names any file system takes', async () => {
    const table = new Table(), { host } = table, chat = host.newChat();
    await table.play(chat, 'One.', 'A.');
    expect(saved(table, 'workspaces')).toEqual([`u1/workspaces/character-mira/${chat}/persona-u1.json`]);
    expect([...host.files.keys()].every(name => /^[\w./-]+$/.test(name) && !name.endsWith('.new'))).toBe(true);
    const odd = 'CON'; host.characters.set(odd, { id: odd, name: 'Con', world_book_ids: [], extensions: {} });
    const other = host.newChat('u1', { character: odd });
    await table.play(other, 'One.', 'A.');
    expect(saved(table, other)).toHaveLength(1);
    expect(saved(table, other)[0]).toMatch(/character-x[0-9a-f]{16}3\//);
  });

  test('a chat keeps the settings it is played with, from its first reply', async () => {
    const table = new Table(), { host } = table, first = host.newChat(), second = host.newChat(), view = await table.view(first);
    await change(view.client, host, values => { values['notebook.maxTruths'] = 2; });
    expect(saved(table, second)).toEqual([]);
    await table.play(second, 'One.', 'A.');
    expect(saved(table, second)).toHaveLength(1);
    await change(view.client, host, values => { values['notebook.maxTruths'] = 5; });
    expect((await table.view(second)).core.values()!['notebook.maxTruths']).toBe(2);
    expect((await table.view(host.newChat())).core.values()!['notebook.maxTruths']).toBe(5);
    // Not with another preset.
    host.set('u1', 'activeLoomPresetId', 'p-other');
    const third = host.newChat(); await table.play(third, 'One.', 'A.');
    expect(saved(table, third)).toEqual([]);
  });

  test('a workspace that is open while its first reply comes goes on saving', async () => {
    const table = new Table(), { host } = table, chat = host.newChat(), view = await table.view(chat), scope = view.core.workspaceScope()!;
    const shown = view.core.storage.getItem(scope);
    await table.play(chat, 'One.', 'A.');
    expect(saved(table, chat)).toHaveLength(1);
    // What openWorkspace compares before every save (host-state.js).
    expect(view.core.storage.getItem(scope)).toBe(shown);
  });

  test('a file that cannot be read is kept, and nothing is tracked or saved over it', async () => {
    const table = new Table(), { host } = table, chat = host.newChat();
    await table.play(chat, 'One.', `A.${scene('North Gate')}`);
    const [name] = saved(table, 'workspaces');
    await table.restart();
    host.files.set(name!, 'half a fi');
    const { told } = await table.play(chat, 'Two.', `B.${scene('Salt Harbor')}`);
    expect(told).toBe('');
    expect(host.files.get(name!)).toBe('half a fi');
    const view = await table.view(chat);
    expect(view.core.values()).toBeNull();
    expect(view.core.rawStorage.getItem(view.core.currentScope()!)).toBe('half a fi');
    // The person starts over: the file is set aside, not lost.
    view.core.storage.setItem(view.core.currentScope()!, view.core.freshState(null)); await host.settle();
    expect(saved(table, 'damaged').map(file => host.files.get(file))).toEqual(['half a fi']);
    expect(JSON.parse(host.files.get(name!)!).v).toBe(1);
    expect(await table.peek(chat)).toContain('Salt Harbor');
  });

  test('a disk that fails for a while loses nothing', async () => {
    const table = new Table(), { host } = table, chat = host.newChat(), view = await table.view(chat);
    host.fullDisk = true;
    await change(view.client, host, values => { values['world.currencies'] = ['royal coin']; });
    expect(saved(table, chat)).toEqual([]);
    host.fullDisk = false;
    await host.settle(400);
    expect(host.files.get(saved(table, chat)[0]!)).toContain('royal coin');
  });

  test('a write that was cut short leaves the last one whole', async () => {
    const table = new Table(), { host } = table, chat = host.newChat(), view = await table.view(chat);
    await change(view.client, host, values => { values['world.currencies'] = ['royal coin']; });
    const [name] = saved(table, chat);
    await table.restart();
    host.files.set(`${name}.new`, '{"v":1,"key"');
    expect((await table.view(chat)).core.values()!['world.currencies']).toEqual(['royal coin']);
  });

  test('deleted chats and characters take their workspaces along', async () => {
    const table = new Table(), { host } = table, one = host.newChat(), two = host.newChat(), three = host.newChat('u1', { character: 'tomas' });
    for (const chat of [one, two, three]) await table.play(chat, 'One.', 'A.');
    host.deleteChat(one); await host.settle();
    expect(saved(table, 'workspaces')).toHaveLength(2); expect(saved(table, one)).toEqual([]);
    host.deleteCharacter('mira'); await host.settle();
    expect(saved(table, 'workspaces')).toEqual([`u1/workspaces/character-tomas/${three}/persona-u1.json`]);
  });
});

describe('users and pages', () => {
  test('two users share nothing', async () => {
    const table = new Table(), { host } = table, mine = host.newChat('u1'), theirs = host.newChat('u2'), a = await table.view(mine, 'u1'), b = await table.view(theirs, 'u2');
    await Promise.all([table.play(mine, 'One.', `A.${scene('North Gate')}`), table.play(theirs, 'Uno.', `B.${scene('Salt Harbor')}`)]);
    await change(a.client, host, values => { values['seeds.enabled'] = false; values['world.currencies'] = ['royal coin']; });
    a.core.setDock({ on: true }); await host.settle();
    expect(place(a)).toBe('North Gate'); expect(place(b)).toBe('Salt Harbor');
    expect(b.core.values()!['seeds.enabled']).toBe(true); expect(b.core.dock().on).toBe(false);
    expect(JSON.stringify(b.page.seen)).not.toContain('North Gate'); expect(JSON.stringify(b.page.seen)).not.toContain('royal coin'); expect(JSON.stringify(b.page.seen)).not.toMatch(/(?<![a-z0-9])u1(?![a-z0-9])/); // not a random id with these letters in it
    expect([...host.files.keys()].filter(name => name.startsWith('u2/')).map(name => host.files.get(name)).join()).not.toContain('royal coin');
    // A chat of somebody else's stays closed, whoever asks for it.
    const nosy = await table.view(mine, 'u2');
    expect(nosy.core.snapshot.context.chatId).toBeNull();
    expect(JSON.stringify(nosy.page.seen)).not.toContain('North Gate');
  });

  test('two pages with different chats each hear of their own', async () => {
    const table = new Table(), { host } = table, one = host.newChat(), two = host.newChat(), a = await table.view(one), b = await table.view(two);
    await table.play(one, 'One.', `A.${scene('North Gate')}`);
    expect(place(a)).toBe('North Gate'); expect(b.core.snapshot.messages).toHaveLength(1);
    await change(a.client, host, values => { values['world.currencies'] = ['royal coin']; });
    expect(JSON.stringify(b.page.seen)).not.toContain('royal coin');
    b.page.open(one); await host.settle(60);
    expect(place(b)).toBe('North Gate'); expect(b.core.values()!['world.currencies']).toEqual(['royal coin']);
  });

  test('of two pages that save the same chat the second one hears that it was late', async () => {
    const table = new Table(), { host } = table, chat = host.newChat(), a = await table.view(chat), b = await table.view(chat), scope = a.core.currentScope()!;
    const with_ = (core: any, coin: string) => { const state = JSON.parse(core.storage.getItem(scope)); state.values['world.currencies'] = [coin]; return JSON.stringify(state); };
    a.core.storage.setItem(scope, with_(a.core, 'royal coin'));
    b.core.storage.setItem(scope, with_(b.core, 'credit'));
    b.core.storage.setItem(scope, with_(b.core, 'credit note')); // before the answer
    expect(b.core.values()!['world.currencies']).toEqual(['credit note']);
    await host.settle();
    expect(a.core.values()!['world.currencies']).toEqual(['royal coin']); expect(b.core.values()!['world.currencies']).toEqual(['royal coin']);
    const conflicts = b.page.seen.filter((message: BackendMessage) => message.type === 'rw:store-conflict');
    expect(conflicts.length).toBeGreaterThan(0); expect(conflicts[0].origin).toBe(b.client.clientId);
    expect(a.page.seen.filter((message: BackendMessage) => message.type === 'rw:store-conflict')).toEqual([]);
    expect(host.files.get(saved(table, chat)[0]!)).toContain('royal coin');
    // From here on it can save again, several times in a row and without waiting.
    for (const coin of ['x', 'y', 'z']) b.core.storage.setItem(scope, with_(b.core, coin));
    await host.settle();
    expect(a.core.values()!['world.currencies']).toEqual(['z']);
    expect(a.core.rawStorage.getItem(scope)).toBe(b.core.rawStorage.getItem(scope));
  });

  test('one set of settings reaches every chat, and each gets its own back', async () => {
    const table = new Table(), { host } = table, one = host.newChat(), two = host.newChat(), a = await table.view(one), b = await table.view(two);
    await change(a.client, host, values => { values['story.language'] = 'German'; });
    await change(b.client, host, values => { values['story.language'] = 'Polish'; });
    expect(b.core.setSharing(true, b.core.workspaceScope()!)).toBe(true); await host.settle();
    expect(a.core.sharing()).toBe(true); expect(a.core.values()!['story.language']).toBe('Polish');
    expect((await table.play(one, 'One.', 'A.')).prompt.some((item: any) => /IN POLISH ONLY/.test(item.content))).toBe(true);
    b.core.setSharing(false, b.core.workspaceScope()!); await host.settle();
    expect(a.core.values()!['story.language']).toBe('German'); expect(b.core.values()!['story.language']).toBe('Polish');
  });

  test('a setting changed in another chat reaches neither the open page on an unsaved chat nor its prompt', async () => {
    const { table, one, a, before } = await twoUnsaved();
    expect(seeds(a.core)).toBe(before);
    expect(seeds(backendCore(table, one))).toBe(before);
  });

  test('a second page on an unsaved chat, and a page that asks again, agree with the backend', async () => {
    const { table, host, one, a } = await twoUnsaved();
    const c = await table.view(one);
    a.page.reconnect(); await host.settle(120);
    expect([seeds(a.core), seeds(c.core)]).toEqual([seeds(backendCore(table, one)), seeds(backendCore(table, one))]);
  });

  test('moving the dock does not change what an unsaved chat runs on', async () => {
    const { table, host, one, a, before } = await twoUnsaved();
    a.core.setDock({ on: true }); await host.settle();
    expect([seeds(a.core), seeds(backendCore(table, one))]).toEqual([before, before]);
  });

  test('opening the workspace of an unsaved chat takes the settings of now, on the page and in the prompt', async () => {
    const { table, host, one, a, before } = await twoUnsaved();
    openWorkspace(a, one); await host.settle(60);
    expect([seeds(a.core), seeds(backendCore(table, one))]).toEqual([!before, !before]);
  });

  for (const [order, say] of [['before', [openWorkspace, askAgain]], ['after', [askAgain, openWorkspace]]] as const) {
    test(`the workspace opening ${order} the page’s own question: both are answered`, async () => {
      const { table, host, one, a, before } = await twoUnsaved(), got = snapshots(a);
      for (const send of say) send(a, one);
      await host.settle(60);
      expect(got).toHaveLength(2);
      expect(got.filter(message => message.ask === 'open').map(startsFrom)).toEqual([!before]);
      expect([seeds(a.core), seeds(backendCore(table, one))]).toEqual([!before, !before]);
    });

    test(`the same, ${order}, when the backend was restarted and does not know the page`, async () => {
      const { table, host, one, a, before } = await twoUnsaved();
      await table.restart();
      const got = snapshots(a);
      for (const send of say) send(a, one);
      await host.settle(120);
      // The page asks once more by itself, as the extension says that it runs again.
      expect(got.filter(message => message.ask === 'open' || message.ask?.startsWith('own-'))).toHaveLength(2);
      expect(got.filter(message => message.ask === 'open').map(startsFrom)).toEqual([!before]);
    });
  }

  test('the workspace’s question said again gets the same text, another window’s the settings of now', async () => {
    const { table, host, one, a, before } = await twoUnsaved(), got = snapshots(a);
    openWorkspace(a, one); await host.settle(60);
    const b = await table.view(host.newChat());
    await change(b.client, host, values => { values['seeds.enabled'] = before; });
    openWorkspace(a, one); await host.settle(60);
    expect(got.filter(message => message.ask === 'open').map(startsFrom)).toEqual([!before, !before]);
    openWorkspace(a, one, 'next'); await host.settle(60);
    expect(got.filter(message => message.ask === 'next').map(startsFrom)).toEqual([before]);
  });

  test('the answer to the workspace’s question is not replaced on its way by a later snapshot', async () => {
    const table = new Table(), { host } = table, chat = host.newChat('u1', { greeting: 'long '.repeat(150_000) }), view = await table.view(chat);
    await host.settle(100);
    const got = snapshots(view);
    openWorkspace(view, chat); askAgain(view, chat);
    await host.settle(300);
    expect(got.filter(message => message.ask === 'open')).toHaveLength(1);
    expect(got).toHaveLength(2);
  });

  test('a page whose connection was lost keeps what its unsaved chat runs on', async () => {
    const { table, host, one, a, before } = await twoUnsaved();
    a.page.lose(); await host.settle();
    a.page.reconnect(); await host.settle(120);
    expect([seeds(a.core), seeds(backendCore(table, one))]).toEqual([before, before]);
  });

  test('a page loaded anew takes the settings of now, and so does one that was on another chat meanwhile', async () => {
    const { table, host, one, a, before } = await twoUnsaved();
    a.page.open(host.newChat()); await host.settle(60);
    a.page.lose(); await host.settle();
    a.page.open(one); a.page.reconnect(); await host.settle(120);
    expect([seeds(a.core), seeds(backendCore(table, one))]).toEqual([!before, !before]);

    const other = await twoUnsaved();
    other.a.dispose(); await other.host.settle();
    const loaded = await other.table.view(other.one);
    expect([seeds(loaded.core), seeds(backendCore(other.table, other.one))]).toEqual([!other.before, !other.before]);
  });

  /** As twoUnsaved, with a second page on the first chat from before the change. */
  async function sharedUnsaved() {
    const table = new Table(), { host } = table, one = host.newChat(), a = await table.view(one), c = await table.view(one), b = await table.view(host.newChat());
    const before = seeds(a.core);
    await change(b.client, host, values => { values['seeds.enabled'] = !before; });
    return { table, host, one, a, c, before };
  }

  test('the workspace opening on one of two pages on an unsaved chat gives both, and the backend, the settings of now', async () => {
    const { table, host, one, a, c, before } = await sharedUnsaved();
    expect([seeds(a.core), seeds(c.core)]).toEqual([before, before]);
    openWorkspace(a, one); await host.settle(60);
    expect([seeds(a.core), seeds(c.core), seeds(backendCore(table, one))]).toEqual([!before, !before, !before]);
  });

  test('so does a second page that opens the chat', async () => {
    const { table, one, a, before } = await twoUnsaved();
    const c = await table.view(one);
    expect([seeds(c.core), seeds(a.core), seeds(backendCore(table, one))]).toEqual([!before, !before, !before]);
  });

  test('the other page hears nothing when what the chat runs on stays the same', async () => {
    const table = new Table(), { host } = table, one = host.newChat(), a = await table.view(one), c = await table.view(one), got = snapshots(c);
    openWorkspace(a, one); await host.settle(60);
    const third = await table.view(one); await host.settle(60);
    expect(got).toEqual([]);
    third.dispose();
  });

  test('one set of settings for every chat, switched on, reaches an open unsaved chat', async () => {
    const { table, host, one, a, b, before } = await twoUnsaved();
    expect(b.core.setSharing(true, b.core.workspaceScope()!)).toBe(true); await host.settle();
    expect([seeds(a.core), seeds(backendCore(table, one))]).toEqual([!before, !before]);
  });

  test('a chat that is opened again takes the settings of now', async () => {
    const { table, host, one, a, before } = await twoUnsaved();
    a.page.open(host.newChat()); await host.settle(60);
    a.page.open(one); await host.settle(60);
    expect([seeds(a.core), seeds(backendCore(table, one))]).toEqual([!before, !before]);
  });

  test('without a chat a page shows the settings new chats start from', async () => {
    const table = new Table(), { host } = table, view = await table.view(null);
    expect(view.core.currentScope()).toBeNull(); expect(view.core.values()).toBeNull();
    expect(view.core.workspaceScope()).toContain('"home"');
    await change(view.client, host, values => { values['seeds.enabled'] = false; });
    expect(saved(table, 'workspaces')).toEqual([]);
    const chat = host.newChat();
    view.page.open(chat); await host.settle(60);
    expect(view.core.values()!['seeds.enabled']).toBe(false);
    view.page.open(null); await host.settle(60);
    expect(view.core.snapshot.messages).toEqual([]);
    expect(view.core.workspaceScope()).toContain('"home"');
  });

  test('another persona has another workspace', async () => {
    const table = new Table(), { host } = table, chat = host.newChat(), view = await table.view(chat), seen: string[] = [];
    host.personas.set('other', { id: 'other', user: 'u1', name: 'Rin', is_default: false });
    await change(view.client, host, values => { values['world.currencies'] = ['royal coin']; });
    view.client.onChange(what => seen.push(what));
    host.set('u1', 'activePersonaId', 'other'); await host.settle(400);
    expect(view.core.snapshot.context).toMatchObject({ personaId: 'other', userName: 'Rin' });
    expect(view.core.values()!['world.currencies']).toEqual([]);
    expect(seen).toContain('chat');
    host.set('u1', 'activePersonaId', 'persona-u1'); await host.settle(400);
    expect(view.core.values()!['world.currencies']).toEqual(['royal coin']);
  });

  test('a temporary chat has no workspace and stays as it is', async () => {
    const table = new Table(), { host } = table, chat = host.newChat('u1', { character: null, metadata: { temporary: true }, greeting: '' }), view = await table.view(chat);
    expect(view.core.workspaceScope()).toBeNull(); expect(view.core.values()).toBeNull();
    const text = `A.${scene('North Gate')}`, { told } = await table.play(chat, 'One.', text);
    expect(told).toBe(''); expect(saved(table, 'workspaces')).toEqual([]);
  });

  test('messages lost on the way are noticed', async () => {
    const table = new Table(), { host } = table, chat = host.newChat(), view = await table.view(chat);
    view.page.state.drop = 1;
    await table.play(chat, 'One.', `A.${scene('North Gate')}`); await host.settle(60);
    expect(place(view)).toBe('North Gate'); expect(view.core.snapshot.messages).toHaveLength(3);
    // Offline for a while, with something written meanwhile on both sides.
    view.page.lose(); await host.settle();
    await table.play(chat, 'Two.', `B.${scene('Salt Harbor')}`);
    const scope = view.core.currentScope()!, state = JSON.parse(view.core.storage.getItem(scope)!); state.values['world.currencies'] = ['royal coin'];
    view.core.storage.setItem(scope, JSON.stringify(state)); await host.settle();
    view.page.reconnect(); await host.settle(80);
    expect(place(view)).toBe('Salt Harbor');
    expect(view.core.values()!['world.currencies']).toEqual(['royal coin']);
    expect(host.files.get(saved(table, chat)[0]!)).toContain('royal coin');
  });

  test('messages keep their object while nothing about them changes', async () => {
    const table = new Table(), { host } = table, chat = host.newChat(), view = await table.view(chat);
    await table.play(chat, 'One.', `A.${scene('North Gate')}`);
    const before = [...view.core.snapshot.messages], live = view.core.getContext().chat, mirror = table.backend.users.get('u1')!.loadedChat(chat)!.mirror, objects = [...mirror.chat];
    await table.play(chat, 'Two.', 'B.');
    expect(view.core.getContext().chat).toBe(live);
    before.forEach((message, index) => expect(view.core.snapshot.messages[index]).toBe(message));
    objects.forEach((message, index) => expect(mirror.chat[index]).toBe(message));
    expect(live.every((message: any) => !('swipes' in message))).toBe(true);
  });

  test('the text a page builds for an unsaved chat is the one the backend builds', async () => {
    const table = new Table(), { host } = table, chat = host.newChat(), view = await table.view(chat), session = table.backend.users.get('u1')!.loadedChat(chat)!;
    expect(view.core.storage.getItem(view.core.currentScope()!)).toBe(session.core.storage.getItem(session.core.currentScope()!));
    expect(() => normalizeState(JSON.parse(view.core.storage.getItem(view.core.currentScope()!)!), { strict: true, nativeMode: true })).not.toThrow();
  });

  test('a view needs nothing but messages: it also runs in a sandboxed frame', async () => {
    const table = new Table(), { host } = table, chat = host.newChat(), view = await table.view(chat), sent: FrontendMessage[] = [];
    const names = ['localStorage', 'sessionStorage', 'fetch', 'document', 'indexedDB'] as const, kept = names.map(name => Object.getOwnPropertyDescriptor(globalThis, name));
    for (const name of names) Object.defineProperty(globalThis, name, { configurable: true, get() { throw new Error(`used ${name}`); } });
    try {
      const frame = createViewCore(structuredClone(view.core.snapshot), { clientId: 'frame', send: message => sent.push(message) });
      for (const [name, service] of Object.entries(frame.services)) if (typeof service.read === 'function' && name !== 'story') service.read();
      frame.refresh();
      const scope = frame.workspaceScope()!;
      frame.storage.setItem(scope, frame.freshState(scope, true).replace('"seeds.enabled":true', '"seeds.enabled":false'));
      expect(sent.map(message => message.type)).toEqual(['rw:store-set', 'rw:store-set']);
      frame.dispose();
    } finally { names.forEach((name, index) => { if (kept[index]) Object.defineProperty(globalThis, name, kept[index]!); else delete (globalThis as any)[name]; }); }
    // Through the page to the backend, and back to both.
    for (const message of sent) view.client.send(message); await host.settle();
    expect(view.core.values()!['seeds.enabled']).toBe(false);
  });
});

describe('what only the backend can do', () => {
  test('the pages that show a chat hear of a tracker’s news', async () => {
    const { host, chat, view } = await reported(1);
    // The digests are worked out beside everything else.
    await host.settle(100);
    const news = view.page.seen.filter((message: any) => message.type === 'rw:updated');
    expect(news.length).toBeGreaterThan(0);
    expect(news.every((message: any) => message.chatId === chat)).toBe(true);
    view.dispose(); await host.settle();
  });

  test('the view of the workspace says when a requested report can be shown', async () => {
    const { host, view } = await reported(1);
    await host.settle(20);
    let updates = 0;
    const frame = createViewCore(structuredClone(view.core.snapshot), { clientId: 'frame', send() {}, onUpdate: () => { updates++; } });
    const reports = () => frame.services.story.read(frame.getContext().chat, frame.services.requests.receiptFor).reports.length;
    expect(reports()).toBe(0); // the first look only works out the digests, as upstream
    await new Promise(resolve => setTimeout(resolve, 100));
    expect(reports()).toBe(1); // it is there...
    // ...and the page was told to draw again: once, or once for each of the two messages when the second digest takes longer than
    // upstream's timer waits (story-runtime-requests.js, receiptFor).
    expect([1, 2]).toContain(updates);
    frame.dispose(); view.dispose();
  });

  test('a requested update is asked for once, and its receipt outlives a restart', async () => {
    const table = new Table(), { host } = table, chat = host.newChat(), view = await table.view(chat);
    expect(await view.client.call('requestStoryUpdate', 'body')).toBe(false); // Body State tracks by itself
    await change(view.client, host, values => { values['bodyState.tracking'] = false; });
    expect(await view.client.call('requestStoryUpdate', 'body')).toBe(true);
    host.say(chat, 'I look at my hands.');
    const { prompt } = await host.generate(chat, 'normal', { answer: report }); await host.settle(20);
    const id = requested(prompt.map((item: any) => item.content).join('\n'));
    expect(id).toHaveLength(32);
    const reports = (of: { core: any }) => of.core.services.story.read(of.core.getContext().chat, of.core.services.requests.receiptFor).reports.map((row: any) => [row.field, row.value, row.sourceId]);
    // Upstream works out the digests first, so the first look finds nothing yet.
    const look = async (of: { core: any }) => { reports(of); await host.settle(20); return reports(of); };
    expect(await look(view)).toEqual([['left hand', 'bruised', id]]);
    expect((await table.play(chat, 'Again.', 'B.')).prompt.map((item: any) => item.content).join('\n')).not.toContain('One-turn optional');
    await table.restart();
    expect(await look(await table.view(chat))).toEqual([['left hand', 'bruised', id]]);
    expect(saved(table, 'receipts')).toHaveLength(1);
    host.deleteChat(chat); await host.settle();
    expect(saved(table, 'receipts')).toEqual([]);
  });

  test('the lore a chat is reading', async () => {
    const table = new Table(), { host } = table, chat = host.newChat('u1', { metadata: { chat_world_book_ids: ['b-chat'] } }), view = await table.view(chat);
    const entry = (uid: string, key: string[], more = {}) => ({ id: uid, uid, key, keysecondary: [], content: `About ${uid}.`, comment: '', constant: false, disabled: false, ...more });
    host.books.set('b-chat', { id: 'b-chat', name: 'Archive', entries: [entry('1', ['lantern']), entry('2', ['dragon']), entry('3', ['x'], { constant: true }), entry('4', ['lantern'], { disabled: true })] });
    host.books.set('b-char', { id: 'b-char', name: 'Mira', entries: Array.from({ length: 450 }, (_, n) => entry(`c${n}`, [n === 449 ? 'lantern' : 'never'])) });
    host.books.set('b-me', { id: 'b-me', name: 'Ari', entries: [entry('5', ['unsaid'])] });
    host.books.set('b-all', { id: 'b-all', name: 'World', entries: [entry('6', ['LANTERN'])] });
    host.characters.get('mira').world_book_ids = ['b-char', 'b-chat']; host.personas.get('persona-u1').attached_world_book_id = 'b-me'; host.settings.set('u1 globalWorldBooks', ['b-all', 'b-char']);
    await table.play(chat, 'I light the Lantern.', 'A.');
    const { books } = await view.client.call('readActiveLore') as any;
    expect(books.map((book: any) => [book.scope, book.name, book.entries.map((item: any) => item.id)])).toEqual([
      ['persona', 'Ari (Lumiverse, persona)', ['uid-5']], ['chat', 'Archive (Lumiverse, chat)', ['uid-1', 'uid-3']], ['character', 'Mira (Lumiverse, character)', ['uid-c449']], ['global', 'World (Lumiverse, global)', ['uid-6']]]);
  });

  test('Planted Seeds is given the next canon events of the arc, from the lorebooks of the chat', async () => {
    const table = new Table(), { host } = table, chat = host.newChat('u1', { metadata: { chat_world_book_ids: ['b-chat'] } });
    const arc = (day: number, name = 'Village') => [1, 2, 3].map(n => `${n}. **The ${name} Errand ${n} (Day ${day + n}, 10:00):** Rem goes to the well.`).join('\n');
    const entry = (id: string, content: string, more = {}) => ({ id, uid: id, key: ['Arc 2'], keysecondary: [], content, comment: 'Arc 2: The Mansion', constant: false, disabled: false, use_regex: false, case_sensitive: false, ...more });
    const set = (id: string, entries: any[]) => host.books.set(id, { id, name: 'Canon', entries });
    // Off, and behind more entries than one page of the list holds.
    set('b-chat', [entry('off', arc(1, 'Hidden'), { disabled: true }), ...Array.from({ length: 230 }, (_, n) => entry(`f${n}`, 'Nothing.', { key: ['x'], comment: 'Notes' })), entry('arc', arc(3))]);
    const status = 'Day: 4 | Arc: Arc 2: The Mansion\nThe road is long.', next = async (of = chat) => (await table.peek(of)).split('\n').flatMap(line => /^- .* Errand \d(?=: Rem goes to the well\.$)/.exec(line)?.[0] ?? []);
    await table.play(chat, 'I walk.', status);
    expect(await next()).toEqual(['- Day 4, 10:00 · The Village Errand 1', '- Day 5, 10:00 · The Village Errand 2', '- Day 6, 10:00 · The Village Errand 3']);
    expect((await table.play(chat, 'On.', status)).told).toContain('The Village Errand 1');
    // Read once and kept, until Lumiverse says that it was changed.
    set('b-chat', [entry('arc', arc(3, 'River'))]);
    expect((await table.play(chat, 'On.', status)).told).toContain('The Village Errand 1');
    host.emit('WORLD_BOOK_ENTRY_CHANGED', { id: 'arc', worldBookId: 'b-chat', entry: {} }, 'u1'); await host.settle();
    expect((await table.play(chat, 'On.', status)).told).toContain('The River Errand 1');
    set('b-chat', [entry('arc', arc(3, 'Hill'))]);
    host.emit('WORLD_BOOK_LIBRARY_CHANGED', { reason: 'import', imported: 1 }, 'u1'); await host.settle();
    expect((await table.play(chat, 'On.', status)).told).toContain('The Hill Errand 1');
    host.books.delete('b-chat'); host.emit('WORLD_BOOK_DELETED', { id: 'b-chat' }, 'u1'); await host.settle();
    const without = (await table.play(chat, 'On.', status)).told;
    expect(without).toContain('<Planted_Seeds>'); expect(without).not.toContain('Errand');
    // A pattern goes by capitals only where its entry says so.
    host.settings.set('u1 globalWorldBooks', ['b-all']);
    set('b-all', [entry('arc', arc(3), { key: ['ARC \\d'], use_regex: true })]);
    expect(await next()).toHaveLength(3);
    set('b-all', [entry('arc', arc(3), { key: ['ARC \\d'], use_regex: true, case_sensitive: true })]);
    expect(await next()).toEqual([]);
    // Without the permission the story still has its seeds.
    set('b-all', [entry('arc', arc(3))]);
    expect(await next()).toHaveLength(3);
    host.permit('world_books', false); await host.settle(400);
    expect(await next()).toEqual([]);
    expect(await table.peek(chat)).toContain('Planted');
    expect(table.errors()).toEqual([]);
  });

  test('Fame & Infamy is told what the lorebooks of the chat say of an organization whose side is open', async () => {
    const table = new Table(), { host } = table, chat = host.newChat('u1', { metadata: { chat_world_book_ids: ['b-chat'] } }), view = await table.view(chat);
    const set = (id: string, content: string) => host.books.set(id, { id, name: id, entries: [{ id: `e-${id}`, uid: id, key: ['silver coin'], keysecondary: [], content, comment: 'Silver Coin', constant: false, disabled: false, use_regex: false, case_sensitive: false }] });
    const update = (lines: string) => hidden(['Fame_Update', lines]);
    const open = /Not said yet with Faction: Silver Coin guild(?: \(the lorebook: “([^”]+)”\))?/;
    set('b-chat', 'A crime ring of Port Vell.');
    await table.play(chat, 'It is done.', `Done.${update('Deed: Killed the witness | Among: Silver Coin guild | Seen as: admired | To the public: bad | Weight: major | Source: a lookout')}`);
    const next = async () => open.exec((await table.play(chat, 'On.', 'On.')).told)?.[1];
    expect(await next()).toBe('A crime ring of Port Vell.');
    // The page shows what a reply receives, and reads no lorebook itself.
    expect(await view.client.call('groupLore')).toEqual({ 'Silver Coin guild': 'A crime ring of Port Vell.' });
    set('b-chat', 'A guild of moneychangers.');
    host.emit('WORLD_BOOK_ENTRY_CHANGED', { id: 'e-b-chat', worldBookId: 'b-chat', entry: {} }, 'u1'); await host.settle();
    expect(await next()).toBe('A guild of moneychangers.');
    // The books of the character, and those that are on everywhere.
    host.chats.get(chat)!.metadata.chat_world_book_ids = [];
    set('b-char', 'Known to Mira.'); host.characters.get('mira').world_book_ids = ['b-char'];
    expect(await next()).toBe('Known to Mira.');
    host.characters.get('mira').world_book_ids = [];
    set('b-all', 'Known everywhere.'); host.settings.set('u1 globalWorldBooks', ['b-all']);
    expect(await next()).toBe('Known everywhere.');
    // Once the story has said it, nothing is asked any more.
    await table.play(chat, 'And?', `So.${update('Faction: Silver Coin guild | Side: criminal')}`);
    const { told } = await table.play(chat, 'On.', 'On.');
    expect(told).toContain('Silver Coin guild (faction, criminal)'); expect(told).not.toMatch(open);
    expect(await view.client.call('groupLore')).toEqual({});
    expect(table.errors()).toEqual([]);
  });

  test('lorebooks that may be read only later are read then, for Fame & Infamy too', async () => {
    const table = new Table(), { host } = table, chat = host.newChat('u1', { metadata: { chat_world_book_ids: ['b-chat'] } });
    host.books.set('b-chat', { id: 'b-chat', name: 'b-chat', entries: [{ id: 'e', uid: 'e', key: [], keysecondary: [], content: 'A crime ring of Port Vell.', comment: 'Silver Coin', constant: false, disabled: false, use_regex: false, case_sensitive: false }] });
    host.permit('world_books', false); await host.settle(400);
    await table.play(chat, 'It is done.', `Done.${hidden(['Fame_Update', 'Deed: Killed the witness | Among: Silver Coin guild | Seen as: admired | To the public: bad | Weight: major | Source: a lookout'])}`);
    const before = (await table.play(chat, 'On.', 'On.')).told;
    expect(before).toContain('Not said yet with Faction: Silver Coin guild'); expect(before).not.toContain('crime ring');
    host.permit('world_books', true); await host.settle(400);
    expect((await table.play(chat, 'On.', 'On.')).told).toContain('A crime ring of Port Vell.');
  });

  test('an extraordinary deed is stored in words that an older version can read, and comes back as what it is', async () => {
    const table = new Table(), { host } = table, chat = host.newChat(), view = await table.view(chat), deeds = (core: any) => core.values()['reputation.records'].map((item: any) => [item.significance, 'extraordinary' in item]);
    const reply = `She turns.${hidden(['Fame_Update', 'Deed: Slew the dragon | Among: Arlam villagers | Seen as: admired | To the public: good | Weight: legendary | Source: a shepherd'])}`;
    await table.play(chat, 'I strike.', reply);
    await change(view.client, host, values => { Object.assign(values, takenIn({ values, nativeMode: true, host: { reputation: view.core.services.fame.read() } })); });
    expect(deeds(view.core)).toEqual([['legendary', false]]);
    const file = [...host.files.keys()].find(name => name.includes('workspaces/') && name.includes(chat))!;
    expect(JSON.parse(JSON.parse(host.files.get(file)!).value).values['reputation.records'].map((item: any) => item.significance)).toEqual(['major']);
    view.dispose();
    await table.restart();
    const again = await table.view(chat);
    expect(deeds(again.core)).toEqual([['legendary', false]]);
    expect(host.last(chat).content).toBe(reply);
    again.dispose();
  });

  test('the preset: installing it, its state, and picking it', async () => {
    const table = new Table(), { host } = table, chat = host.newChat();
    host.presets.delete('p-ours'); host.set('u1', 'activeLoomPresetId', 'p-other');
    const view = await table.view(chat);
    expect(await view.client.call('releaseStatus')).toEqual({ state: 'not-selected' });
    expect(await view.client.call('presetEdited')).toBe(false);
    const added = await view.client.call('useRelease', {});
    expect(added.state).toBe('added'); expect(host.presets.get(added.presetId!).name).toBe(PRESET);
    host.set('u1', 'activeLoomPresetId', added.presetId); await host.settle(400);
    expect(view.core.snapshot.context).toMatchObject({ presetName: PRESET, presetActive: true });
    expect(await view.client.call('releaseStatus')).toEqual({ state: 'selected-awaiting-request' });
    await table.play(chat, 'One.', `A.${scene('North Gate')}`);
    expect(await view.client.call('releaseStatus')).toMatchObject({ state: 'incomplete' }); // this host leaves the sections out
    expect(await view.client.call('presetEdited')).toBe(false);
    // Edited, it still runs the trackers, and says so.
    const preset = host.presets.get(added.presetId!); preset.prompt_order[1].content = 'Changed.';
    host.emit('PRESET_CHANGED', { id: preset.id, preset }, 'u1'); await host.settle(350);
    expect(view.core.snapshot.context).toMatchObject({ presetName: PRESET, presetActive: true });
    expect(await view.client.call('presetEdited')).toBe(true);
    expect((await view.client.call('useRelease', { restore: true })).presetId).toBe(added.presetId);
    expect(await table.peek(chat)).toContain('North Gate');
  });

  test('calls that go wrong, and calls that are never answered', async () => {
    const table = new Table(), { host } = table, view = await table.view(host.newChat());
    await expect(view.client.call('nothing' as any)).rejects.toThrow('Unknown call');
    await expect(view.client.call('constructor' as any)).rejects.toThrow('Unknown call');
    const open = view.client.call('missingPermissions'); view.client.dispose();
    await expect(open).rejects.toThrow('closed');
    await expect(view.client.call('missingPermissions')).rejects.toThrow('closed');
  });

  test('nonsense from a page is dropped', async () => {
    const table = new Table(), { host } = table, chat = host.newChat(), view = await table.view(chat);
    for (const message of [null, 5, {}, { type: 'rw:x' }, { type: 'rw:store-set' }, { type: 'rw:store-set', key: 'other', value: 'x' }, { type: 'rw:store-set', key: 'radiance-within:x', value: 5 }, { type: 'rw:settings-patch' }, { type: 'rw:settings-patch', patch: JSON.parse('{"__proto__":{"a":1}}') }, { type: 'rw:call' }]) view.page.ctx.sendToBackend(message);
    await host.settle();
    expect(({} as any).a).toBeUndefined();
    expect((await table.play(chat, 'One.', 'A.')).told).toContain('<World_State>');
    expect([...host.files.keys()].some(name => name.includes('other/') && host.files.get(name)!.includes('"key":"other"'))).toBe(false);
  });

  test('preferences are the account’s', async () => {
    const table = new Table(), { host } = table, view = await table.view(host.newChat());
    await change(view.client, host, values => { values['seeds.enabled'] = false; });
    const key = preferencesKey('u1');
    expect(JSON.parse(view.core.rawStorage.getItem(key)!)['seeds.enabled']).toBe(false);
    await table.restart();
    expect((await table.view(host.newChat())).core.values()!['seeds.enabled']).toBe(false);
  });
});
