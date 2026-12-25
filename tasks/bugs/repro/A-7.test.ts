// Shows: the backend's own first save (keepPlayed) holds what the page shows, and still makes the page's save count as outdated.
import { expect, test } from 'bun:test';
import { Table } from '../../../tests/engine/harness';

test('A-7: a setting saved in the moment the first reply ends is kept', async () => {
  const table = new Table(), { host } = table, chat = host.newChat(), view = await table.view(chat);
  host.say(chat, 'Hi');
  await host.generate(chat, 'normal', { text: 'A.' });
  const { core } = view, scope = core.workspaceScope()!;
  // Twice, before the first is answered: both are based on "nothing stored".
  for (const value of [2, 3]) { const state = JSON.parse(core.storage.getItem(scope)!); state.values['notebook.maxTruths'] = value; core.storage.setItem(scope, JSON.stringify(state)); }
  await host.settle(50);
  expect(view.page.seen.filter((message: any) => message.type === 'rw:store-conflict')).toEqual([]);
  expect(core.values()!['notebook.maxTruths']).toBe(3);
  expect(table.backend.users.get('u1')!.loadedChat(chat)!.core.values()!['notebook.maxTruths']).toBe(3);
  view.dispose();
});
