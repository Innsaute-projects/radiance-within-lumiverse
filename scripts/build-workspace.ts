// Puts upstream's workspace page (ui/index.html) into one HTML file. It runs in a sandboxed frame that loads
// nothing from the network, so its styles, script, fonts and pictures all travel inside it.
//
//   bun run scripts/build-workspace.ts [file]     writes it, by default to dist/assets/workspace.html
import { mkdir } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { RELEASES } from '#up/release/contract.js';
import { sizeGroups } from '#up/release/engine-format.js';
import { createVersionStore, loadBuiltinSources } from '#up/release/version-store.js';
import type { PresetSummary } from '../src/workspace/messages';
import { patches, patchPlugin } from './patches';

const root = join(import.meta.dir, '..');
const ui = join(root, 'upstream', 'ui');
const assets = join(root, 'src', 'workspace', 'assets');

// Upstream's two pictures are 1.6 and 1.9 MB PNGs. These copies were made once, with Pillow:
//   background.webp  radiance-background-clean.png as RGB, 1774 x 887, quality 80, method 6
//   cat.webp         radiance-sidebar-cat-doodle.png, 480 x 480 (shown at most 198 wide), quality 82, method 6
const BACKGROUND = 'assets/radiance-background-clean.png';

export interface WorkspaceBuildOptions {
  external?: string[];
  minify?: boolean;
  /** More plugins. */
  plugins?: Bun.BunPlugin[];
}

async function dataUri(path: string, type: string): Promise<string> {
  return `data:${type};base64,${Buffer.from(await Bun.file(path).arrayBuffer()).toString('base64')}`;
}

/** The fixed presets the Preset page offers for download, by the address it links to (ui/story-panels.js). */
async function presetFiles(): Promise<Record<string, string>> {
  const files: Record<string, string> = {};
  for (const { name } of RELEASES) {
    const bytes = await Bun.file(join(root, 'upstream', 'release', `${name}.json`)).arrayBuffer();
    files[`../release/${encodeURIComponent(name)}.json`] = Buffer.from(Bun.gzipSync(new Uint8Array(bytes), { level: 9 })).toString('base64');
  }
  return files;
}

/** The shipped presets as upstream's Dev mode lists and measures them. Here they are measured once, by the build. */
export async function presetSummaries(): Promise<PresetSummary[]> {
  const sources = new URL('../upstream/release/sources/', import.meta.url);
  const store = createVersionStore({ read: () => null, write() {}, loadBuiltin: () => loadBuiltinSources(sources, (url: URL) => fetch(url)) });
  await store.ensureLoaded();
  const { versions, builtinError } = store.state();
  if (builtinError || versions.length !== RELEASES.length) throw new Error(`The shipped presets could not be measured. ${builtinError ?? ''}`);
  return versions.map(({ label, note, stats, id }: any) => ({ label, note, stats, sizes: sizeGroups(store.get(id)) }));
}

/** Replaces the one place `find` stands at. */
function swap(text: string, find: string | RegExp, replace: string): string {
  const count = text.split(find).length - 1;
  if (count !== 1) throw new Error(`upstream/ui/index.html changed: ${find} was found ${count} times.`);
  return text.replace(find, () => replace);
}

async function styleSheet(name: string): Promise<string> {
  let css = await Bun.file(join(ui, name)).text();
  // Used twice, so it stands once in frame.css as a variable.
  css = css.replaceAll(`url('${BACKGROUND}')`, 'var(--radiance-background)');
  for (const [whole, path] of [...css.matchAll(/url\('([^')]+\.woff2)'\)/g)]) css = css.replace(whole, `url('${await dataUri(join(ui, path!), 'font/woff2')}')`);
  const left = /url\((?!\s*['"]?(?:data:|#))[^)]*\)/.exec(css);
  if (left) throw new Error(`upstream/ui/${name} loads ${left[0].slice(0, 100)}, which the sandboxed frame cannot.`);
  return css.replace(/<\/style/gi, '<\\/style');
}

async function script({ external = ['/scripts/world-info.js'], minify = true, plugins = [] }: WorkspaceBuildOptions): Promise<string> {
  const applied = new Set<string>();
  const patcher = patchPlugin(applied);
  const result = await Bun.build({
    entrypoints: [join(root, 'src/workspace/boot.ts')], root, target: 'browser', format: 'esm', minify, external,
    // scripts/build.ts passes the patches too; this copy of them reports what it changed.
    plugins: [...plugins.filter(plugin => plugin.name !== patcher.name), patcher],
    define: { RADIANCE_CAT: JSON.stringify(await dataUri(join(assets, 'cat.webp'), 'image/webp')), RADIANCE_FILES: JSON.stringify(await presetFiles()),
      RADIANCE_PRESETS: JSON.stringify(await presetSummaries()) },
    throw: false,
  });
  if (!result.success || result.outputs.length !== 1) throw new Error(`The workspace script did not build.\n${result.logs.map(String).join('\n')}`);
  const unused = new Set(patches.map(patch => patch.file).filter(file => file.startsWith('ui/') && !applied.has(file)));
  if (unused.size) throw new Error(`Patched files are no longer part of the workspace: ${[...unused].join(', ')}`);
  // Inside a script element "</script" ends it, and "<!--" followed by "<script" keeps it from ending.
  // Both only occur in strings and patterns, where \x3C means the same.
  return (await result.outputs[0]!.text()).replace(/<(?=!--|\/?script)/gi, '\\x3C');
}

export async function buildWorkspace(options: WorkspaceBuildOptions = {}): Promise<string> {
  let html = await Bun.file(join(ui, 'index.html')).text();
  // Lumiverse sets the encoding and viewport itself; the rest means nothing in a frame.
  html = html.replace(/^\s*<(?:meta|link rel="icon")[^>]*>\r?\n/gim, '');
  const sheets = [...html.matchAll(/<link rel="stylesheet" href="([^"]+)">/g)];
  if (!sheets.length) throw new Error('upstream/ui/index.html changed: no style sheets found.');
  for (const [tag, name] of sheets) html = swap(html, tag, `<style data-from="${name}">\n${await styleSheet(name!)}</style>`);
  const frameCss = swap(await Bun.file(join(root, 'src/workspace/frame.css')).text(), 'RADIANCE_BACKGROUND', await dataUri(join(assets, 'background.webp'), 'image/webp'));
  html = swap(html, '</head>', `<style data-from="frame.css">\n${frameCss}</style>\n</head>`);
  return swap(html, '<script type="module" src="main.js"></script>', `<script type="module">\n${await script(options)}\n</script>`);
}

if (import.meta.main) {
  const file = process.argv[2] ?? join(root, 'dist/assets/workspace.html');
  await mkdir(dirname(file), { recursive: true });
  const size = await Bun.write(file, await buildWorkspace());
  console.log(`${file}  ${(size / 1024).toFixed(0)} KiB`);
}
