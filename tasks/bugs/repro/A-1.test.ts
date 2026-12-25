// Shows: a report the player asked for becomes readable in a view, and the view tells nobody (upstream index.js:509, onUpdate: notifyFrame).
import { expect, test } from 'bun:test';
import { Table, change } from '../../../tests/engine/harness';
import { createViewCore } from '../../../src/core/view-core';

test('A-1: the view of the workspace says when a requested report can be shown', async () => {
  const table = new Table(), { host } = table, chat = host.newChat(), view = await table.view(chat);
  await change(view.client, host, values => { values['bodyState.tracking'] = false; });
  expect(await view.client.call('requestStoryUpdate', 'body')).toBe(true);
  host.say(chat, 'I look at my hands.');
  await host.generate(chat, 'normal', { answer: prompt => `Your left hand is bruised.\n<Blocks>\n<Body_State>${JSON.stringify([/JSON \["([0-9a-f]{32})"/.exec(prompt)?.[1] ?? '', [['left hand', 'bruised', 'Your left hand is bruised.']]])}</Body_State>\n</Blocks>` });
  await host.settle(20);
  let updates = 0;
  // `onUpdate` is the option the fix adds.
  const frame = createViewCore(structuredClone(view.core.snapshot), { clientId: 'frame', send() {}, onUpdate: () => { updates++; } } as any);
  const reports = () => frame.services.story.read(frame.getContext().chat, frame.services.requests.receiptFor).reports.length;
  expect(reports()).toBe(0); // the first look only works out the digests, as upstream
  await new Promise(resolve => setTimeout(resolve, 100));
  expect(reports()).toBe(1); // it is there...
  expect(updates).toBe(1); // ...and the page was told to draw again
  frame.dispose(); view.dispose();
});
