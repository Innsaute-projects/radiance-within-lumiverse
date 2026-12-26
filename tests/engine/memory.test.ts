// The regex script that keeps hidden blocks out of Lumiverse's long-term memory (memory-script.ts).
import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { FIND } from '../../src/backend/memory-script';
import { withoutSecretBlocks } from '#up/history-filter.js';
import { HIDDEN_BLOCK_TAGS } from '#up/ui/reply-blocks.js';
import { IDENTIFIER, type FakeLumiverse } from './fake-spindle';
import { Table, hidden } from './harness';

/** As Lumiverse runs a script of the memory placement. */
const kept = (text: string) => text.replace(new RegExp(FIND, 'gi'), '\n');
const words = (text: string) => kept(text).split('\n').map(line => line.trim()).filter(Boolean).join(' / ');
const changes = (host: FakeLumiverse) => host.asked.filter(call => call.method.startsWith('regex_scripts.')).map(call => `${call.method.slice(14)} ${call.user}`);
const reply = `She smiles.${hidden(['Notebook_Update', 'truth: Zorblax did it'])}`;

function table(granted = true): Table {
  const made = new Table();
  if (granted) made.host.granted.add('regex_scripts');
  return made;
}
async function play(t: Table, chat: string) { await t.play(chat, 'I sit.', reply); await t.host.settle(100); }

describe('the script', () => {
  test('a story reply finds it in place, once for each account, and in no other placement', async () => {
    const t = table(), chat = t.host.newChat(), other = t.host.newChat('u2');
    await play(t, chat); await play(t, chat); await play(t, other);
    expect(changes(t.host)).toEqual(['create u1', 'create u2']);
    for (const row of t.host.scripts) {
      expect(row).toMatchObject({ script_id: 'radiance_within_memory', placement: ['memory'], scope: 'global', flags: 'gi', replace_string: '\n', disabled: false });
      expect(t.backend.users.get(row.user)!.settings.memoryScript).toEqual({ id: row.id, find: FIND });
    }
    expect(words(reply)).toBe('She smiles.');
    expect(t.errors()).toEqual([]);
    t.backend.dispose();
  });

  test('an opened chat finds it in place before any reply', async () => {
    const t = table(), view = await t.view(t.host.newChat());
    await t.host.settle(100);
    expect(changes(t.host)).toEqual(['create u1']);
    expect(view.core.snapshot.settings.memoryScript).toEqual({ id: t.host.scripts[0].id, find: FIND });
    view.dispose(); t.backend.dispose();
  });

  test('without the permission nothing is asked for and nothing logged, and granting it is enough', async () => {
    const t = table(false), chat = t.host.newChat();
    await play(t, chat);
    expect(changes(t.host)).toEqual([]);
    expect(t.host.logs.filter(line => /memory|regex/i.test(line))).toEqual([]);
    t.host.permit('regex_scripts', true); await t.host.settle(100);
    expect(changes(t.host)).toEqual(['create u1']);
    await play(t, chat);
    expect(changes(t.host)).toEqual(['create u1']);
    t.backend.dispose();
  });

  test('a preset that is not ours asks for none, and neither does a dry run', async () => {
    const t = table(), chat = t.host.newChat();
    await t.peek(chat);
    await t.host.settle(100);
    expect(changes(t.host)).toEqual([]);
    t.host.set('u1', 'activeLoomPresetId', 'p-other');
    await play(t, chat);
    const view = await t.view(chat);
    expect(changes(t.host)).toEqual([]);
    view.dispose(); t.backend.dispose();
  });

  test('one that the player deleted, switched off or edited stays so, also after a restart', async () => {
    for (const what of ['deleted', 'off', 'edited']) {
      const t = table(), chat = t.host.newChat();
      await play(t, chat);
      expect(t.host.scripts, what).toHaveLength(1);
      if (what === 'deleted') t.host.scripts.splice(0); else if (what === 'off') t.host.scripts[0].disabled = true; else t.host.scripts[0].find_regex = 'mine';
      const left = structuredClone(t.host.scripts);
      await t.restart();
      await play(t, chat);
      expect(changes(t.host), what).toEqual(['create u1']);
      expect(t.host.scripts, what).toEqual(left);
      t.backend.dispose();
    }
  });

  test('an older pattern of ours is written over, the pattern alone, so that switched off stays off', async () => {
    const t = table(), chat = t.host.newChat();
    await play(t, chat);
    const user = t.backend.users.get('u1')!, row = t.host.scripts[0];
    Object.assign(row, { find_regex: 'older', disabled: true });
    user.settings.memoryScript = { id: row.id, find: 'older' }; user.settingsChanged();
    await t.restart();
    await play(t, chat);
    expect(changes(t.host)).toEqual(['create u1', 'update u1']);
    expect(t.host.asked.at(-1)!.input).toEqual({ find_regex: FIND });
    expect(row).toMatchObject({ find_regex: FIND, disabled: true });
    expect(t.backend.users.get('u1')!.settings.memoryScript).toEqual({ id: row.id, find: FIND });
    t.backend.dispose();
  });

  test('one that is there already is taken as ours, past the first page of the list, and not made twice', async () => {
    const t = table(), chat = t.host.newChat();
    for (let i = 0; i < 205; i++) t.host.scripts.push({ id: `theirs-${i}`, user: 'u1', script_id: `theirs_${i}`, find_regex: 'x', placement: ['ai_output'] });
    // The same name on a script the player imported is not ours.
    t.host.scripts.push({ id: 'copy', user: 'u2', script_id: 'radiance_within_memory', find_regex: 'x', placement: ['memory'] });
    t.host.scripts.push({ id: 'kept', user: 'u1', owner: IDENTIFIER, script_id: 'radiance_within_memory', find_regex: 'older', placement: ['memory'], disabled: true });
    await play(t, chat);
    expect(changes(t.host)).toEqual([]);
    expect(t.backend.users.get('u1')!.settings.memoryScript).toEqual({ id: 'kept', find: FIND });
    await t.restart();
    await play(t, chat);
    expect(changes(t.host)).toEqual([]);
    expect(t.host.scripts.at(-1)).toMatchObject({ find_regex: 'older', disabled: true });
    // The copy stands where ours would be made: said in the log, and the reply goes on.
    await play(t, t.host.newChat('u2'));
    expect(t.host.logs.filter(line => line.includes('script_id already exists'))).not.toEqual([]);
    expect(t.errors()).toEqual([]);
    t.backend.dispose();
  });

  test('a refusal is tried once, and again only after a while, a permission change or a new start', async () => {
    const t = table(), chat = t.host.newChat(), refused = () => t.host.logs.filter(line => line.includes('script_id already exists')).length;
    // The player's imported copy of it: not ours, and in the way.
    t.host.scripts.push({ id: 'copy', user: 'u1', script_id: 'radiance_within_memory', find_regex: 'x', placement: ['memory'] });
    await play(t, chat); await play(t, chat);
    const view = await t.view(chat);
    await play(t, t.host.newChat());
    expect(refused()).toBe(1);
    const clock = Date.now;
    try { Date.now = () => clock() + 11 * 60_000; await play(t, chat); await play(t, chat); } finally { Date.now = clock; }
    expect(refused()).toBe(2);
    t.host.permit('ui_panels', false); await t.host.settle(100);
    await play(t, chat);
    expect(refused()).toBe(3);
    view.dispose();
    await t.restart();
    await play(t, chat); await play(t, chat);
    expect(refused()).toBe(4);
    expect(t.errors()).toEqual([]);
    t.backend.dispose();
  });

  test('the record of it is the backend\'s: no page sets it or takes it away', async () => {
    const t = table(), view = await t.view(t.host.newChat());
    await t.host.settle(100);
    const record = { id: t.host.scripts[0].id, find: FIND };
    for (const [n, memoryScript] of [null, { id: 'other', find: 'x' }].entries()) {
      view.page.ctx.sendToBackend({ type: 'rw:settings-patch', clientId: 'elsewhere', id: `elsewhere:${n}`, patch: { memoryScript, [`key${n}`]: n } });
      await t.host.settle(100);
      expect(t.backend.users.get('u1')!.settings).toMatchObject({ memoryScript: record, [`key${n}`]: n });
      expect(view.core.snapshot.settings.memoryScript).toEqual(record);
    }
    view.dispose(); t.backend.dispose();
  });
});

describe('what the memory keeps', () => {
  const secret = 'truth: Zorblax did it';
  test('a reply loses its hidden blocks and keeps its story', () => {
    const cases: [reply: string, left: string][] = [
      [reply, 'She smiles.'],
      [`She smiles.${hidden(['World_Update', 'Clock: noon'], ['Notebook_Update', secret], ['Omens', 'a raven'])}`, 'She smiles.'],
      [`She smiles.\n<notebook_update>${secret}</NOTEBOOK_update>`, 'She smiles.'],
      [`She smiles.\n<Notebook>\n${secret}\n</Notebook>\nHe leaves.`, 'She smiles. / He leaves.'],
      [`She smiles.\n<!--\n<Notebook_Update>\n${secret}`, 'She smiles.'],
      [`She smiles.\n<Seeds_Update>\n${secret}\n\nHe leaves.`, 'She smiles. / He leaves.'],
      [`She smiles.\r\n<Seeds_Update>\r\n${secret}\r\n\r\nHe leaves.`, 'She smiles. / He leaves.'],
      ['She smiles.\n<!-- <HP>5</HP> --> <World_State>', 'She smiles. / <!-- <HP>5</HP> --> <World_State>'],
      ['She smiles. <World_Update>[Mira stays.]</World_Update>', 'She smiles. <World_Update>[Mira stays.]</World_Update>'],
      [`She smiles.\n<Notebook>\n[1] ${secret}\n</Notebook>`, 'She smiles.'],
      ['She smiles.\n<Blocks>\n<NPC_Inner_Chatter>\nMira: no.\n</NPC_Inner_Chatter>\n<World_State>Noon</World_State>\n</Blocks>', 'She smiles. / <Blocks> / <World_State>Noon</World_State> / </Blocks>'],
      // Two replies as Cortex joins them, the first cut off.
      [`[CHARACTER | Mira]: She smiles.\n<!--\n<Notebook_Update>\n${secret}\n[CHARACTER | Tomas]: He waits.\n<!--\n<World_Update>\nClock: noon\n</World_Update>\n-->`, '[CHARACTER | Mira]: She smiles. / [CHARACTER | Tomas]: He waits.'],
      [`[CHARACTER | Mira]: She smiles.\n<Notebook>\n${secret}\n[CHARACTER | Tomas]: He waits. </Notebook>`, '[CHARACTER | Mira]: She smiles. / [CHARACTER | Tomas]: He waits. </Notebook>'],
    ];
    for (const [text, left] of cases) expect(words(text), text).toBe(left);
  });

  test('a block that was opened and left does not take the story up to a later one of its name', () => {
    const proper = hidden(['Seeds_Update', secret], ['CYOA', '1. Zorblax waits']);
    expect(words(`She smiles.\n<Seeds_Update>\n${secret}\n\nHe leaves.\nShe waits.${proper}`)).toBe('She smiles. / He leaves. / She waits.');
    // With no empty line before the comment, which still goes whole.
    expect(words(`She smiles.\n<Seeds_Update>\n${secret}${proper}`)).toBe('She smiles.');
    // Another one of its name has its own end, also past an empty line.
    expect(words(`She smiles.\n<Seeds_Update>\n\nHe leaves.\n<Seeds_Update>\n${secret}\n\n${secret}\n</Seeds_Update>\nShe waits.`)).toBe('She smiles. / He leaves. / She waits.');
    expect(words(`She smiles.\n<Seeds_Update>\n${secret}\n<Seeds_Update>\n${secret}\n\n${secret}\n</Seeds_Update>`)).toBe('She smiles.');
  });

  test('every hidden block goes with its comment', () => {
    for (const tag of [...HIDDEN_BLOCK_TAGS, 'World_State']) expect(words(`She smiles.${hidden([tag, secret])}`), tag).toBe('She smiles.');
  });

  test('every secret upstream filters is taken out here too', () => {
    // Upstream does not export the names; a change of its list shows here.
    const names = /const SECRET_NAMES = '([^']+)'/.exec(readFileSync(new URL('../../upstream/history-filter.js', import.meta.url), 'utf8'))![1]!;
    expect(FIND).toContain(names);
    const spellings = ['Notebook', 'Notebook_Update', 'Notebook Update', 'Notebook-Update', 'NotebookUpdate', 'Author_Notebook', 'Author Notebook', 'Seeds_Update', 'Seeds-Update', 'Planted_Seeds', 'Planted Seeds',
      'Relations_Update', 'Current_Relations', 'Current-Relations', 'NPC_Inner_Chatter', 'NPC Inner Chatter', 'Inner_Chatter', 'InnerChatter'];
    for (const name of spellings) {
      const text = `She smiles.\n<${name}>\n${secret}\n</${name}>`;
      expect(withoutSecretBlocks(text), name).not.toContain('Zorblax');
      expect(words(text), name).toBe('She smiles.');
      expect(words(`She smiles.\n<!-- <${name}>\n${secret}\n</${name}> -->`), name).toBe('She smiles.');
    }
  });
});
