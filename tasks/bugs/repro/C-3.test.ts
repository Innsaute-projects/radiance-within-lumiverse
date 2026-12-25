// Shows: a workspace reopened before its last save is confirmed reads the old state, and its next save is refused as "a newer workspace".
import { expect, test } from 'bun:test';
import { createViewCore } from '../../../src/core/view-core';
import { createBridge } from '../../../src/workspace/bridge';
import { Table } from '../../../tests/engine/harness';

type View = Awaited<ReturnType<Table['view']>>;
let windows = 0;
/** A workspace window as workspace-window.ts and boot.ts wire it, without the page in it. */
function openWindow(view: View) {
  const { client } = view, clientId = `${client.clientId}:workspace-${++windows}`;
  const core = createViewCore(structuredClone(client.core!.snapshot), { clientId, send: message => client.send(structuredClone(message)) });
  const workspace = createBridge(core, { call: async () => [] as any, close() {}, chatPage: () => ({ room: 'none', dialogue: [] }), storyUpdated() {}, statusChanged() {} });
  const stop = client.onBackendMessage(message => { workspace.receive(structuredClone(message)); });
  const state = workspace.bridge.load();
  return {
    state, close: stop,
    save(truths: number) { state.values['notebook.maxTruths'] = truths; workspace.bridge.save(state); },
  };
}

test('a workspace reopened before the save is confirmed shows it, and can go on', async () => {
  const table = new Table(), chat = table.host.newChat(), view = await table.view(chat);
  const one = openWindow(view);
  one.save(5);
  one.close();
  // Nothing has been answered yet.
  const two = openWindow(view);
  const shown = two.state.values['notebook.maxTruths'];
  await table.host.settle(60);
  let refused = '';
  try { two.save(1); } catch (error) { refused = (error as Error).message; }
  await table.host.settle(60);
  const stored = view.core.values()!['notebook.maxTruths'];
  two.close(); view.dispose();
  expect({ shown, refused, stored }).toEqual({ shown: 5, refused: '', stored: 1 });
});
