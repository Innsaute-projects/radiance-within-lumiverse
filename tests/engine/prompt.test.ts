// What a story request is made of: the macros in the instruction, the role system messages go with, and the
// switches the check of the preset goes by.
import { describe, expect, test } from 'bun:test';
import { change, Table, world } from './harness';
import { COLORS, table, warned } from './prompt-table';
import { closed } from '../../src/backend/user-session';

/** A chat with one custom block, and the macros Lumiverse fills in these tests. */
async function start(content: string, { answer, metadata }: { answer?: (text: string) => Promise<string>; metadata?: Record<string, any> } = {}) {
  const made = new Table(), { host } = made, chat = host.newChat('u1', { metadata });
  host.macros = answer ?? (text => text.replaceAll('{{time}}', '14:05').replace(/\{\{random::[^}]*\}\}/g, 'red'));
  const view = await made.view(chat);
  await change(view.client, host, values => { values['blockStack.custom'] = [{ id: 'c1', label: 'Mood', tag: 'Mood', kind: 'text', content, enabled: true }]; values['blockStack.order'] = ['world', 'c1']; });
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

  // Lumiverse 1.3 says `dryRun`, its published type `isDryRun`.
  test('a dry run is known by the name in the published type too', async () => {
    const { host, chat, asked } = await start('At {{time}}');
    await host.generate(chat, 'normal', { dry: true, dryName: 'isDryRun' });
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

  // Every system's text is one of its own: an open "{{" in a custom block and a "}}" of the story, told later, are no pair.
  test('braces do not pair from one system\'s text into another\'s', async () => {
    const { table: made, chat, asked } = await start('At {{time}}, OPEN {{ here');
    await made.play(chat, 'One.', `A.${world('Loc: The }} room')}`);
    const { prompt } = await made.play(chat, 'Two.', 'B.');
    const sent = asked().at(-1)!.text as string;
    expect(sent).toContain('OPEN \\{\\{ here');
    expect(sent).toContain('The }} room');
    expect(prompt.map((item: any) => item.content).join('\n')).toContain('At 14:05, OPEN \\{\\{ here');
  });

  test('nor when there is nothing else to fill: nothing is asked', async () => {
    const { table: made, chat, asked } = await start('OPEN {{ here');
    await made.play(chat, 'One.', `A.${world('Loc: The }} room')}`);
    const { prompt } = await made.play(chat, 'Two.', 'B.');
    expect(instruction(prompt)).toContain('OPEN {{ here');
    expect(asked()).toHaveLength(0);
  });

  // The chat's saves and reads wait behind the prompt.
  test('Stop ends the waiting for macros', async () => {
    let called = false;
    const { table: made, host, chat } = await start('At {{time}}', { answer: () => { called = true; return new Promise<string>(() => {}); } });
    host.say(chat, 'One.');
    const reply = host.generate(chat, 'normal', { text: 'A.' });
    while (!called) await host.settle(5);
    host.stop(chat);
    await reply;
    await host.settle(50);
    expect(made.backend.users.get('u1')!.loadedChat(chat)!.idle).toBe(true);
    expect(host.logs.join('\n')).not.toContain('Could not fill the macros');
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

  // The request was built before the profile was changed.
  test('the switches are those the request was built from', async () => {
    const made = table({ colors: true, states: { [COLORS]: false } }), { host } = made, chat = host.newChat(), presets = host.spindle.presets as any, ask = presets.getActive;
    await made.play(chat, 'One.', 'A.');
    // What Lumiverse holds when it is asked, and not when the answer gets through.
    presets.getActive = (id: string, user: string) => { const now = { ...host.blockStates.get(user) }; return ask(id, user).then((active: any) => ({ ...active, block_states: now })); };
    made.backend.users.get('u1')!.loadedChat(chat)!.core.compat.eventSource.on('chat_completion_settings_ready', () => { host.blockStates.set('u1', {}); });
    await made.play(chat, 'Two.', 'B.');
    expect(warned(made)).toEqual([]);
  });

  test('a reply does not wait for the switches of a profile', async () => {
    const made = table(), { host } = made, chat = host.newChat(), view = await made.view(chat);
    made.backend.users.get('u1')!.blockStates = () => new Promise(() => {});
    host.say(chat, 'One.');
    const reply = await Promise.race([host.generate(chat, 'normal', { text: 'A.' }), Bun.sleep(2000).then(() => 'held')]);
    expect(reply).not.toBe('held');
    await host.settle();
    expect(await view.client.call('releaseStatus')).toEqual({ state: 'unverified' });
  });

  /** A chat where the switches of a profile are answered when the test says so, and a check of the request then. */
  function late(options: Parameters<typeof table>[0] = {}) {
    const made = table(options), { host } = made, chat = host.newChat(), user = made.backend.users;
    let answer!: (states: Record<string, boolean>) => void;
    const arrange = () => { const session = user.get('u1')!; session.blockStates = () => new Promise(resolve => { answer = resolve; }); return session; };
    return { made, host, chat, arrange, answer: async () => { answer({}); await host.settle(); } };
  }

  // Something kept hold of the messages and changes them afterwards.
  test('a late check compares the request as it was built', async () => {
    const { made, host, chat, arrange, answer } = late(), view = await made.view(chat);
    let kept: any[] = [];
    arrange().loadedChat(chat)!.core.compat.eventSource.on('chat_completion_settings_ready', (data: any) => { kept = data.messages; });
    await made.play(chat, 'One.', 'A.');
    for (const message of kept) message.content = '';
    // A workspace that read "not checked yet" is told when there is more to read.
    const told = () => view.page.seen.filter((message: any) => message.type === 'rw:updated').length, before = told();
    await answer();
    expect(told()).toBe(before + 1);
    expect(warned(made)).toEqual([]);
    expect((await view.client.call('releaseStatus') as any).state).toBe('complete');
  });

  /** A request with a section missing, so that its check has something to say. */
  const INCOMPLETE = { states: { 'radiance-within-holo-userControl': false } };

  test('nothing is said of a reply that was stopped, however busy the chat is', async () => {
    const { made, host, chat, arrange, answer } = late(INCOMPLETE), view = await made.view(chat), user = arrange();
    let open!: () => void, said: string[] | undefined, status: unknown;
    host.say(chat, 'One.');
    await host.generate(chat, 'normal', { text: 'A.', meanwhile: async () => {
      // The chat's turn is taken, so the stop is only heard of; the request's signal is not told.
      void user.loadedChat(chat)!.run(() => new Promise<void>(resolve => { open = resolve; }));
      host.emit('GENERATION_STOPPED', { generationId: user.runningIn(chat)!.generationId, chatId: chat, content: '' }, 'u1');
      await host.settle();
      await answer();
      // Looked at outside: what is thrown in here only ends the reply.
      said = warned(made); status = await view.client.call('releaseStatus');
      open();
    } });
    expect(said).toEqual([]);
    expect(status).toEqual({ state: 'selected-awaiting-request' });
  });

  test('nor of a chat that is gone', async () => {
    const { made, chat, arrange, answer } = late(INCOMPLETE);
    await made.view(chat);
    const session = arrange().loadedChat(chat)!;
    await made.play(chat, 'One.', 'A.');
    session.dispose();
    await answer();
    expect(warned(made)).toEqual([]);
    expect(session.request).toEqual({ state: 'unverified' });
  });

  test('a profile that switches a core section off still warns', async () => {
    const made = table({ states: { 'radiance-within-holo-userControl': false } }), chat = made.host.newChat();
    await made.play(chat, 'One.', 'A.');
    expect(warned(made)).toHaveLength(1);
  });
});
