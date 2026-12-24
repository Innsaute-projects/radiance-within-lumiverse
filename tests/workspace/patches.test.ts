import { expect, test } from 'bun:test';
import { join } from 'node:path';
import { applyPatches, patches } from '../../scripts/patches';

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
