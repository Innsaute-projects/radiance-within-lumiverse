// What a story request is made of: the macros in the instruction, the role system messages go with, and the
// switches the check of the preset goes by.
import { describe, expect, test } from 'bun:test';
import { change, Table } from './harness';
import { COLORS, table, warned } from './prompt-table';
import { closed } from '../../src/backend/user-session';

/** A chat with one custom block, and the macros Lumiverse fills in these tests. */
async function start(content: string, { answer, metadata }: { answer?: (text: string) => Promise<string>; metadata?: Record<string, any> } = {}) {
  const made = new Table(), { host } = made, chat = host.newChat('u1', { metadata });
  host.macros = answer ?? (text => text.replaceAll('{{time}}', '14:05').replace(/\{\{random::[^}]*\}\}/g, 'red'));
  const view = await made.view(chat);
  await change(view.client, host, values => { values['blockStack.custom'] = [{ id: 'c1', label: 'Mood', tag: 'Mood', kind: 'text', content, enabled: true }]; values['blockStack.order'] = ['c1']; });
  const asked = () => host.asked.filter(item => item.method === 'macros.resolve').map(item => item.input);
  return { table: made, host, chat, asked };
}
const instruction = (prompt: any[]) => prompt.map(item => item.content).find((text: string) => text.includes('<Mood>')) ?? '';

describe('macros in custom blocks', () => {
  test('Lumiverse fills what the port does not know', async () => {
    const { table: made, chat, asked } = await start('Pick {{random::red::blue}} for {{user}} at {{time}}');
    const { prompt } = await made.play(chat, 'One.', 'A.');
    expect(instruction(prompt)).toContain('Pick red for Ari at 14:05');
    expect(asked()).toHaveLength(1);
    expect(asked()[0]).toMatchObject({ chatId: chat, characterId: 'mira', commit: true });
  });

  test('a dry run changes nothing', async () => {
    const { host, chat, asked } = await start('At {{time}}');
    const { prompt } = await host.generate(chat, 'normal', { dry: true });
    expect(instruction(prompt)).toContain('At 14:05');
    expect(asked()[0]!.commit).toBe(false);
  });

  // Lumiverse would answer with the empty message the reply is written into.
  test('the last message is the player\'s, not the reply being written', async () => {
    const { table: made, chat, asked } = await start('Answer to: {{lastMessage}} / {{ lastUserMessage }} / {{LASTCHARMESSAGE}} / {{lastMessageId}}');
    const { prompt } = await made.play(chat, 'I wave.', 'A.');
    expect(instruction(prompt)).toContain('Answer to: I wave. / I wave. / *Mira waves.* "Hello." / 1');
    expect(asked()).toHaveLength(0);
  });

  test('a reply that is replaced does not count, one that goes on does', async () => {
    const { table: made, chat } = await start('Last: {{lastMessage}} ({{lastMessageId}})');
    await made.play(chat, 'I wave.', 'Old.');
    for (const type of ['swipe', 'regenerate'] as const) expect(instruction((await made.redo(chat, type, 'New.')).prompt)).toContain('Last: I wave. (1)');
    expect(instruction((await made.redo(chat, 'continue', ' And on.')).prompt)).toContain('Last: New. (2)');
  });

  test('the names, in the old form too, and a group\'s members', async () => {
    const solo = await start('<USER>, <Char>, <BOT>; {{group}}; {{ charIfNotGroup }}');
    expect(instruction((await solo.table.play(solo.chat, 'One.', 'A.')).prompt)).toContain('Ari, Mira, Mira; Mira; Mira');
    const group = await start('{{char}} of {{group}}; {{charIfNotGroup}}', { metadata: { group: true, character_ids: ['mira', 'tomas'] } });
    group.host.say(group.chat, 'One.');
    const { prompt } = await group.host.generate(group.chat, 'normal', { text: 'A.', speaker: 'tomas' });
    expect(instruction(prompt)).toContain('Tomas of Mira, Tomas; Mira, Tomas');
  });

  // Lumiverse takes everything after it for one macro.
  test('an open brace does not reach the host as a macro', async () => {
    const { table: made, chat, asked } = await start('At {{time}}, {{ never closed');
    await made.play(chat, 'One.', 'A.');
    expect(asked()[0]?.text).toContain('\\{\\{ never closed');
  });

  test('nothing but open braces: nothing is asked and nothing is escaped', async () => {
    const { table: made, chat, asked } = await start('Keep {{ as it is');
    expect(instruction((await made.play(chat, 'One.', 'A.')).prompt)).toContain('Keep {{ as it is');
    expect(asked()).toHaveLength(0);
  });

  test('which braces are open', () => {
    expect(closed('{{a}} }} {{b::{{c}}}}')).toBe('{{a}} }} {{b::{{c}}}}');
    expect(closed('{{ {{a}} x {{')).toBe('\\{\\{ {{a}} x \\{\\{');
    expect(closed('{{{a}}} {{a::{{ }}')).toBe('{{{a}}} \\{\\{a::{{ }}');
  });

  test('nothing is asked without a macro', async () => {
    const { table: made, chat, asked } = await start('Plain, for {{user}}');
    expect(instruction((await made.play(chat, 'One.', 'A.')).prompt)).toContain('Plain, for Ari');
    expect(asked()).toHaveLength(0);
  });

  test('a failure leaves the instruction in', async () => {
    const { table: made, chat } = await start('At {{time}}', { answer: async () => { throw new Error('no'); } });
    expect(instruction((await made.play(chat, 'One.', 'A.')).prompt)).toContain('At {{time}}');
  });

  test('so does an answer that never comes', async () => {
    const { table: made, host, chat } = await start('At {{time}}', { answer: () => new Promise<string>(() => {}) });
    made.backend.users.get('u1')!.macroWait = 20;
    host.say(chat, 'One.');
    const { prompt } = await host.generate(chat, 'normal', { text: 'A.' });
    expect(instruction(prompt)).toContain('At {{time}}');
    expect(host.logs.join('\n')).toContain('Could not fill the macros: no answer');
  });
});

describe('the check of the preset in a request', () => {
  test('with system prompts nothing is missing', async () => {
    const made = table(), chat = made.host.newChat();
    await made.play(chat, 'One.', 'A.');
    expect(warned(made)).toEqual([]);
  });

  test('without them nothing is missing either, and no system message is left', async () => {
    const made = table({ useSystemPrompt: false }), chat = made.host.newChat();
    const { prompt } = await made.play(chat, 'One.', 'A.');
    expect(warned(made)).toEqual([]);
    expect(prompt.filter((item: any) => item.role === 'system').map((item: any) => item.content.slice(0, 60))).toEqual([]);
    expect(prompt.some((item: any) => item.role === 'user' && item.content.includes('<World_Update>'))).toBe(true);
    const dry = await made.host.generate(chat, 'normal', { dry: true });
    expect(dry.prompt.filter((item: any) => item.role === 'system')).toEqual([]);
  });

  test('a profile that switches Dialogue Colors off is no missing section', async () => {
    const made = table({ colors: true, states: { [COLORS]: false } }), chat = made.host.newChat();
    await made.play(chat, 'One.', 'A.');
    expect(warned(made)).toEqual([]);
  });

  test('a profile that switches a core section off still warns', async () => {
    const made = table({ states: { 'radiance-within-holo-userControl': false } }), chat = made.host.newChat();
    await made.play(chat, 'One.', 'A.');
    expect(warned(made)).toHaveLength(1);
  });
});
