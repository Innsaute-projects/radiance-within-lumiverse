// Shows: the late settling of a stopped reply forgets that a newer message was just sent, so its prompt counts it as seen.
import { expect, test } from 'bun:test';
import { Table } from '../../../tests/engine/harness';

test('A-8: the end of an old reply says nothing about a message sent after it', async () => {
  const table = new Table(), { host } = table, chat = host.newChat(), view = await table.view(chat);
  await table.play(chat, 'Hi', 'She nods.');
  const session = table.backend.users.get('u1')!.loadedChat(chat)! as any;
  let release!: () => void;
  const slow = session.run(() => new Promise<void>(resolve => { release = resolve; }));
  await host.settle();
  host.say(chat, 'One.');
  const old = host.generate(chat, 'normal', { stopAfter: 0 }); await new Promise(resolve => setTimeout(resolve, 20));
  const message = host.say(chat, 'Two.'); await new Promise(resolve => setTimeout(resolve, 20));
  expect(session.justSent).toBe(message.id);
  // Only now does the host say that the first one was stopped.
  release(); await slow; await old; await host.settle(20);
  expect(session.justSent).toBe(message.id);
  view.dispose();
});
