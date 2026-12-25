import { expect, test } from 'bun:test';
import { Table } from '../../../tests/engine/harness';
import { wait } from './w1-page';

// Shows: news of a persona while the first chat is being read answers for the home page instead (contextChanged -> show(page.asked)), so the chat is asked for twice.
test('news on the way from the home page into a chat does not take the question away', async () => {
  const table = new Table(), { host } = table, chat = host.newChat(), view = await table.view(null);
  const hellos = () => view.page.said.filter((message: any) => message.type === 'rw:hello' && message.chatId === chat).length;
  view.page.open(chat);
  for (let i = 0; i < 200 && !hellos(); i++) await wait(1);
  (host as any).emit('PERSONA_CHANGED', { id: 'persona-u1' }, 'u1');
  await wait(400); await host.settle();
  expect(view.core.snapshot.context.chatId).toBe(chat);
  const asked = hellos(); view.dispose();
  expect(asked).toBe(1);
});
