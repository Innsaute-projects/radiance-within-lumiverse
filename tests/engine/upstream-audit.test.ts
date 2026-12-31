// Small things upstream does that are easy to lose: each of these was missing or different in the port once.
import { describe, expect, test } from 'bun:test';
import { Table } from './harness';
import { PRESET } from './fake-spindle';

const session = (table: Table, chat: string) => table.backend.users.get('u1')!.loadedChat(chat)!;

test('nothing in the extension can write to a chat', async () => {
  const files = [...new Bun.Glob('**/*.ts').scanSync(`${import.meta.dir}/../../src`)];
  expect(files.length).toBeGreaterThan(20);
  for (const file of files) {
    const text = await Bun.file(`${import.meta.dir}/../../src/${file}`).text();
    for (const [, call] of text.matchAll(/spindle\.chats?\.(\w+)/g)) expect(['get', 'getMessages'], file).toContain(call!);
    expect(text, file).not.toMatch(/\{[^{}]*\bchats?\b[^{}]*\}\s*=\s*(?:this\.)?spindle\b/); // nor by way of a short name
    expect(text, file).not.toMatch(/from '[^']*vault'/);
  }
});

describe('as upstream', () => {
  test('the trackers go by the name of the preset: a renamed copy is somebody\'s own', async () => {
    const table = new Table(), { host } = table, chat = host.newChat(), view = await table.view(chat);
    Object.assign(host.presets.get('p-ours'), { name: 'My own', metadata: { radiance_within: { release: PRESET } } });
    host.emit('PRESET_CHANGED', { id: 'p-ours' }, 'u1'); await host.settle(350);
    expect(view.core.snapshot.context.presetActive).toBe(false);
    expect((await table.play(chat, 'One.', 'A.')).told).toBe('');
  });

  test('an edited preset is spoken of once, until a page is loaded again', async () => {
    const table = new Table(), { host } = table, chat = host.newChat(), view = await table.view(chat), edited = () => host.toasts.filter(text => text.includes('has been edited')).length;
    await table.play(chat, 'One.', 'A.'); await table.play(chat, 'Two.', 'B.'); await table.peek(chat);
    expect(edited()).toBe(1);
    view.page.close(); await table.view(chat); await table.play(chat, 'Three.', 'C.');
    expect(edited()).toBe(2);
  });

  test('a request without the preset\'s sections is reported, and the status says so', async () => {
    const table = new Table(), { host } = table, chat = host.newChat(), view = await table.view(chat);
    expect(await view.client.call('releaseStatus')).toEqual({ state: 'selected-awaiting-request' });
    const { convertPreset, shippedPresets } = await import('../../src/backend/preset');
    Object.assign(host.presets.get('p-ours'), convertPreset(shippedPresets[PRESET], PRESET)); host.emit('PRESET_CHANGED', { id: 'p-ours' }, 'u1'); await host.settle(350);
    await table.play(chat, 'One.', 'A.'); // this host never puts them in
    expect(host.toasts.filter(text => text.includes('has been edited'))).toEqual([]);
    expect(host.toasts.at(-1)).toContain('missing, repeated, unexpected, or reordered release section');
    expect(await view.client.call('releaseStatus')).toMatchObject({ state: 'incomplete', ok: false });
  });

  test('the instruction is written before the message just sent is seen, and that one is back for the request', async () => {
    const table = new Table(), { host } = table, chat = host.newChat(); await table.view(chat);
    await table.play(chat, 'One.', 'A.');
    const { eventSource, eventTypes, chat: live } = session(table, chat).core.getContext(), seen: string[] = [];
    eventSource.makeFirst(eventTypes.GENERATION_STARTED, () => { seen.push(`start ${live.at(-1).mes}`); });
    eventSource.makeFirst(eventTypes.CHAT_COMPLETION_SETTINGS_READY, () => { seen.push(`request ${live.at(-1).mes}`); });
    await table.play(chat, 'Two.', 'B.');
    await table.redo(chat, 'swipe', 'C.'); // the reply being replaced stands last, empty
    host.remove(host.last(chat).id); await host.settle();
    await host.generate(chat, 'normal', { text: 'D.' }); await host.settle(); // no new message: it was there before
    expect(seen).toEqual(['start A.', 'request Two.', 'start ', 'request ', 'start Two.', 'request Two.']);
  });

  test('in a group the message just sent is not seen by the first who answers, only by the next, and no card\'s book counts as the open one', async () => {
    const table = new Table(), { host } = table, chat = host.newChat('u1', { metadata: { group: true, character_ids: ['mira', 'tomas'] } }), view = await table.view(chat);
    const { eventSource, eventTypes, chat: live } = session(table, chat).core.getContext(), seen: string[] = [];
    eventSource.makeFirst(eventTypes.GENERATION_STARTED, () => { seen.push(live.at(-1).mes); });
    host.say(chat, 'One.');
    for (const speaker of ['mira', 'tomas']) { await host.generate(chat, 'normal', { text: `${speaker} nods.`, speaker }); await host.settle(); }
    expect(seen).toEqual(['*Mira waves.* "Hello."', 'mira nods.']);
    host.books.set('b', { id: 'b', name: 'Mira', entries: [{ id: '1', uid: '1', key: ['one'], keysecondary: [], content: 'x', comment: '', constant: true, disabled: false }] });
    host.characters.get('mira').world_book_ids = ['b'];
    expect(await view.client.call('readActiveLore')).toEqual({ books: [] });
  });

  test('a pattern is no word: upstream does not look for one in the story', async () => {
    const table = new Table(), { host } = table, chat = host.newChat('u1', { metadata: { chat_world_book_ids: ['b'] } }), view = await table.view(chat);
    const entry = (uid: string, more: object) => ({ id: uid, uid, key: ['gate'], keysecondary: [], content: 'x', comment: '', constant: false, disabled: false, ...more });
    host.books.set('b', { id: 'b', name: 'Lore', entries: [entry('1', { use_regex: true }), entry('2', {})] });
    await table.play(chat, 'The gate.', 'A.');
    expect((await view.client.call('readActiveLore') as any).books[0].entries.map((item: any) => item.id)).toEqual(['uid-2']);
  });

  test('a page can show a notice', async () => {
    const table = new Table(), { host } = table, view = await table.view(host.newChat());
    expect(await view.client.call('toast', { kind: 'success', text: 'The preset is selected.' })).toBe(true);
    expect(await view.client.call('toast', { kind: 'warning', text: ' ' })).toBe(false);
    expect(host.toasts).toEqual(['success: The preset is selected.']);
  });

  test('every card of the library can be looked up', async () => {
    const table = new Table(), { host } = table, view = await table.view(host.newChat());
    for (let i = 0; i < 450; i++) host.characters.set(`c${i}`, { id: `c${i}`, name: `Card ${i}`, description: 'long' });
    const cards = await view.client.call('cards');
    expect(cards).toHaveLength(452); expect(cards.at(-1)).toEqual({ id: 'c449', name: 'Card 449' });
  });
});
