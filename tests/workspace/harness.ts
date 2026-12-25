// Builds the workspace and the test page around it, and serves both.
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { buildWorkspace } from '../../scripts/build-workspace';
import { upstreamPatches } from '../../scripts/patches';

const root = join(import.meta.dir, '..', '..');

/** The real core once it is written, unless RADIANCE_STAND_IN is set. */
export const realCore = !process.env.RADIANCE_STAND_IN && existsSync(join(root, 'src/core/view-core.ts'));

export const standIns: Bun.BunPlugin = {
  name: 'stand-ins',
  setup(build) {
    if (!realCore) build.onResolve({ filter: /core\/view-core$/ }, () => ({ path: join(import.meta.dir, 'stand-in-core.ts') }));
    build.onResolve({ filter: /inchat\/(?:dock-room|dialogue)$/ }, () => ({ path: join(import.meta.dir, 'chat-page-stand-in.ts') }));
    build.onResolve({ filter: /inchat\/use-preset$/ }, () => ({ path: join(import.meta.dir, 'use-preset-stand-in.ts') }));
  },
};

async function bundle(file: string): Promise<string> {
  const built = await Bun.build({ entrypoints: [join(import.meta.dir, file)], root, target: 'browser', format: 'esm',
    external: ['/scripts/world-info.js', '/upstream/*'], plugins: [standIns, upstreamPatches], throw: false });
  if (!built.success) throw new Error(built.logs.map(String).join('\n'));
  return built.outputs[0]!.text();
}

const page = (title: string, style: string, body: string) => `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title}</title>
  <style>${style}body{margin:0;background:#0d0b12;color:#eee;font:15px sans-serif}</style>${body}</html>`;

export async function serve(minify = true) {
  const workspace = await buildWorkspace({ plugins: [standIns], minify });
  const files: Record<string, [string, string]> = {
    '/': [page('Lumiverse stand-in', ':root{--lumiverse-bg:#16131d;--lumiverse-text:#eee;--lumiverse-text-dim:#aaa;--lumiverse-border:#ffffff22;--lumiverse-fill-subtle:#ffffff10}',
      '<button id="opener">Open Radiance Within</button><textarea>Chat box</textarea><script type="module" src="/host-page.js"></script>'), 'text/html'],
    // What of SillyTavern's own styles reaches upstream's window.
    '/original': [page('SillyTavern stand-in', '*,::before,::after{box-sizing:border-box}.menu_button{cursor:pointer}',
      '<link rel="stylesheet" href="/upstream/host.css"><div id="extensions_settings2"></div><textarea>Chat box</textarea><script type="module" src="/upstream-page.js"></script>'), 'text/html'],
    '/host-page.js': [await bundle('host-page.ts'), 'text/javascript'], '/upstream-page.js': [await bundle('upstream-page.ts'), 'text/javascript'],
    '/workspace.html': [workspace, 'text/html'], '/favicon.ico': ['', 'image/x-icon'],
  };
  const server = Bun.serve({ port: 0, hostname: '127.0.0.1', async fetch(request) {
    const path = decodeURIComponent(new URL(request.url).pathname), file = files[path];
    if (path.startsWith('/upstream/') && !path.includes('..')) {
      const found = Bun.file(join(root, path));
      return await found.exists() ? new Response(found) : new Response('Not found', { status: 404 });
    }
    if (!file) return new Response('Not found', { status: 404 });
    return new Response(file[0], { headers: { 'Content-Type': `${file[1]}; charset=utf-8`, 'X-Content-Type-Options': 'nosniff' } });
  } });
  return { url: `http://127.0.0.1:${server.port}/`, size: Buffer.byteLength(workspace), workspace, stop: () => server.stop(true) };
}
