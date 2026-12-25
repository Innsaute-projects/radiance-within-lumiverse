// history().askers: given by the core (task 1), used by the bar and the window (task 2).
import { expect, test } from 'bun:test';
import { Table } from '../engine/harness';

test('the history of Bonds can say who gave an open quest', async () => {
  const table = new Table(), { host } = table, chat = host.newChat(), view = await table.view(chat);
  await table.play(chat, 'One.', 'A.');
  expect(Array.isArray(view.core.services.bonds.history()?.askers(1))).toBe(true);
});
