// What the bug hunt of 30 December 2026 found (tasks/hunt/INDEX.md). Each of these went wrong once.
import { describe, expect, test } from 'bun:test';
import { Table, change, hidden, world } from './harness';
import { strip, stripHistory } from '../../src/backend/prompt';

const group = { metadata: { group: true, character_ids: ['mira', 'tomas'] } };
const seed = hidden(['Seeds_Update', 'Planted: S1 | promise | a letter comes | When: within 2 days | Known: no']);

test('A-H1: the first reply in a group counts messages as one in a chat with one character does', async () => {
  const table = new Table(), { host } = table;
  for (const more of [{}, group]) {
    const chat = host.newChat('u1', more), view = await table.view(chat);
    await table.play(chat, 'One.', `She nods.${seed}`);
    expect((await table.play(chat, 'Two.', 'B.')).told).toContain('(in the last message)');
    expect((await table.play(chat, 'Three.', 'C.')).told).toContain('(2 messages ago)');
    view.dispose();
  }
});

describe('B-H3: "edit and send" in place', () => {
  async function played() {
    const table = new Table(), { host } = table, chat = host.newChat(); await table.view(chat);
    await table.play(chat, 'One.', `A.${world('Loc: Near gate')}`);
    const said = host.say(chat, 'Two.').id; host.say(chat, 'And more.');
    await host.generate(chat, 'normal', { text: `B.${world('Loc: Far tower')}` }); await host.settle();
    return { table, host, chat, said };
  }
  test('the story is told up to the edited message, and the next reply knows all of it again', async () => {
    const { table, host, chat, said } = await played();
    host.edit(said, 'Otherwise.');
    const told = Table.told((await host.generate(chat, 'normal', { text: 'C.', upTo: said })).prompt); await host.settle();
    expect(told).toContain('Near gate'); expect(told).not.toContain('Far tower');
    expect((await table.play(chat, 'Three.', 'D.')).told).toContain('Far tower');
    expect(table.errors()).toEqual([]);
  });
  test('what stands behind the history because it is hidden still counts, as in the original', async () => {
    const { host, chat } = await played(), reply = host.create(chat, { is_user: false, name: 'Mira', content: `B.${world('Loc: Old mill')}` }), before = host.messages(chat).at(-2)!;
    host.hide(reply.id, true); await host.settle();
    const told = Table.told((await host.generate(chat, 'normal', { text: 'C.', upTo: before.id })).prompt); await host.settle();
    expect(told).toContain('Old mill');
  });
  test('any other reply is told of the whole chat, whatever another extension made of the history', async () => {
    const { table, host, chat } = await played(), real = (host as any).assemble.bind(host);
    // It wrote the newest messages anew, so they no longer say which ones they are.
    (host as any).assemble = (...args: any[]) => { const out = real(...args), marked = out.filter((row: any) => row.sourceMessageId); for (const row of marked.slice(-3)) { delete row.sourceMessageId; delete row.__isChatHistory; } return out; };
    expect((await table.play(chat, 'Three.', 'C.')).told).toContain('Far tower');
    expect(await table.peek(chat)).toContain('Far tower');
  });
});

describe('C-H1: right after another persona is chosen', () => {
  async function chosen() {
    const table = new Table(), { host } = table, chat = host.newChat();
    host.personas.set('persona-bea', { id: 'persona-bea', user: 'u1', name: 'Bea', is_default: false, attached_world_book_id: null });
    const view = await table.view(chat), choose = (id: string) => host.set('u1', 'activePersonaId', id);
    await table.play(chat, 'I sit.', 'Clouds.');
    choose('persona-bea'); await host.settle(400);
    await change(view.client, host, values => { values['blockStack.custom'] = [{ id: 'blk_1', label: 'Weather diary', tag: 'Weather_Diary', kind: 'fields', content: 'Sky: [value]' }]; values['blockStack.order'] = [...values['blockStack.order'], 'blk_1']; });
    await table.play(chat, 'I look up.', `Rain.${hidden(['Weather_Diary', 'Sky: zorblax'])}`);
    choose('persona-u1'); await host.settle(400); choose('persona-bea'); await host.settle();
    return { table, host, chat };
  }
  test.each(['normal', 'swipe', 'impersonate'])('her own blocks are out of the history: %s', async type => {
    const { host, chat } = await chosen();
    const { prompt } = await host.generate(chat, type, { text: 'Yes.' }); await host.settle();
    expect(prompt.filter(row => row.__isChatHistory).map(row => row.content).join('\n')).not.toMatch(/Weather_Diary|zorblax/);
  });
  test('in a preview too, which changes nothing', async () => {
    const { table, host, chat } = await chosen(), files = JSON.stringify([...host.files]);
    const { prompt } = await host.generate(chat, 'normal', { dry: true }); await host.settle();
    expect(prompt.filter(row => row.__isChatHistory).map(row => row.content).join('\n')).not.toMatch(/Weather_Diary|zorblax/);
    expect(JSON.stringify([...host.files])).toBe(files); expect(table.errors()).toEqual([]);
  });
  test('nor do they wake a lorebook entry', async () => {
    const { host, chat } = await chosen();
    host.books.set('b', { id: 'b', name: 'Lore', entries: [{ id: 'e1', uid: 'e1', key: ['zorblax'], keysecondary: [], content: 'x', comment: '', constant: false, disabled: false, selective: false, selective_logic: 0, scan_depth: null, case_sensitive: false, match_whole_words: false, use_regex: false, prevent_recursion: false, exclude_recursion: false, delay_until_recursion: false, sticky: 0, cooldown: 0, delay: 0 }] });
    host.chats.get(chat)!.metadata.chat_world_book_ids = ['b'];
    expect(await host.scanLore(chat)).toEqual(['e1']);
  });
});

describe('B-H2, B-H4: a reply that Lumiverse changed before the prompt came here', () => {
  const row = (content: any) => ({ role: 'assistant' as const, content, __isChatHistory: true, sourceMessageId: 'm1' });
  const clean = (sent: any, stored: string, secrets = false) => stripHistory([row(sent)] as any, [], { stored: () => stored, secrets })[0]?.content;
  const secret = 'Truth+: T1 the steward did it.\nHidden from: Mira';

  test('an open font tag is closed behind a bare block', () => {
    const stored = 'Reply. <font color="#c8b5f1">She goes.\n\n<World_Update>\nClock: 11:00\nOffscreen: Tomas = mill\n</World_Update>';
    expect(clean(`${stored}</font>`, stored)).toBe('Reply. <font color="#c8b5f1">She goes.\n\n</font>');
  });
  test('the tags are gone and an empty comment is left', () => {
    expect(clean('Reply.\n\n<!--\n\n-->', `Reply.${world('Clock: 11:00')}`)).toBe('Reply.');
    expect(clean('Reply.\n\n<!--\nClock: 11:00\nWx: Rain\n-->', `Reply.${world('Clock: 11:00\nWx: Rain')}`)).toBe('Reply.');
  });
  test('a secret whose block was never closed stays out of a request that is no story reply', () => {
    const stored = `Reply.\n\n<!--\n<World_Update>\nClock: 09:00\n</World_Update>\n<Notebook_Update>\n${secret}\n-->`, sent = `Reply.\n\n<!--\n\n${secret}\n-->`;
    expect(clean(sent, stored, true)).toBe('Reply.');
    // Lumiverse's filters also squeeze blanks and turn <br> into a new line, and it fills in macros.
    const odd = (truth: string, from: string) => `Reply.\n\n<!--\n${truth}\n${from}\nComes out when: they talk\n-->`;
    expect(clean(odd('Truth+: T1 Ari did it.\nAt night.', 'Hidden from: Ari, Mira'), `Reply.\n\n<!--\n<Notebook_Update>\nTruth+: T1  {{user}} did it.<br>At night.\nHidden from: <USER>, Mira\nComes out when: they talk\n-->`, true)).toBe('Reply.');
    // A line that a regex script changed stays; the others go all the same.
    expect(clean(odd('Truth+: T1 somebody else.', 'Hidden from: Mira'), `Reply.\n\n<!--\n<Notebook_Update>\n${secret}\nComes out when: they talk\n-->`, true)).toBe('Reply.\n\n<!--\nTruth+: T1 somebody else.\n-->');
    expect(clean(sent, stored)).toContain('the steward did it'); // as in the original, whose filter asks for the end of the block
  });
  test('the story is never touched, whatever else was changed in it', () => {
    const stored = `He says: Clock: 11:00\nShe goes home.\n\nClock: 11:00${world('Clock: 11:00')}`;
    expect(clean('He says: Clock: 11:00\nShe went home.\n\nClock: 11:00', stored)).toBe('He says: Clock: 11:00\nShe went home.\n\nClock: 11:00');
    const macros = `{{getvar::x}}\nShe waits.\n<br>${world('{{user}}\nWx: Rain')}`;
    expect(clean('Set.\nShe  waits.\n<br>', macros)).toBe('Set.\nShe  waits.\n<br>');
    // A hidden line with a macro fits a line of the story behind it: the hidden one goes all the same, and only that.
    const behind = (user: string) => `She waits.\n\n<!--\nTruth+: T1 ${user} is here.\n-->\n\nOld Truth+: T1 Bram is here.\nSomebody is here.`;
    const between = 'She waits.\n\n<!--\n<Notebook_Update>\n{{user}} is here.\n</Notebook_Update>\n-->\n\nSomebody is here.\n{{char}} is here.';
    expect(clean('She waits.\n\n<!--\nAri is here.\n-->\n\nSomebody is here.\nMira is here.', between)).toBe('She waits.\n\nSomebody is here.\nMira is here.');
    expect(clean('She waits.\n\n<!--\n\n-->\n\nSomebody is here.\nMira is here.', between)).toBe('She waits.\n\nSomebody is here.\nMira is here.');
    expect(clean(behind('Ari'), `She waits.\n\n<!--\n<Notebook_Update>\nTruth+: T1 {{user}} is here.\n-->\n\nOld Truth+: T1 Bram is here.\nSomebody is here.`, true)).toBe('She waits.\n\nOld Truth+: T1 Bram is here.\nSomebody is here.');
    expect(clean('Another text.', `Reply.${world('Clock: 11:00')}`)).toBe('Another text.');
    expect(clean('Reply. {{x}} <!-- the card’s own -->', 'Reply. {{user}} <!-- the card’s own -->')).toBe('Reply. {{x}} <!-- the card’s own -->');
  });
  test('made-up replies full of lines that look alike: the story stays whole and nothing hidden is left', () => {
    let seed = 7;
    const r = () => (seed = seed * 48271 % 2147483647) / 2147483647, pick = <T>(list: T[]): T => list[Math.floor(r() * list.length)]!;
    const LINES = ['Clock: 11:00', '{{user}} is here.', 'Somebody is here.', 'Mira waits.', '{{char}} waits.', 'She  goes home.', '<font color="#fff">"Yes."</font>', 'Wx: Rain', '', 'A<br>B line', '<USER> nods slowly.'];
    const lines = (most: number) => Array.from({ length: 1 + Math.floor(r() * most) }, () => pick(LINES)).join('\n');
    const filled = (text: string) => text.replace(/\{\{user\}\}|<USER>/g, 'Ari').replace(/\{\{char\}\}/g, 'Mira');
    const filtered = (text: string) => text.replace(/<br>/g, '\n').replace(/<\/?[A-Za-z][^<>]*>/g, '').replace(/[ \t]*\n[ \t]*/g, '\n').replace(/ {2,}/g, ' ').trim();
    const words = (text: string) => filtered(filled(text)).split('\n').map(line => line.replace(/<!--|-->/g, '').trim()).filter(Boolean);
    for (let round = 0; round < 4000; round++) {
      const tag = pick(['World_Update', 'Notebook_Update']), block = `<!--\n<${tag}>\n${lines(3)}\n</${tag}>\n-->`, stored = `${lines(4)}\n\n${block}${r() < .5 ? '' : `\n\n${lines(3)}`}`;
      const sent = pick([filtered(filled(stored)), filled(stored), `${filled(stored)}</font>`]);
      if (sent !== stored) expect(words(String(clean(sent, stored) ?? ''))).toEqual(words(strip(stored, [])));
    }
  });
  test('a block in the middle of a line, and text in parts with a picture', () => {
    const inline = 'She <!-- <World_Update>\nClock: 11:00\n</World_Update> --> goes.', picture = { type: 'image' as const, data: 'x', mime_type: 'image/png' };
    expect(clean(`${inline} `, inline)).toBe('She\n goes.');
    expect<unknown>(clean([{ type: 'text', text: 'Reply.\n\n<!--\n\n-->' }, picture], `Reply.${world('Clock: 11:00')}`)).toEqual([{ type: 'text', text: 'Reply.' }, picture]);
  });
  test('through the whole extension', async () => {
    const table = new Table(), { host } = table, chat = host.newChat(); await table.view(chat);
    await table.play(chat, 'One.', `A.\n\n<!--\n<Notebook_Update>\n${secret}\n-->`);
    host.alter = text => text.replace(/<\/?\w+_Update>\n?/g, '');
    const { prompt } = await host.generate(chat, 'impersonate', { text: 'I go.' }); await host.settle();
    expect(prompt.map(item => item.content).join('\n')).not.toContain('the steward');
    expect(table.errors()).toEqual([]);
  });
});

describe('A-H2: a requested update', () => {
  async function asked() {
    const table = new Table(), { host } = table, chat = host.newChat(), view = await table.view(chat);
    await change(view.client, host, values => { values['bodyState.tracking'] = false; });
    await table.play(chat, 'One.', 'A.');
    await table.redo(chat, 'swipe', 'B.');
    expect(await view.client.call('requestStoryUpdate', 'body')).toBe(true);
    return { table, host, chat };
  }
  const wants = async (table: Table, chat: string) => (await table.play(chat, 'Two.', 'C.')).prompt.some(row => /One-turn optional Radiance HUD assignment/.test(row.content));
  test('waits for the next reply, also when a message is hidden meanwhile', async () => {
    const { table, host, chat } = await asked();
    host.hide(host.messages(chat)[1]!.id, true); await host.settle();
    expect(await wants(table, chat)).toBe(true);
  });
  test('is dropped when the version on show is deleted, and not when another one is', async () => {
    for (const [index, kept] of [[1, false], [0, true]] as const) {
      const { table, host, chat } = await asked();
      host.deleteSwipe(host.last(chat).id, index); await host.settle();
      expect(await wants(table, chat)).toBe(kept);
    }
  });
});
