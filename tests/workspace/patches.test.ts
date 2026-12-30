import { expect, test } from 'bun:test';
import { mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Glob } from 'bun';
import { applyPatches, patches } from '../../scripts/patches';
import { TOO_LARGE } from '../../src/shared/contract';

const upstream = join(import.meta.dir, '../../upstream');
const read = (file: string) => Bun.file(join(upstream, file)).text();

test('every patch still matches upstream exactly once', async () => {
  for (const file of new Set(patches.map(patch => patch.file))) {
    const before = await read(file), after = applyPatches(file, before);
    expect(after).not.toBe(before);
    for (const patch of patches) if (patch.file === file && !patch.replace.includes(patch.find)) expect(after).not.toContain(patch.find);
  }
});

test('a patch that matches never or twice stops the build', () => {
  const patch = { file: 'a.js', find: 'one', replace: 'two', why: 'a test' };
  expect(applyPatches('a.js', 'one $&', [patch])).toBe('two $&');
  expect(applyPatches('b.js', 'nothing', [patch])).toBe('nothing');
  expect(() => applyPatches('a.js', 'nothing', [patch])).toThrow('matched 0 times');
  expect(() => applyPatches('a.js', 'one and one', [patch])).toThrow('matched 2 times');
  expect(applyPatches('a.js', 'one', [{ ...patch, replace: '$&$&' }])).toBe('$&$&');
});

test('main.js no longer looks at its address or its parent window', async () => {
  const main = applyPatches('ui/main.js', await read('ui/main.js'));
  expect(main).not.toContain('window.parent');
  expect(main).not.toContain('location.search');
  expect(main).not.toContain("id:'devmode'");
});

test('a workspace that is too large is refused in the same words on both sides', async () => {
  expect(applyPatches('host-state.js', await read('host-state.js'))).toContain(`if (serialized.length > MAX_CODE_UNITS) throw new Error('${TOO_LARGE}');`);
});

test('what the preset buttons answer does not speak of SillyTavern', async () => {
  const [words] = /export const RELEASE_MESSAGES[^]*?\n\}\);/.exec(applyPatches('host-buttons.js', await read('host-buttons.js')))!;
  expect(words).not.toContain('SillyTavern');
});

test('the warning beside Megumin Suite names Lumiverse’s extension list', async () => {
  const card = applyPatches('host-world-card.js', await read('host-world-card.js'));
  expect(card).toContain('<b>Megumin Suite is also switched on.</b> Switch it off in Lumiverse’s extension list, or the two will clash.');
  expect(card).not.toContain('SillyTavern');
});

test('no page speaks of SillyTavern or of what only stands there', async () => {
  // Never on a page of the port. Whatever upstream adds to this list has to be looked at.
  const unseen = [
    'Radiance Within needs a Chat Completion API. Switch the API type in SillyTavern first.', // useRelease never answers these two here
    'The preset file is missing from the extension’s release folder.',
    'Local example. In SillyTavern this page', // the page outside a chat window
    'Manage this browser’s local workspace.',
    '<p class="rail-note">Saved in this browser</p>', // Save & Close closes the window instead
    'This browser’s storage is full', // no store says so
    "const SYSTEM_NAME = 'SillyTavern System'",
    'globalThis.SillyTavern?.libs',
    // The card about Summaryception, an extension of SillyTavern's: `summaries` is never there.
    'SillyTavern’s Regex extension is off, so this has no effect.',
    'It works through a rule in SillyTavern’s Regex list',
  ];
  const left: string[] = [];
  // Dev mode is not part of the port; its file is only there because others import from it.
  for (const file of [...new Glob('ui/*.js').scanSync(upstream)].filter(file => file !== 'ui/dev-mode.js').sort()) {
    let text = applyPatches(file, await read(file)).replace(/^\s*\/\/.*$/gm, '').replace(/\s\/\/ .*$|\/\* .*? \*\//gm, '');
    for (const known of unseen) text = text.replaceAll(known, '');
    for (const [found] of text.matchAll(/.{0,40}(?:SillyTavern|Prompt Manager|Chat Completion|this browser(?!\.')|browser’s|extension folder|release folder).{0,40}/g)) left.push(`${file}: ${found}`);
  }
  expect(left).toEqual([]);
});

test('the wounds that replies told of, and the blood they count, come along with the notices', async () => {
  // Upstream's own function with our patch, beside its real neighbours.
  const code = applyPatches('ui/body-alerts.js', await read('ui/body-alerts.js')).replace(/from '\.\/([^']+)'/g, (_, file) => `from '${join(upstream, 'ui', file)}'`);
  const file = join(await mkdtemp(join(tmpdir(), 'rw-alerts-')), 'body-alerts.js');
  await Bun.write(file, code);
  const { bodyAlerts } = await import(file), { parseBodyReply, bodyReplyEntries, storedBody } = await import(join(upstream, 'ui/body-tracking.js'));
  const run = (blood: number, ...lines: string[]) => {
    const replies = lines.flatMap((line, index) => { const mes = `It goes on.\n\n<!--\n<Body_Update>\n${line}\n</Body_Update>\n-->`; return bodyReplyEntries({ mes, swipe_id: 0, send_date: `2026-12-29T10:0${index}:00Z` }, parseBodyReply(mes, { names: [] }), 0).map((entry: any) => ({ ...entry, index })); });
    const out = bodyAlerts(storedBody({ 'bodyState.trackers': [{ id: 'blood', label: 'Blood', value: blood, max: 5000 }] }), replies);
    return { stages: [...out.values()].map((alert: any) => alert.stage), told: [...out.told ?? []], drained: out.drained };
  };
  const cut = 'Left forearm: injured | bleeding | a cut';
  expect(run(5000, cut)).toEqual({ stages: [1], told: ['regions:left_arm'], drained: false });
  // Low before the story told of it: it counts once a wound takes more of it.
  expect(run(3300, cut)).toEqual({ stages: [2], told: ['regions:left_arm'], drained: true });
  expect(run(3300, 'Left forearm: injured | bandaged | a cut')).toEqual({ stages: [], told: [], drained: false });
  expect(run(5000, 'Blood: 3300/5000')).toMatchObject({ stages: [2], told: [], drained: true });
  expect(run(5000, 'Blood: 3300/5000', 'Blood: 5000/5000')).toMatchObject({ drained: false });
  // Told once, it stays open through replies that say nothing new, until it is looked after.
  expect(run(5000, cut, cut)).toMatchObject({ stages: [1], told: ['regions:left_arm'] });
  expect(run(5000, cut, 'Left forearm: injured | bandaged | bound')).toMatchObject({ stages: [1], told: [] });
});
