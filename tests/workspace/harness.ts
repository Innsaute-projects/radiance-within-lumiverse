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
    build.onResolve({ filter: /inchat\/use-preset$/ }, () => ({ path: join(import.meta.dir, 'use-preset-stand-in.ts') }));
  },
};

export async function serve(minify = true) {
  const workspace = await buildWorkspace({ plugins: [standIns], minify });
  const built = await Bun.build({ entrypoints: [join(import.meta.dir, 'host-page.ts')], root, target: 'browser', format: 'esm',
    external: ['/scripts/world-info.js'], plugins: [standIns, upstreamPatches], throw: false });
  if (!built.success) throw new Error(built.logs.map(String).join('\n'));
  const script = await built.outputs[0]!.text();
  const page = `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Lumiverse stand-in</title>
    <style>:root{--lumiverse-bg:#16131d;--lumiverse-text:#eee;--lumiverse-text-dim:#aaa;--lumiverse-border:#ffffff22;--lumiverse-fill-subtle:#ffffff10}body{margin:0;background:#0d0b12;color:#eee;font:15px sans-serif}</style>
    <button id="opener">Open Radiance Within</button><textarea>Chat box</textarea><script type="module" src="/host-page.js"></script></html>`;
  const files: Record<string, [string, string]> = {
    '/': [page, 'text/html'], '/host-page.js': [script, 'text/javascript'], '/workspace.html': [workspace, 'text/html'], '/favicon.ico': ['', 'image/x-icon'],
  };
  const server = Bun.serve({ port: 0, hostname: '127.0.0.1', fetch(request) {
    const file = files[new URL(request.url).pathname];
    if (!file) return new Response('Not found', { status: 404 });
    return new Response(file[0], { headers: { 'Content-Type': `${file[1]}; charset=utf-8`, 'X-Content-Type-Options': 'nosniff' } });
  } });
  return { url: `http://127.0.0.1:${server.port}/`, size: Buffer.byteLength(workspace), workspace, stop: () => server.stop(true) };
}
