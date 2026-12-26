// Which of the original's script files the port runs, for the numbers and tables in CHANGES.md.
//
//   scripts/bun.sh scripts/used.ts
import { join } from 'node:path';
import { Glob } from 'bun';
import { patchPlugin } from './patches';

const root = join(import.meta.dir, '..'), used = new Set<string>(), patched = new Set<string>();
for (const [entry, target] of [['backend/index.ts', 'bun'], ['frontend/index.ts', 'browser'], ['workspace/boot.ts', 'browser']] as const) {
  const result = await Bun.build({
    entrypoints: [join(root, 'src', entry)], root, target, external: ['/scripts/world-info.js'], plugins: [patchPlugin(patched)], metafile: true,
    define: { RADIANCE_CAT: '""', RADIANCE_FILES: '{}', RADIANCE_PRESETS: '[]' },
  });
  for (const path of Object.keys(result.metafile!.inputs)) { const file = /(?:^|\/)upstream\/(.*\.js)$/.exec(path)?.[1]; if (file) used.add(file); }
}
const all = [...new Glob('**/*.js').scanSync(join(root, 'upstream'))].filter(file => !file.startsWith('dev/')).sort();
console.log(`${used.size} of ${all.length} script files run in the port.\nNot used: ${all.filter(file => !used.has(file)).join(', ')}`);
