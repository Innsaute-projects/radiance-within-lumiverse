// Shows: "the same settings in every chat" and "Open in the Background", changed while the line is down, are undone by the snapshot after the reconnect.
import { expect, test } from 'bun:test';
import { Table, change } from '../../../tests/engine/harness';

const reconnect = async (table: Table, view: Awaited<ReturnType<Table['view']>>) => { view.page.reconnect(); await table.host.settle(120); };

test('sharing switched on while the line is down is on after the reconnect, and what was changed under it is everyone\'s', async () => {
  const table = new Table(), first = table.host.newChat(), second = table.host.newChat(), view = await table.view(first);
  await change(view.client, table.host, values => { values['notebook.maxTruths'] = 3; });
  view.page.lose();
  expect(view.core.setSharing(true, view.core.workspaceScope()!)).toBe(true);
  await change(view.client, table.host, values => { values['notebook.maxTruths'] = 5; });
  await reconnect(table, view);
  const other = await table.view(second);
  const result = { page: view.core.sharing(), backend: other.core.sharing(), here: view.core.values()!['notebook.maxTruths'], there: other.core.values()!['notebook.maxTruths'] };
  other.dispose(); view.dispose();
  expect(result).toEqual({ page: true, backend: true, here: 5, there: 5 });
});

test('"Open in the Background" switched on while the line is down is on after the reconnect', async () => {
  const table = new Table(), chat = table.host.newChat(), view = await table.view(chat);
  view.page.lose();
  view.core.setDock({ on: true });
  await reconnect(table, view);
  const other = await table.view(chat), result = [view.core.dock().on, other.core.dock().on];
  other.dispose(); view.dispose();
  expect(result).toEqual([true, true]);
});
