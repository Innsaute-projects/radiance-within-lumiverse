import { expect, test } from 'bun:test';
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

// The notices stand in a shadow root, which has no #chat: a rule that still asks for it never counts, and nothing says so.
test('every rule of the notices that asks for the page’s chat is patched', async () => {
  const css = await read('host-character-state.css'), patch = patches.find(item => item.file === 'host-character-state.css')!;
  // What is taken is the rules of the wounds and of Stamina and Mana, and of no other notice.
  expect(patch.find).toContain('.radiance-body-notice');
  expect(patch.find).toContain('.radiance-meter-notice');
  expect(patch.find).not.toMatch(/radiance-(rival|infamy|fame|quest)-/);
  // What stays are the margins of SillyTavern's document style.
  expect(applyPatches('host-character-state.css', css).replaceAll('body.documentstyle #chat ', '')).not.toMatch(/#chat|last_mes/);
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
