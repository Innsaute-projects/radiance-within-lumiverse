// Shows: the page works out "Start over" without the parent of a branch, because only the backend has the parent's text.
import { expect, test } from 'bun:test';
import { Table, change } from '../../../tests/engine/harness';

async function branch() {
  const table = new Table(), { host } = table, chat = host.newChat(), view = await table.view(chat);
  await table.play(chat, 'Hi', 'She nods.');
  await change(view.client, host, values => { values['writing.ignore'] = ['a chill ran down']; values['seeds.enabled'] = false; });
  const other = await table.view(host.newChat());
  await change(other.client, host, values => { values['seeds.enabled'] = true; });
  const made = host.branch(chat, host.last(chat).id); await host.settle(50);
  view.dispose(); other.dispose();
  return { table, host, made };
}
const fresh = (core: any) => { const { values } = JSON.parse(core.freshState(core.currentScope(), false)); return [values['writing.ignore'], values['seeds.enabled']]; };

test('A-6: Start over in a branch starts from its parent, also after a restart with a damaged file', async () => {
  const { table, host, made } = await branch();
  await table.restart();
  const file = [...host.files.keys()].find(name => name.includes(`workspaces/`) && name.includes(made))!;
  host.files.set(file, '{ damaged');
  const view = await table.view(made);
  expect(view.core.rawStorage.getItem(view.core.currentScope()!)).toBe('{ damaged');
  expect(fresh(view.core)).toEqual([['a chill ran down'], false]);
  view.dispose();
});
