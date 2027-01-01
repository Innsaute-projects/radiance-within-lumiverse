// The Building Layout's rooms (upstream native-rooms.js): what the core has to do for them. The rules of the
// instruction and of the records are upstream's and tested there (dev/host-tests/rooms.test.mjs).
import { expect, test } from 'bun:test';
import { FIND } from '../../src/backend/memory-script';
import { Table, change, hidden, world } from './harness';

const HERE = 'common room, ground floor, The Copper Kettle, Harrow';
const ROOM = (state: string, ...more: string[]) => ['Room: common room, The Copper Kettle', 'Size: 7 x 5 m', `State: ${state}`, 'Story: The sailors drink here', 'Item: long table | center | 3 x 1 m', ...more].join('\n');
const reply = (text: string, lines: string) => `${text}${hidden(['World_Update', `Loc: ${HERE}`], ['Room_Update', lines])}`;
const rooms = (told: any[]) => told.filter(item => item.role === 'system' && !item.__isChatHistory).map(item => item.content).join('\n');

async function table() {
  const table = new Table(), chat = table.host.newChat(), view = await table.view(chat);
  return { table, host: table.host, chat, view };
}

test('a story reply is asked to describe the room, and later shown it; the reply itself stays as it was written', async () => {
  const { table: t, host, chat } = await table();
  await t.play(chat, 'I go in.', `Warm.${world(`Loc: ${HERE}`)}`);
  const asked = await t.play(chat, 'I sit.', reply('The fire is low.', ROOM('the hearth fire is low')));
  expect(rooms(asked.prompt)).toContain('has no record yet');
  expect(host.last(chat).content).toBe(reply('The fire is low.', ROOM('the hearth fire is low')));
  expect(host.updates).toBe(0);

  const shown = await t.play(chat, 'I look around.', 'Smoke.');
  expect(rooms(shown.prompt)).toContain('the hearth fire is low');
  expect(rooms(shown.prompt)).toContain('Keep the story true to the room above');
  // Neither the block nor what only it said is in the history the model gets.
  const history = JSON.stringify(shown.prompt.filter((item: any) => item.__isChatHistory));
  expect(history).not.toContain('Room_Update');
  expect(history).not.toContain('sailors');
  expect(t.errors()).toEqual([]);
});

test('a reply that is replaced does not count, one that is gone on with does, and so does a preview', async () => {
  const { table: t, chat } = await table();
  await t.play(chat, 'I go in.', reply('Warm.', ROOM('the shutters are closed')));
  await t.play(chat, 'I sit.', reply('Cold.', 'Room: common room, The Copper Kettle\nState: a window is broken'));
  expect(await t.peek(chat)).toContain('a window is broken');
  for (const type of ['swipe', 'regenerate'] as const) {
    const redone = await t.redo(chat, type, reply(type, `Room: common room, The Copper Kettle\nState: ${type} was here`));
    expect(rooms(redone.prompt)).toContain('the shutters are closed');
    expect(rooms(redone.prompt)).not.toMatch(/window is broken|was here/);
  }
  const more = await t.redo(chat, 'continue', ' And on.');
  expect(rooms(more.prompt)).toContain('regenerate was here');
});

test('none while the Building Layout, the World State or its Location is off', async () => {
  const { table: t, host, chat, view } = await table();
  await t.play(chat, 'I go in.', reply('Warm.', ROOM('the hearth fire is low')));
  expect(await t.peek(chat)).toContain('[ROOMS:');
  for (const [off, back] of [
    [{ 'layout.enabled': false }, { 'layout.enabled': true }],
    [{ 'world.tracking': false }, { 'world.tracking': true }],
    [{ 'world.off': ['location'] }, { 'world.off': [] }],
  ] as const) {
    await change(view.client, host, values => { Object.assign(values, off); });
    const told = await t.peek(chat);
    expect([off, told.includes('[ROOMS:'), told.includes('hearth fire')]).toEqual([off, false, false]);
    await change(view.client, host, values => { Object.assign(values, back); });
    expect(await t.peek(chat)).toContain('[ROOMS:');
  }
});

// A model sometimes gives its update the name of the record it was shown.
test('an update under the record’s name is read, and kept out of the history', async () => {
  const { table: t, chat } = await table();
  await t.play(chat, 'I go in.', `Warm.${hidden(['World_Update', `Loc: ${HERE}`], ['Current_Room', ROOM('the hearth fire is low')])}`);
  const next = await t.play(chat, 'I sit.', 'Smoke.');
  expect(rooms(next.prompt)).toContain('the hearth fire is low');
  expect(JSON.stringify(next.prompt.filter((item: any) => item.__isChatHistory))).not.toContain('Current_Room');
});

// Lumiverse's long-term memory copies the stored replies: a block goes from that copy with its comment, and without one.
test('the memory script takes a room’s block out, in a comment or not', () => {
  for (const blocks of [hidden(['Room_Update', ROOM('Zorblax was here')]), `\n<Room_Update>\n${ROOM('Zorblax was here')}\n</Room_Update>`])
    expect(`She smiles.${blocks}`.replace(new RegExp(FIND, 'gi'), '').trim()).toBe('She smiles.');
});
