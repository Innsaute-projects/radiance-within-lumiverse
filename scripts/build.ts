// Builds dist/, which is committed: Lumiverse runs a tracked dist/ as it is (manager.service.ts,
// buildExtension), and could not build this source layout itself.
//
//   bun run scripts/build.ts
import { mkdir, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { buildWorkspace } from './build-workspace';
import { PICTURE } from '../src/shared/pictures';
import { upstreamPatches } from './patches';

const root = join(import.meta.dir, '..');
const at = (path: string) => join(root, path);

/** Specifiers the browser resolves at run time. */
const external = ['/scripts/world-info.js'];

function fail(message: string): never {
  console.error(`Build failed: ${message}`);
  process.exit(1);
}

async function bundle(entry: string, target: 'bun' | 'browser', minify: boolean): Promise<string> {
  const result = await Bun.build({
    entrypoints: [at(entry)], root, target, format: 'esm', minify, external, plugins: [upstreamPatches], throw: false,
  });
  if (!result.success) fail(`${entry}\n${result.logs.map(String).join('\n')}`);
  for (const log of result.logs) console.warn(String(log));
  const [output, ...others] = result.outputs;
  if (!output || others.length) fail(`${entry} gave ${result.outputs.length} files, expected one`);
  return output.text();
}

// Everything is built before anything is written, so a failure leaves the old dist/ whole.
const files: [path: string, content: string | ArrayBuffer][] = [
  ['dist/backend.js', await bundle('src/backend/index.ts', 'bun', false)],
  ['dist/frontend.js', await bundle('src/frontend/index.ts', 'browser', true)],
  ['dist/assets/workspace.html', await buildWorkspace()],
];
// The pictures of the Body State notices, as they are.
const notice = await Bun.file(at('src/frontend/inchat/body-notice.css')).text();
for (const name of new Set([...notice.matchAll(PICTURE)].map(match => match[1]!))) files.push([`dist/assets/${name}`, await Bun.file(at(`src/frontend/inchat/pictures/${name}`)).arrayBuffer()]);

await rm(at('dist'), { recursive: true, force: true });
await mkdir(at('dist/assets'), { recursive: true });
for (const [path, content] of files) {
  const size = await Bun.write(at(path), content);
  console.log(`${path}  ${(size / 1024).toFixed(1)} KiB`);
}
