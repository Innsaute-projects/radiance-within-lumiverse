// dock.people: stored by the core (task 1), drawn by the chat page (task 2), chosen in the workspace (task 3).
import { expect, test } from 'bun:test';
import { Table } from '../engine/harness';

test('where Character State shows is one setting for the account, on every page and after a restart', async () => {
  const table = new Table(), { host } = table, chat = host.newChat(), other = host.newChat(), one = await table.view(chat), two = await table.view(other);
  expect(one.core.dock().people).toBe('reply');
  const heard: string[] = []; two.client.onChange(what => { heard.push(what); });
  one.core.setDock({ people: 'window' }); await host.settle(400);
  expect([one.core.dock().people, two.core.dock().people]).toEqual(['window', 'window']);
  expect(heard).toContain('settings');
  await table.restart();
  expect((await table.view(chat)).core.dock()).toMatchObject({ people: 'window', on: false });
});
