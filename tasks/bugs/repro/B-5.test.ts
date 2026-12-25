import { expect, test } from 'bun:test';
import { Table } from '../../../tests/engine/harness';
import { open, wait } from './w1-page';

// Shows: one chat switch asks for the whole chat more than once (chat.active, SETTINGS_UPDATED + CHAT_SWITCHED after the save, chat.active again once the character is known).
test('a chat switch asks once', async () => {
  const page = open(); page.answer(); await wait(60); const before = page.hellos().length;
  page.active('chat-2', null); await wait(80);                       // ChatView.tsx:694
  page.tell('SETTINGS_UPDATED', { key: 'activeChatId', value: 'chat-2' }); page.tell('CHAT_SWITCHED', { chatId: 'chat-2' }); await wait(80); // settings.service.ts, putSettingAsync
  page.active('chat-2', 'c'); await wait(80);                        // ChatView.tsx:761
  const asked = page.hellos().slice(before).map(message => message.chatId); page.client.dispose();
  expect(asked).toEqual(['chat-2']);
});
// Shows: another device's switch makes this page load its own chat again.
test('a switch on another device asks nothing here', async () => {
  const page = open(); page.answer(); await wait(60); const before = page.hellos().length;
  page.tell('SETTINGS_UPDATED', { key: 'activeChatId', value: 'chat-9' }); page.tell('CHAT_SWITCHED', { chatId: 'chat-9' }); await wait(80);
  const asked = page.hellos().length - before; page.client.dispose();
  expect(asked).toBe(0);
});
// Shows: a changed persona sends each page its whole chat twice: setContext() sends it to all pages, then read() answers the hello as well.
test('a changed persona brings one snapshot', async () => {
  const table = new Table(), { host } = table, chat = host.newChat(), view = await table.view(chat);
  host.personas.set('other', { ...[...host.personas.values()].find((item: any) => item.user === 'u1'), id: 'other', name: 'Other', is_default: false });
  const count = () => view.page.seen.filter((message: any) => message.type === 'rw:snapshot').length, before = count();
  host.set('u1', 'activePersonaId', 'other'); await wait(500); await host.settle();
  expect(view.core.snapshot.context.personaId).toBe('other');
  const came = count() - before; view.dispose();
  expect(came).toBe(1);
});
