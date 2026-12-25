import { expect, test } from 'bun:test';
import { change, Table } from '../../../tests/engine/harness';

/** Lumiverse's macros.resolve, as far as these tests need it. */
async function start(content: string, answer: (text: string) => Promise<string> = async text => text.replaceAll('{{time}}', '14:05').replace(/\{\{random::[^}]*\}\}/g, 'red')) {
  const table = new Table(), { host } = table, asked: { text: string; options: any }[] = [], chat = host.newChat();
  (host.spindle as any).macros = { resolve: async (text: string, options: any) => { asked.push({ text, options }); return { text: await answer(text), diagnostics: [] }; } };
  const view = await table.view(chat);
  await change(view.client, host, values => { values['blockStack.custom'] = [{ id: 'c1', label: 'Mood', tag: 'Mood', kind: 'text', content, enabled: true }]; values['blockStack.order'] = ['c1']; });
  return { table, host, chat, asked };
}
const instruction = (prompt: any[]) => prompt.map(item => item.content).find((text: string) => text.includes('<Mood>')) ?? '';

// Shows: the macros of a custom block reach the model as they stand.
test('macros in a custom block are filled', async () => {
  const { table, chat, asked } = await start('Pick {{random::red::blue}} for {{user}} at {{time}}');
  const { prompt } = await table.play(chat, 'One.', 'A.');
  expect(instruction(prompt)).toContain('Pick red for Ari at 14:05');
  expect(asked).toHaveLength(1);
  expect(asked[0]!.options).toMatchObject({ chatId: chat, characterId: 'mira', userId: 'u1', commit: true });
});
// Shows: a preview fills them too, but tells other extensions' macros to change nothing.
test('a dry run changes nothing', async () => {
  const { host, chat, asked } = await start('At {{time}}');
  const { prompt } = await host.generate(chat, 'normal', { dry: true });
  expect(instruction(prompt)).toContain('At 14:05');
  expect(asked[0]!.options.commit).toBe(false);
});
// Shows: Lumiverse would answer with the empty message the reply is written into; the port knows the right one.
test('the last message is the player\'s, not the reply being written', async () => {
  const { table, chat, asked } = await start('Answer to: {{lastMessage}}');
  const { prompt } = await table.play(chat, 'I wave.', 'A.');
  expect(instruction(prompt)).toContain('Answer to: I wave.');
  expect(asked).toHaveLength(0);
});
// Shows: "{{" without an end makes Lumiverse take the rest of the instruction for a macro, so it has to be escaped.
test('an open brace does not reach the host as a macro', async () => {
  const { table, chat, asked } = await start('At {{time}}, {{ never closed');
  await table.play(chat, 'One.', 'A.');
  expect(asked[0]?.text).toContain('\\{\\{ never closed');
});
// Guard, passes now: no macro, no call; and a failure costs only the macros.
test('nothing is asked without a macro', async () => {
  const { table, chat, asked } = await start('Plain, for {{user}}');
  expect(instruction((await table.play(chat, 'One.', 'A.')).prompt)).toContain('Plain, for Ari');
  expect(asked).toHaveLength(0);
});
test('a failure leaves the instruction in', async () => {
  const { table, chat } = await start('At {{time}}', async () => { throw new Error('no'); });
  expect(instruction((await table.play(chat, 'One.', 'A.')).prompt)).toContain('At {{time}}');
});
