// Shows: receipts are read only by the first caller that names a workspace; every other way to be first, or second, leaves them out.
import { expect, test } from 'bun:test';
import { Table, change } from '../../../tests/engine/harness';
import { createClient } from '../../../src/frontend/client';

const answer = (prompt: string) => `Your left hand is bruised.\n<Blocks>\n<Body_State>${JSON.stringify([/JSON \["([0-9a-f]{32})"/.exec(prompt)?.[1] ?? '', [['left hand', 'bruised', 'Your left hand is bruised.']]])}</Body_State>\n</Blocks>`;
const receipts = (client: any) => client.core.snapshot.store.filter((entry: any) => entry.key.includes('hud-receipt')).length;
async function story(count: number) {
  const table = new Table(), { host } = table, chat = host.newChat(), view = await table.view(chat);
  await change(view.client, host, values => { values['bodyState.tracking'] = false; });
  for (let i = 0; i < count; i++) {
    await view.client.call('requestStoryUpdate', 'body');
    host.say(chat, 'I look at my hands.');
    await host.generate(chat, 'normal', { answer }); await host.settle(5);
  }
  expect(receipts(view.client)).toBe(count);
  return { table, host, chat, view };
}

test('A-2: two pages that ask at once after a restart both get every receipt', async () => {
  const { table, host, chat, view } = await story(15);
  view.dispose(); await table.restart();
  const clients = [0, 1].map(() => createClient(host.page('u1', chat).ctx)); await host.settle(200);
  expect(clients.map(receipts)).toEqual([15, 15]);
  clients.forEach(client => client.dispose());
});

test('A-2: a page that saves before it asks, after a restart, does not lose them for everybody', async () => {
  const { table, host, chat, view } = await story(2);
  await table.restart();
  await change(view.client, host, values => { values['seeds.enabled'] = false; }); await host.settle(100);
  const fresh = await table.view(chat);
  expect(receipts(fresh.client)).toBe(2);
  fresh.dispose(); view.dispose();
});

test('A-2: a chat keeps them when a new branch of it was opened first', async () => {
  const { table, host, chat, view } = await story(2);
  view.dispose(); await table.restart();
  const branch = host.branch(chat, host.last(chat).id); await host.settle(100);
  const other = await table.view(branch), parent = await table.view(chat);
  expect(receipts(parent.client)).toBe(2);
  other.dispose(); parent.dispose();
});
