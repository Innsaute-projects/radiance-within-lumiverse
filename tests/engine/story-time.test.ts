// The original's 0.8.0 and 0.8.1 as the port hands it its chat: the date, time and season a reply shows its reader,
// what was set by hand, the rule that the roleplay comes first, and the Family Tree's question once a story month.
// The rules themselves are upstream's and tested there (dev/tests/roleplay-first, family-growth).
import { expect, test } from 'bun:test';
import { createBridge } from '../../src/workspace/bridge';
import { Table, change, hidden, world } from './harness';

const told = (prompt: any[]) => prompt.filter(item => item.role === 'system' && !item.__isChatHistory).map(item => item.content).join('\n');
const DAY = (date: string, clock: string) => world(`Date: ${date}\nClock: ${clock}\nLoc: Harrow`);
const header = (date: string, clock: string) => `${date} | ${clock} | Early summer | Red Lion inn\n\nShe waves.`;

async function table(options = {}) {
  const table = new Table(), chat = table.host.newChat('u1', options), view = await table.view(chat);
  return { table, host: table.host, chat, view };
}
const scene = (view: { core: any }) => view.core.services.worldState.view().view.scene;
const peek = async (t: Table, chat: string) => { const { prompt } = await t.host.generate(chat, 'normal', { dry: true }); await t.host.settle(); return told(prompt); };

test('the date and time a reply shows count, also without its hidden update or with one cut off', async () => {
  const { table: t, chat, view } = await table();
  await t.play(chat, 'I go in.', `Warm.${DAY('Monday, 1 May, Year 417', '14:00')}`);
  const forgot = header('Friday, 9 June, Year 417', '08:30');
  await t.play(chat, 'I sit.', forgot);
  expect(t.host.last(chat).content).toBe(forgot);
  expect(await peek(t, chat)).toContain('9 June, Year 417');
  expect(scene(view)).toMatchObject({ date: 'Friday, 9 June, Year 417', clock: '08:30' });
  await t.play(chat, 'I wait.', `${header('Saturday, 10 June, Year 417', '12:10')}\n\n<!--\n<World_Update>\nDate: Monday, 1 May, Year`);
  expect(await peek(t, chat)).toContain('10 June, Year 417');
  expect(scene(view)).toMatchObject({ date: 'Saturday, 10 June, Year 417', clock: '12:10' });
  // A swipe is told the story as it stood before the reply it replaces.
  const again = await t.redo(chat, 'swipe', 'Nothing said.');
  expect(told(again.prompt)).toContain('9 June, Year 417');
  expect(told(again.prompt)).not.toContain('10 June');
  expect(scene(view).date).toBe('Friday, 9 June, Year 417');
  expect(t.errors()).toEqual([]);
});

test('in a group the header a member’s reply shows counts over its own update', async () => {
  const { table: t, host, chat, view } = await table({ metadata: { group: true, character_ids: ['mira', 'tomas'] } });
  await host.generate(chat, 'normal', { text: `Warm.${DAY('Monday, 1 May, Year 417', '14:00')}`, speaker: 'mira' }); await host.settle();
  await host.generate(chat, 'normal', { text: `${header('Wednesday, 9 August, Year 417', '21:00')}${DAY('Monday, 1 May, Year 417', '14:00')}`, speaker: 'tomas' }); await host.settle();
  expect(await peek(t, chat)).toContain('9 August, Year 417');
  expect(scene(view)).toMatchObject({ date: 'Wednesday, 9 August, Year 417', clock: '21:00' });
});

test('every story prompt with trackers says that the roleplay comes first, and what was set by hand is newer than the chat', async () => {
  const { table: t, host, chat, view } = await table();
  await t.play(chat, 'I go in.', `Warm.${DAY('Monday, 1 May, Year 417', '14:00')}`);
  const before = await peek(t, chat);
  expect(before).toContain('[ROLEPLAY FIRST]');
  expect(before).not.toContain('It was saved after the chat’s last reply');
  // As the World State page saves: the values, and how many messages the chat had then.
  await change(view.client, host, values => { values['world.savedAt'] = view.core.getContext().chat.length; });
  expect(await peek(t, chat)).toContain('It was saved after the chat’s last reply');
  await t.play(chat, 'I sit.', 'Smoke.');
  expect(await peek(t, chat)).not.toContain('It was saved after the chat’s last reply');
});

test('a story month after the last look the Family Tree asks how its people grew, in two replies and not again', async () => {
  const { table: t, chat, view } = await table();
  const family = (lines: string) => hidden(['World_Update', 'Date: Monday, 1 May, Year 417\nClock: 14:00\nLoc: Harrow'], ['Family_Update', lines]);
  await t.play(chat, 'My brother is here.', `He nods.${family('Family: Tomas | Brother of Ari | Kind: story | Age: 30')}`);
  expect(await peek(t, chat)).not.toContain('Time has passed in the story since');
  await t.play(chat, 'Summer comes.', `Long days.${world('Date: Monday, 4 June, Year 417')}`);
  const asked = [];
  for (const says of ['One.', 'Two.', 'Three.']) asked.push(told((await t.play(chat, says, 'Yes.')).prompt).includes('Time has passed in the story since this one was last looked at: Tomas (about a month)'));
  expect(asked).toEqual([true, true, false]);

  // What says who is asked about is a function. The original's frame gets the family as JSON, without it, and so
  // does this one: "What the AI receives" leaves the question out in both.
  expect(typeof view.core.services.family.read().asks).toBe('function');
  const { bridge } = createBridge(view.core, { call: async () => [] as never, close() {}, chatPage: () => ({ room: 'panel', dialogue: [] }), storyUpdated() {}, statusChanged() {} });
  expect(Object.keys((bridge as any).readFamily()).sort()).toEqual(['aliases', 'latest', 'replies', 'times', 'user']);
  expect(t.errors()).toEqual([]);
});
