// ChatContext.presetBound: whether a binding chose the preset a chat uses. Only presets.getActive says so.
import { expect, test } from 'bun:test';
import { Table } from '../engine/harness';

type Source = 'chat' | 'persona' | 'character' | 'connection' | 'defaults' | 'none';
/** A chat that is bound to one preset by `source`, whatever is selected. */
async function bound(source: Source) {
  const table = new Table(), { host } = table, chat = host.newChat(), presets = host.spindle.presets as any, ask = presets.getActive;
  const answer = { source };
  presets.getActive = async (chatId: string | undefined, user: string) => ({ ...await ask(chatId, user), source: chatId === chat ? answer.source : 'none' });
  const view = await table.view(chat), context = () => view.core.snapshot.context;
  return { table, host, chat, view, context, answer, sent: () => view.page.seen.filter((message: any) => message.type === 'rw:context') };
}

test('every kind of binding is one, and the defaults of a preset are not', async () => {
  for (const source of ['chat', 'persona', 'character', 'connection', 'defaults', 'none'] as const) {
    const { context } = await bound(source);
    expect([source, context().presetBound]).toEqual([source, !['defaults', 'none'].includes(source)]);
  }
});

test('a story reply names its preset without its binding: what was known stays, and the pages hear nothing new', async () => {
  for (const source of ['chat', 'none'] as const) {
    const { table, chat, context, sent } = await bound(source), before = structuredClone(context()), count = sent().length;
    expect((await table.play(chat, 'One.', 'A.')).told).toContain('World');
    expect(context()).toEqual(before);
    expect(sent()).toHaveLength(count);
  }
});

test('a binding that is gone is noticed when a preset is chosen', async () => {
  const { host, view, context, answer } = await bound('chat');
  answer.source = 'none';
  await view.client.call('useRelease', { name: 'Radiant Rays V3.4' });
  await host.settle(400);
  expect(context().presetBound).toBe(false);
});

test('without a preset there is nothing to say', async () => {
  const { host, context } = await bound('none');
  host.set('u1', 'activeLoomPresetId', null); await host.settle(400);
  expect(context()).toMatchObject({ presetName: null, presetActive: false });
  expect('presetBound' in context()).toBe(false);
});
