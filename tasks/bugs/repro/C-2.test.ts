import { expect, test } from 'bun:test';
import { table, warned } from './W4-prompt.shared';

// Control: with system prompts on, the same host gives no warning.
test('with system prompts nothing is missing', async () => {
  const made = table(), chat = made.host.newChat();
  await made.play(chat, 'One.', 'A.');
  expect(warned(made)).toEqual([]);
});
// Shows: with "Use system prompt" off every section counts as missing, because only system messages are looked at.
test('without system prompts nothing is missing either', async () => {
  const made = table({ useSystemPrompt: false }), chat = made.host.newChat();
  await made.play(chat, 'One.', 'A.');
  expect(warned(made)).toEqual([]);
});
// Shows: the trackers' instruction still goes out with the role system.
test('no system message is left in the prompt', async () => {
  const made = table({ useSystemPrompt: false }), chat = made.host.newChat();
  const { prompt } = await made.play(chat, 'One.', 'A.');
  expect(prompt.filter((item: any) => item.role === 'system').map((item: any) => item.content.slice(0, 60))).toEqual([]);
});
