// Shows: a workspace's save that is refused after its window closed is told to nobody (onRefused is the new function of the fix, see W2.md).
import { expect, test } from 'bun:test';
import { createViewCore } from '../../../src/core/view-core';
import { Table, change } from '../../../tests/engine/harness';

test('a save refused after the window closed is said by the page', async () => {
  const table = new Table(), chat = table.host.newChat(), a = await table.view(chat), b = await table.view(chat);
  const refused: string[] = [], heard: string[] = [];
  (a.client as any).onRefused?.((key: string) => refused.push(key));
  a.client.onBackendMessage(message => { heard.push(message.type); });
  // Device A has lost its line; device B saves first.
  a.page.lose();
  await change(b.client, table.host, values => { values['notebook.maxTruths'] = 4; });
  const frame = createViewCore(structuredClone(a.core.snapshot), { clientId: `${a.client.clientId}:workspace-1`, send: message => a.client.send(structuredClone(message)) });
  const scope = frame.workspaceScope()!, state = JSON.parse(frame.storage.getItem(scope)!);
  state.values['notebook.maxTruths'] = 5;
  frame.storage.setItem(scope, JSON.stringify(state));
  frame.dispose(); // the window closes
  a.page.reconnect();
  await table.host.settle(120);
  a.dispose(); b.dispose();
  // The refusal does come back to the page...
  expect(heard).toContain('rw:store-conflict');
  // ...and has to reach the person.
  expect(refused).toContain(scope);
});
