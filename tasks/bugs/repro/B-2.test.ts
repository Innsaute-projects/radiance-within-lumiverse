import { expect, test } from 'bun:test';
import { open, wait } from './w1-page';

// Shows: after a switch, and until the new snapshot is in, the client still gives the old chat's core (an edit goes there) and tells nobody.
test('the old chat is gone the moment another one is open', async () => {
  const page = open(); page.answer(); await wait(60);
  const told: string[] = []; page.client.onChange(what => told.push(`${what} ${page.client.core?.snapshot.context.chatId ?? 'none'}`));
  page.active('chat-2', null);
  const at = page.client.core?.workspaceScope() ?? null, first = [...told];
  await wait(60); page.answer(); page.client.dispose();
  expect(at).toBeNull();
  expect(first).toEqual(['chat none']);
  expect(told).toEqual(['chat none', 'chat chat-2']);
});
