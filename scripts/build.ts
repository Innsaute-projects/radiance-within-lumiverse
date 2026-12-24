// Builds dist/, which is committed: Lumiverse runs a tracked dist/ as it is (manager.service.ts,
// buildExtension), and could not build this source layout itself.
//
//   bun run scripts/build.ts
import { existsSync } from 'node:fs';
import { mkdir, rm } from 'node:fs/promises';
import { join } from 'node:path';

const root = join(import.meta.dir, '..');
const at = (path: string) => join(root, path);

/** Specifiers the browser resolves at run time. */
const external = ['/scripts/world-info.js'];

function fail(message: string): never {
  console.error(`Build failed: ${message}`);
  process.exit(1);
}

const required = ['src/backend/index.ts', 'src/frontend/index.ts', 'scripts/build-workspace.ts', 'scripts/patches.ts'];
const missing = required.filter(path => !existsSync(at(path)));
if (missing.length) fail(`not written yet: ${missing.join(', ')}`);

// scripts/patches.ts exports the plugin under a name of its own; take whatever looks like one.
const patches: Record<string, unknown> = await import(at('scripts/patches.ts'));
const plugins = Object.values(patches).filter((value): value is Bun.BunPlugin =>
  !!value && typeof value === 'object' && typeof (value as Bun.BunPlugin).setup === 'function');
if (!plugins.length) fail('scripts/patches.ts exports no Bun plugin');

async function bundle(entry: string, target: 'bun' | 'browser', minify: boolean): Promise<string> {
  const result = await Bun.build({
    entrypoints: [at(entry)], root, target, format: 'esm', minify, external, plugins, throw: false,
  });
  if (!result.success) fail(`${entry}\n${result.logs.map(String).join('\n')}`);
  for (const log of result.logs) console.warn(String(log));
  const [output, ...others] = result.outputs;
  if (!output || others.length) fail(`${entry} gave ${result.outputs.length} files, expected one`);
  return output.text();
}

const { buildWorkspace } = await import(at('scripts/build-workspace.ts'));
if (typeof buildWorkspace !== 'function') fail('scripts/build-workspace.ts has no buildWorkspace()');

// Everything is built before anything is written, so a failure leaves the old dist/ whole.
const files: [path: string, text: string][] = [
  ['dist/backend.js', await bundle('src/backend/index.ts', 'bun', false)],
  ['dist/frontend.js', await bundle('src/frontend/index.ts', 'browser', true)],
];
const workspace: unknown = await buildWorkspace({ plugins, external, minify: true }).catch((error: unknown) =>
  fail(`workspace: ${error instanceof AggregateError ? error.errors.map(String).join('\n') : String(error)}`));
if (typeof workspace !== 'string' || !workspace.trim()) fail('buildWorkspace() returned no page');
files.push(['dist/assets/workspace.html', workspace]);

await rm(at('dist'), { recursive: true, force: true });
await mkdir(at('dist/assets'), { recursive: true });
for (const [path, text] of files) {
  const size = await Bun.write(at(path), text);
  console.log(`${path}  ${(size / 1024).toFixed(1)} KiB`);
}
