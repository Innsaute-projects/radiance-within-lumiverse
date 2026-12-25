import { expect, test } from 'bun:test';
import { Table } from '../../../tests/engine/harness';
import { wait } from './w1-page';

// Shows: a binding or another connection changes which preset the chat uses, and the page goes on saying the old one. The setting stands in for the binding.
for (const [name, event, payload] of [
  ['a binding (A-5, C-8)', 'PRESET_PROFILE_CHANGED', { key: 'presetProfile:chat:x', binding: { preset_id: 'none' } }],
  ['the connection (C-8)', 'SETTINGS_UPDATED', { key: 'activeProfileId', value: 'c2' }],
] as const) test(`${name} reaches the page, without the whole chat`, async () => {
  const table = new Table(), { host } = table, chat = host.newChat(), view = await table.view(chat);
  expect(view.core.snapshot.context.presetActive).toBe(true);
  const count = () => view.page.seen.filter((message: any) => message.type === 'rw:snapshot').length, before = count();
  host.settings.set('u1 activeLoomPresetId', null); (host as any).emit(event, payload, 'u1');
  await wait(500); await host.settle();
  const now = view.core.snapshot.context.presetActive, came = count() - before; view.dispose();
  expect([now, came]).toEqual([false, 0]);
});
