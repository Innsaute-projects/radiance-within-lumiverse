// What the core adds to upstream's Bonds: the starting numbers of older chats through shared settings and
// branches, who still waits for a quest, and which message is the newest reply.
import { describe, expect, test } from 'bun:test';
import type { ViewCore } from '../../src/shared/contract';
import { createStore } from '../../src/compat/store';
import { createCore } from '../../src/core/core';
import { preferencesKey } from '#up/preferences.js';
import { normalizeState } from '#up/ui/workspace-state.js';
import { projectBonds, storedBonds, valueOf } from '#up/ui/bonds-model.js';
import { handleBondsAction } from '#up/ui/bonds-panels.js';
import { Table, hidden } from './harness';
import type { FakeLumiverse } from './fake-spindle';

const PREFS = preferencesKey('u1');
const bonds = (line: string) => hidden(['Bonds_Update', line]);
/** Trackers as 0.4.2 saved them: with one starting value for everybody. */
const trackers = (affection: number, trust: number) => [
  { label: 'Affection', type: 'meter', max: 100, start: affection, pace: 'slow' }, { label: 'Trust', type: 'meter', max: 100, start: trust, pace: 'slow' }];
/** Rewrites a chat's saved text as 0.4.2 would have left it. */
async function asOld(core: ViewCore, host: FakeLumiverse, fields: unknown): Promise<void> {
  const scope = core.currentScope()!, state = JSON.parse(core.rawStorage.getItem(scope)!);
  delete state.values['bonds.base']; state.values['blockFields.bonds'] = fields;
  core.rawStorage.setItem(scope, JSON.stringify(state));
  await host.settle();
}
/** A save of an open workspace: like the page's own it knows no starting values in the trackers any more. */
async function save(core: ViewCore, host: FakeLumiverse, edit: (values: Record<string, any>) => void): Promise<void> {
  const scope = core.workspaceScope()!, state = normalizeState(JSON.parse(core.storage.getItem(scope)!), { nativeMode: true });
  edit(state.values);
  core.storage.setItem(scope, JSON.stringify(state));
  await host.settle();
}
/** Mira's numbers as a page shows them. */
function numbers(core: ViewCore): Record<string, number | null> {
  const values = core.values()!, view = projectBonds(storedBonds(values), core.services.bonds.read().replies, { fields: values['blockFields.bonds'] });
  return Object.fromEntries(view.fields.filter((field: any) => field.type !== 'standing').map((field: any) => [field.label, valueOf(view.people[0], field)]));
}
/** A chat of 0.4.2 in which Mira came to like the player a little. */
async function oldChat(table: Table, affection: number, trust: number) {
  const chat = table.host.newChat(), view = await table.view(chat);
  await table.play(chat, 'One.', `A.${bonds('Mira.Affection: +3 (you kept your word)')}`);
  await asOld(view.core, table.host, trackers(affection, trust));
  return { chat, view, get core() { return view.core; } };
}

describe('starting numbers of a chat from before 0.5.0', () => {
  test('a branch keeps them, on the page and in the prompt', async () => {
    const table = new Table(), { host } = table, old = await oldChat(table, 40, 30);
    expect(numbers(old.core)).toEqual({ Affection: 43, Trust: 30 });
    const branch = host.branch(old.chat, host.last(old.chat).id); await host.settle(20);
    const other = await table.view(branch);
    expect(numbers(other.core)).toEqual({ Affection: 43, Trust: 30 });
    expect(await table.peek(branch)).toMatch(/Mira: .*Affection 43.*Trust 30/);
    expect(table.errors()).toEqual([]);
  });

  test('a branch made while settings are shared starts from the shared ones', async () => {
    const table = new Table(), { host } = table, leader = await oldChat(table, 40, 50), old = await oldChat(table, 20, 30);
    expect(leader.core.setSharing(true, leader.core.workspaceScope()!)).toBe(true); await host.settle();
    const branch = host.branch(old.chat, host.last(old.chat).id); await host.settle(20);
    expect(numbers((await table.view(branch)).core)).toEqual({ Affection: 43, Trust: 50 });
  });

  test('sharing carries them past later saves, and switching it off gives each chat its own back', async () => {
    const table = new Table(), { host } = table, one = await oldChat(table, 40, 50), two = await oldChat(table, 20, 30), home = await table.view(null);
    expect(numbers(two.core)).toEqual({ Affection: 23, Trust: 30 });
    one.core.setSharing(true, one.core.workspaceScope()!); await host.settle();
    expect(numbers(two.core)).toEqual({ Affection: 43, Trust: 50 });
    // A chat saves, then the page without a chat: neither holds the numbers among its settings.
    await save(one.core, host, values => { values['story.language'] = 'French'; });
    expect(numbers(two.core)).toEqual({ Affection: 43, Trust: 50 });
    await save(home.core, host, values => { values['story.language'] = 'Polish'; });
    expect(two.core.values()!['story.language']).toBe('Polish');
    expect(numbers(two.core)).toEqual({ Affection: 43, Trust: 50 });
    // Renamed elsewhere, a tracker keeps its number.
    await save(one.core, host, values => { values['blockFields.bonds'] = [{ label: 'Love', type: 'meter', max: 100, was: ['Affection'] }, { label: 'Trust', type: 'meter', max: 100 }]; });
    expect(numbers(two.core)).toEqual({ Love: 43, Trust: 50 });
    expect(await table.peek(two.chat)).toMatch(/Mira: .*Love 43.*Trust 50/);
    const shared = JSON.parse(two.core.rawStorage.getItem(PREFS)!);
    expect(shared['bonds.base']).toEqual({ Affection: 40, Trust: 50 });
    expect(shared['blockFields.bonds'].some((field: any) => 'start' in field)).toBe(false);
    // The same after a restart, from the files.
    await table.restart();
    const [first, second] = [await table.view(one.chat), await table.view(two.chat)];
    expect(numbers(second.core)).toEqual({ Love: 43, Trust: 50 });
    first.core.setSharing(false, first.core.workspaceScope()!); await host.settle();
    expect(numbers(second.core)).toEqual({ Affection: 23, Trust: 30 });
    expect(numbers(first.core)).toEqual({ Love: 43, Trust: 50 });
  });

  test('a chat that cannot be saved puts the shared settings back, numbers and all', () => {
    let full = false;
    const store = createStore([], ({ key }) => { if (full && key !== PREFS) throw new Error('full'); });
    const settings = { sharedSettings: true }, chat: any[] = [];
    const core = createCore({ store, chat, settings: () => settings, saveSettings() {}, context: () => ({
      chatId: 'c', account: 'u1', personaId: null, userName: 'Ari', characterId: 'mira', characters: [{ id: 'mira', name: 'Mira' }], groupId: null, branchedFrom: null, presetName: null, presetActive: true }) });
    const before = JSON.stringify({ 'blockFields.bonds': trackers(40, 50) }), scope = core.currentScope()!;
    store.setItem(PREFS, before);
    const state = JSON.parse(core.storage.getItem(scope)!);
    state.values['story.language'] = 'French';
    full = true;
    expect(() => core.storage.setItem(scope, JSON.stringify(state))).toThrow('full');
    expect(store.getItem(PREFS)).toBe(before);
    full = false;
    core.storage.setItem(scope, JSON.stringify(state));
    expect(JSON.parse(store.getItem(PREFS)!)).toMatchObject({ 'story.language': 'French', 'bonds.base': { Affection: 40, Trust: 50 } });
    core.dispose();
  });
});

describe('somebody met in passing', () => {
  /** Runa and Otto each sold something once; then thirty messages without a word of them. */
  async function later(quest: string) {
    const table = new Table(), { host } = table, chat = host.newChat(), view = await table.view(chat);
    await table.play(chat, 'I buy a map.', `Two traders nod.${hidden(['Bonds_Update', 'Runa.Start: Affection 5, Trust 5 (a fair trade)\nOtto.Start: Affection 5, Trust 5 (a fair trade)'], ...(quest ? [['Quests_Update', quest] as [string, string]] : []))}`);
    for (let i = 0; i < 16; i++) await table.play(chat, `I walk on, ${i}.`, 'The road goes on.');
    return { table, chat, view };
  }
  const OFFER = 'Offered: Find the lost mule | Type: Quest | From: Runa | Goal: bring the mule back 0/1 | Reward: 5 coins';

  test('is told of for as long as their quest is open: in the prompt, in a dry run and on the page', async () => {
    const { table, chat, view } = await later(OFFER), { host } = table;
    const listed = (told: string) => /<Current_Bonds>([\s\S]*?)<\/Current_Bonds>/.exec(told)![1]!;
    const next = await table.play(chat, 'On.', 'Dust.');
    expect(listed(next.told)).toContain('Runa'); expect(listed(next.told)).not.toContain('Otto');
    const dry = listed(await table.peek(chat));
    expect(dry).toContain('Runa'); expect(dry).not.toContain('Otto');
    const { askers } = view.core.services.bonds.history();
    expect(askers(host.messages(chat).length - 1)).toEqual(['Runa']);
    // Before the reply that brought the quest nobody waited.
    expect(askers(0)).toEqual([]);
    const { told } = await table.play(chat, 'I bring it.', `Runa beams.${hidden(['Quests_Update', 'Completed: Find the lost mule (the mule is back)'])}`);
    expect(listed(told)).toContain('Runa');
    expect(view.core.services.bonds.history().askers(host.messages(chat).length - 1)).toEqual([]);
    expect(listed(await table.peek(chat))).not.toContain('Runa');
    expect(table.errors()).toEqual([]);
  }, 20_000);

  test('a swipe that takes the quest away does not count it', async () => {
    const table = new Table(), { host } = table, chat = host.newChat(), view = await table.view(chat);
    await table.play(chat, 'Hello.', `A trader.${hidden(['Quests_Update', OFFER])}`);
    expect(view.core.services.bonds.history().askers(2)).toEqual(['Runa']);
    await table.redo(chat, 'swipe', 'Nobody is there.');
    expect(view.core.services.bonds.history().askers(2)).toEqual([]);
  });
});

test('a picture posted by Lumiverse is not the newest reply, and one added to a reply changes nothing', async () => {
  const table = new Table(), { host } = table, chat = host.newChat(), view = await table.view(chat);
  await table.play(chat, 'One.', `A.${bonds('Mira.Start: Affection 20, Trust 10 (you helped her)')}`);
  const reply = host.last(chat), picture = { type: 'image', image_id: 'i1', mime_type: 'image/png' }, image_gen = { provider: 'x', prompt: 'a gate' };
  expect(view.core.services.bonds.read().reply).toBe(3);
  // image-gen.service.ts: output target "attach_to_message", then "chat_attachment".
  host.update(reply.id, { extra: { ...reply.extra, attachments: [picture], image_gen } }); await host.settle();
  expect(view.core.services.bonds.read().reply).toBe(3);
  host.create(chat, { is_user: false, name: 'ImageGen', content: '', extra: { image_gen, attachments: [picture] } }); await host.settle();
  expect(view.core.snapshot.messages).toHaveLength(4);
  expect(view.core.services.bonds.read()).toMatchObject({ latest: 4, reply: 3 });
  expect(view.core.services.bonds.history().at(2)[0].name).toBe('Mira');
});

test('character thoughts are asked for in the words of the preset in use', async () => {
  const table = new Table(), { host } = table, chat = host.newChat(), view = await table.view(chat);
  await save(view.core, host, values => { values['blockStack.order'] = ['world', 'chatter', 'bonds']; });
  host.presets.set('p-rays', { id: 'p-rays', name: 'Radiant Rays V3.4', metadata: {}, prompt_order: [], cache_revision: 1 });
  const rays = 'A fresh thought can arise from the current moment.', holo = 'Protect mysteries in freely chosen thoughts.';
  const first = await table.play(chat, 'One.', 'A.');
  expect(first.told).toContain(holo); expect(first.told).not.toContain(rays);
  host.set('u1', 'activeLoomPresetId', 'p-rays');
  const second = await table.play(chat, 'Two.', 'B.');
  expect(second.told).toContain(rays); expect(second.told).not.toContain(holo);
});

describe('two entries joined in the workspace', () => {
  test('stay one through the save, the next prompt, a reply that uses the other name, and a swipe of it', async () => {
    const table = new Table(), { host } = table, chat = host.newChat(), view = await table.view(chat), { core } = view;
    await table.play(chat, 'One.', `A.${bonds('The scarred merchant.Start: Affection 10, Trust 12 (he sold you a map)')}`);
    await table.play(chat, 'Two.', `B.${bonds('Kadomon.Start: Affection 20, Trust 25 (he fed you)')}`);
    const people = () => { const values = core.values()!; return projectBonds(storedBonds(values), core.services.bonds.read().replies, { fields: values['blockFields.bonds'] }).people.map((person: any) => [person.name, person.values.Trust, person.also ?? []]); };
    expect(people().map(([name]: any) => name)).toEqual(['The scarred merchant', 'Kadomon']);
    // What the page does with "Join them".
    await save(core, host, values => {
      const state: any = { nativeMode: true, values, host: { hasChat: true, bonds: core.services.bonds.read() } }, name = { value: 'Kadomon' };
      handleBondsAction('bonds:join-save', { dataset: { name: 'Kadomon', other: 'The scarred merchant' }, closest: () => ({ dataset: {}, querySelector: () => name }) },
        { state, modal() {}, closeModal() {}, changed() {}, render() {}, toast() {} });
      Object.assign(values, state.values);
    });
    expect(people()).toEqual([['Kadomon', 12, ['The scarred merchant']]]);
    const told = await table.peek(chat);
    expect(told).toMatch(/\nKadomon: .*Trust 12/); expect(told).not.toContain('scarred merchant');
    await table.play(chat, 'Three.', `C.${bonds('The scarred merchant.Trust: +4 (you kept your word)')}`);
    expect(people()).toEqual([['Kadomon', 16, ['The scarred merchant']]]);
    await table.redo(chat, 'swipe', `D.${bonds('Kadomon.Trust: -2 (a lie)')}`);
    expect(people()).toEqual([['Kadomon', 10, ['The scarred merchant']]]);
    // Another page, as after a reload.
    expect((await table.view(chat)).core.values()!['bonds.people'].map((person: any) => person.name)).toEqual(['Kadomon']);
    expect(table.errors()).toEqual([]);
  });
});
