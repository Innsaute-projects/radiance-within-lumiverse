// Lorebook entries that only hidden blocks would wake sit the prompt out, and no others do.
// lab/lore-fuzz.ts compares the same code with Lumiverse's own scan.
import { describe, expect, test } from 'bun:test';
import { Table, change, hidden, world } from './harness';

const entry = (id: string, key: string[], more: Record<string, unknown> = {}) => ({
  id, uid: `uid-${id}`, world_book_id: 'b', key, keysecondary: [], content: `About ${id}.`, comment: '', constant: false, disabled: false, selective: false, selective_logic: 0, scan_depth: null,
  case_sensitive: false, match_whole_words: false, use_regex: false, prevent_recursion: false, exclude_recursion: false, delay_until_recursion: false, probability: 100, use_probability: true,
  sticky: 0, cooldown: 0, delay: 0, vectorized: false, extensions: {}, ...more,
});
/** A chat with these entries, and replies of a visible text and what stands in a hidden block. */
async function chatWith(entries: ReturnType<typeof entry>[], replies: [shown: string, named: string][], metadata: Record<string, unknown> = {}) {
  const table = new Table(), { host } = table, chat = host.newChat('u1', { metadata: { chat_world_book_ids: ['b'], ...metadata } });
  host.books.set('b', { id: 'b', name: 'Lore', entries });
  for (const [shown, named] of replies) { host.say(chat, 'Go on.'); host.create(chat, { is_user: false, name: 'Mira', content: `${shown}${world(`Offscreen: ${named} = away`)}` }); }
  await host.settle();
  return { table, host, chat };
}
const left = async (...args: Parameters<typeof chatWith>) => { const { host, chat } = await chatWith(...args); const out = await host.scanLore(chat); return out.sort(); };

describe('the lorebook scan', () => {
  test('a name in a hidden block wakes nobody; a visible one and one reached from it do', async () => {
    expect(await left([entry('tomas', ['Tomas']), entry('gate', ['north gate']), entry('ferry', ['ferry'])], [['She walks to the north gate.', 'Old Tomas']])).toEqual(['tomas']);
    // Woken from the visible text by way of another entry: it stays awake, whatever the block says.
    expect(await left([entry('tomas', ['Tomas']), entry('gate', ['north gate'], { content: 'Tomas keeps the gate.' })], [['She walks to the north gate.', 'Old Tomas']])).toEqual([]);
    // Woken by way of one that sleeps now: the host finds that out by itself.
    expect(await left([entry('tomas', ['Tomas'], { content: 'He runs the ferry.' }), entry('ferry', ['ferry'])], [['She waits.', 'Old Tomas']])).toEqual(['tomas']);
  });

  test('constant, sticky, unknown and vectorized entries are left alone', async () => {
    const book = [entry('always', ['Tomas'], { constant: true }), entry('sticky', ['Tomas'], { sticky: 3 }), entry('meaning', ['Tomas'], { vectorized: true }), entry('off', ['Tomas'], { disabled: true }), entry('plain', ['Tomas'])];
    expect(await left(book, [['She waits.', 'Tomas']], { wi_state: { 'uid-sticky': { stickyLeft: 2, cooldownLeft: 0, delayCount: 0, active: true } } })).toEqual(['plain']);
    expect(await left(book, [['She waits.', 'Tomas']])).toEqual(['plain', 'sticky']);
    const { host, chat } = await chatWith(book, [['She waits.', 'Tomas']]);
    host.granted.delete('world_books');
    expect(await host.scanLore(chat)).toEqual([]);
  });

  test('keys are matched as the host matches them', async () => {
    const cases: [string, Record<string, unknown>, string, string, boolean][] = [
      ['tomas', {}, 'She waits.', 'TOMAS', true], ['tomas', { case_sensitive: true }, 'She waits.', 'TOMAS', false], ['Tom', { match_whole_words: true }, 'She waits.', 'Tomas', false],
      ['Tom', { match_whole_words: true }, 'Tomas waits.', 'Tom', true], ['Tom', {}, 'Tomas waits.', 'Tom', false], ['t.mas', { use_regex: true }, 'She waits.', 'Tomas', true], ['t(', { use_regex: true }, 'She waits.', 't(', false],
      ['ipek', {}, 'She waits.', 'İpek', false], ['夜', {}, 'She waits.', '夜', true],
    ];
    for (const [key, more, shown, named, out] of cases) expect(await left([entry('e', [key], more)], [[shown, named]]), `${key} ${JSON.stringify(more)}`).toEqual(out ? ['e'] : []);
  });

  test('second keys and how they combine', async () => {
    const keys = (selective_logic: number) => entry('e', ['gate'], { selective: true, selective_logic, keysecondary: ['Tomas', 'Mira'] });
    const reply: [string, string][] = [['Mira stands at the gate.', 'Tomas']];
    expect(await left([keys(0)], reply)).toEqual(['e']); // all of them: Tomas is only in the block
    expect(await left([keys(2)], reply)).toEqual([]); // any of them: Mira is there
    expect(await left([keys(3)], reply)).toEqual([]); // not all: awake without the block
    expect(await left([keys(1)], [['She stands at the gate.', 'Tomas']])).toEqual([]);
  });

  test('scan depth and recursion settings count', async () => {
    const replies: [string, string][] = [['Tomas waves.', 'nobody'], ['She waits.', 'Tomas']];
    expect(await left([entry('e', ['Tomas'])], replies)).toEqual([]);
    expect(await left([entry('e', ['Tomas'], { scan_depth: 2 })], replies)).toEqual(['e']); // the visible one is out of reach
    const { host, chat } = await chatWith([entry('gate', ['gate'], { content: 'Tomas keeps it.' }), entry('e', ['Tomas'])], [['The gate.', 'Tomas']]);
    expect(await host.scanLore(chat, { maxRecursionPasses: 0 })).toEqual(['e']);
    expect(await host.scanLore(chat, { globalScanDepth: 1 })).toEqual([]);
    for (const more of [{ exclude_recursion: true }]) expect(await left([entry('gate', ['gate'], { content: 'Tomas keeps it.' }), entry('e', ['Tomas'], more)], [['The gate.', 'Tomas']])).toEqual(['e']);
    expect(await left([entry('gate', ['gate'], { content: 'Tomas keeps it.', prevent_recursion: true }), entry('e', ['Tomas'])], [['The gate.', 'Tomas']])).toEqual(['e']);
  });

  test('an entry that has to match several turns in a row does not count hidden ones', async () => {
    const book = [entry('e', ['Tomas'], { delay: 3 })];
    expect(await left(book, [['She waits.', 'Tomas']])).toEqual(['e']);
    expect(await left(book, [['Tomas waits.', 'Tomas']])).toEqual([]);
  });

  test('nothing is done with another preset, for a query, or without hidden blocks', async () => {
    const { host, chat } = await chatWith([entry('e', ['Tomas'])], [['She waits.', 'Tomas']]);
    expect(await host.scanLore(chat, { purpose: 'query' })).toEqual([]);
    host.set('u1', 'activeLoomPresetId', 'p-other'); await host.settle();
    expect(await host.scanLore(chat)).toEqual([]);
  });

  test('a chat\'s own blocks count as hidden too, and the reply being continued keeps its text', async () => {
    const { table, host, chat } = await chatWith([entry('e', ['Tomas'])], []), view = await table.view(chat);
    await change(view.client, host, values => { values['blockStack.custom'] = [{ id: 'c1', label: 'Rumours', tag: 'Rumours' }]; });
    host.say(chat, 'Go on.'); host.create(chat, { is_user: false, name: 'Mira', content: `She waits.${hidden(['Rumours', 'Tomas is back.'])}` }); await host.settle();
    expect(await host.scanLore(chat)).toEqual(['e']);
    expect((await host.generate(chat, 'continue', { text: ' And waits.' })).left).toEqual([]);
    await host.settle();
    expect((await host.generate(chat, 'normal', { text: 'B.' })).left).toEqual(['e']);
  });
});
