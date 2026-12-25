// Shows: what an unsaved chat runs on differs between its page, the backend and a second page, after a change that is none of its business. (The second A-4 test passes today; it guards the fix.)
import { expect, test } from 'bun:test';
import { Table, change } from '../../../tests/engine/harness';

const seeds = (core: any) => core.values()['seeds.enabled'];
const backend = (table: Table, chat: string) => table.backend.users.get('u1')!.loadedChat(chat)!.core;
async function two() {
  const table = new Table(), { host } = table, one = host.newChat(), a = await table.view(one), b = await table.view(host.newChat());
  const before = seeds(a.core);
  await change(b.client, host, values => { values['seeds.enabled'] = !before; });
  return { table, host, one, a, b, before };
}

test('A-4: a setting changed in another chat reaches neither the open page nor its prompt', async () => {
  const { table, one, a, before } = await two();
  expect(seeds(a.core)).toBe(before);
  expect(seeds(backend(table, one))).toBe(before);
});

test('A-4: a second page on that chat, and a page that asks again, agree with the backend', async () => {
  const { table, host, one, a } = await two();
  const c = await table.view(one);
  a.page.reconnect(); await host.settle(120);
  expect([seeds(a.core), seeds(c.core)]).toEqual([seeds(backend(table, one)), seeds(backend(table, one))]);
});

test('A-4: neither does moving the dock change what the chat runs on', async () => {
  const { table, host, one, a, before } = await two();
  a.core.setDock({ on: true }); await host.settle();
  expect([seeds(a.core), seeds(backend(table, one))]).toEqual([before, before]);
});
