import { expect, test } from 'bun:test';
import { COLORS, table, warned } from './W4-prompt.shared';

// Shows: a profile that switches the optional card off, while the preset has it on, brings a false warning.
test('a profile that switches Dialogue Colors off is no missing section', async () => {
  const made = table({ colors: true, states: { [COLORS]: false } }), chat = made.host.newChat();
  await made.play(chat, 'One.', 'A.');
  expect(warned(made)).toEqual([]);
});
// Guard: what is really missing is still said.
test('a profile that switches a core section off still warns', async () => {
  const made = table({ states: { 'radiance-within-holo-userControl': false } }), chat = made.host.newChat();
  await made.play(chat, 'One.', 'A.');
  expect(warned(made)).toHaveLength(1);
});
