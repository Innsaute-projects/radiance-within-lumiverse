// Lorebook entries at every place, entries that only hidden blocks name, blocks of the preset at a depth, prompt regexes and macros in custom blocks.
import { done, expected, hide, last, look, ok, outline, start, textOf } from './b-lib';
const hunt = await start(process.argv[2]), { lab } = hunt;
const reply = (n: number) => `Reply ${n}. She reads about the lantern.${hide({ World_Update: `Clock: 1${n}:00\nLoc: Archive\nOffscreen: Griselda = far away`, Fuel_Log: `Fuel: ${n}0/100` })}`;
const rows = [1, 2, 3, 4].flatMap(n => [[true, `Say ${n}.`], [false, reply(n)]] as [boolean, string][]);
const chat = await hunt.chat([[false, 'Mira looks up.'], ...rows], 'B lore'); await hunt.open(chat);
const book = await lab.request<any>('POST', '/world-books', { name: 'B places' });
const entry = (comment: string, key: string[], more: object = {}) => lab.request<any>('POST', `/world-books/${book.id}/entries`, { comment, key, content: `LORE-${comment}`, ...more });
for (const position of [0, 1, 2, 3, 5, 6]) await entry(`P${position}`, ['lantern'], { position });
for (const role of ['system', 'user', 'assistant']) for (const depth of [0, 1, 4]) await entry(`D${depth}${role}`, ['lantern'], { position: 4, depth, role });
for (const [name, more] of Object.entries({ plain: {}, depth: { position: 4, depth: 0 }, whole: { match_whole_words: true }, regex: { use_regex: true }, clock: {} })) await entry(`HIDDEN-${name}`, name === 'clock' ? ['Offscreen'] : ['Griselda'], more);
await lab.request('PUT', `/chats/${chat}/world-books/${book.id}`, { attached: true });
await hunt.values(values => {
  values['blockStack.custom'] = [{ id: 'blk_1', label: 'Fuel', tag: 'Fuel_Log', kind: 'fields', desc: 'What {{char}} and {{user}} burn. {{lastUserMessage}} / {{lastMessageId}} / {{model}} / {{unknownthing}} / {{// a note}} / {{upper::loud}} / {{noop}}', content: 'Fuel: 0/100\nLamp: [{{random::red::red}}]', visibility: 'open' },
    { id: 'blk_2', label: 'Open', tag: 'Open_Log', kind: 'text', desc: 'An open {{ brace', content: 'Plain words {{getvar::nothing}} here', visibility: 'open' }];
  values['blockStack.order'] = ['world', 'inventory', 'quests', 'body', 'bonds', 'blk_1', 'blk_2'];
});
const count = 9, swipe = async () => { await hunt.until('up to date', () => hunt.client.core!.snapshot.messages.length === count && !hunt.client.core!.snapshot.generating); await lab.script([reply(4)]); await lab.swipe({ chatId: chat }); return last(lab); };
const request = await swipe(), texts = request.body.messages.map(textOf), at = texts.findIndex(text => /<Author_Notebook>/.test(text) && text.length < 60000), ours = texts[at]!;
console.log('    ' + outline(request.body.messages));
const all = texts.join('\n');
for (const position of [0, 1, 2, 3, 5, 6]) ok(all.includes(`LORE-P${position}`), `entry at ${position} is there`);
for (const role of ['system', 'user', 'assistant']) for (const depth of [0, 1, 4]) ok(request.body.messages.some(row => row.role === role && textOf(row).includes(`LORE-D${depth}${role}`)), `entry at depth ${depth} as ${role}`);
ok(!/LORE-HIDDEN/.test(all), 'an entry that only hidden blocks name sleeps', (all.match(/LORE-HIDDEN-\w+/g) ?? []).join(', '));
ok(texts[at - 1] === 'Say 4.', 'the instruction follows the last message', texts[at - 1]?.slice(0, 40));
ok(texts.filter(text => /^Reply/.test(text)).every(text => !/<\/?(?:World_Update|Fuel_Log|Open_Log)>/.test(text)), 'the history is clean');
const from = ours.indexOf('Fuel (<Fuel_Log>)'); console.log('  macros:', JSON.stringify(ours.slice(from, from + 420))); console.log('  open:', JSON.stringify(ours.match(/Open \(<Open_Log>\).*/)?.[0]), JSON.stringify(ours.match(/<Open_Log>\n.*\n<\/Open_Log>/)?.[0]), JSON.stringify(ours.match(/Lamp: .*/)?.[0]));
// Prompt regexes of the player's own: one that wraps every reply, one that changes our tags' look, one on system text.
const script = (name: string, find_regex: string, replace_string: string, placement: string[], more = {}) => lab.request<any>('POST', '/regex-scripts', { name, find_regex, replace_string, flags: 'g', placement, scope: 'global', target: ['prompt'], ...more }).catch(async error => { console.log(String(error).slice(0, 200)); return null; });
const scripts = [await script('B tail', '$(?![\\s\\S])', '\n[tail]', ['ai_output']), await script('B word', 'lantern', 'LAMP', ['ai_output', 'world_info'])];
const second = await swipe(), changed = second.body.messages.map(textOf);
ok(changed.filter(text => /^Reply/.test(text)).every(text => text.includes('LAMP') && !/World_Update|Griselda/.test(text)), 'with regexes the history is clean', JSON.stringify(changed.filter(text => /^Reply/.test(text)).map(text => text.slice(0, 200))));
ok(changed.filter(text => text.length < 60000 && /<Author_Notebook>/.test(text)).length === 1, 'and the instruction is there once');
for (const made of scripts) if (made) await lab.request('DELETE', `/regex-scripts/${made.id}`);
// A block of the preset at a depth, and one appended to the last reply.
await hunt.preset(preset => { const like = preset.prompt_order.find((block: any) => !block.marker); preset.prompt_order.push({ ...like, id: crypto.randomUUID(), name: 'Zero', content: 'BLOCK-ZERO', position: 'in_history', depth: 0, enabled: true, injectionTrigger: [] }, { ...like, id: crypto.randomUUID(), name: 'Append', content: 'APPENDED', role: 'assistant_append', position: 'in_history', depth: 0, enabled: true, injectionTrigger: [] }); });
const third = await swipe(), blocks = third.body.messages.map(textOf), place = blocks.findIndex(text => text.length < 60000 && /<Author_Notebook>/.test(text));
ok(blocks[place - 1] === 'Say 4.', 'with a block at depth 0 the instruction still follows the last message', `${blocks[place - 1]?.slice(0, 40)}; zero at ${blocks.indexOf('BLOCK-ZERO')}, ours at ${place}`);
ok(blocks.some(text => /^Reply 3.*APPENDED$/s.test(text) && !/World_Update/.test(text)), 'an appended block leaves the reply clean', JSON.stringify(blocks.find(text => text.includes('APPENDED'))?.slice(0, 200)));
await hunt.values(values => { values['blockStack.custom'] = []; values['blockStack.order'] = ['world', 'inventory', 'quests', 'body', 'bonds', 'chatter']; });
await hunt.restore(); await lab.request('DELETE', `/world-books/${book.id}`);
done(lab);
