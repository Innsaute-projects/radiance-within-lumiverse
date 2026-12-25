import { expect, test } from 'bun:test';
import { open, wait } from './w1-page';

// Shows: a reconnect asks twice, because Lumiverse's socket says CONNECTED when it opens ({}) and again when the server has signed it in.
test('a reconnect asks once, after the sign-in', async () => {
  const page = open(); page.answer(); await wait(60); const before = page.hellos().length;
  page.tell('CONNECTED', {}); await wait(80); const early = page.hellos().length - before;
  page.tell('CONNECTED', { userId: 'u', role: 'user', extensionCommands: [] }); await wait(80);
  const all = page.hellos().length - before; page.client.dispose();
  expect([early, all]).toEqual([0, 1]);
});
