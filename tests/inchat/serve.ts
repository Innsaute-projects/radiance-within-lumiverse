// Builds the test page and serves it.
import { existsSync } from 'node:fs';
import { join } from 'node:path';

const root = join(import.meta.dir, '..', '..'), here = (name: string) => join(import.meta.dir, name);
/** The real core once it is written, unless RADIANCE_STAND_IN is set. */
export const realCore = !process.env.RADIANCE_STAND_IN && existsSync(join(root, 'src/core/view-core.ts'));
const standIns: Bun.BunPlugin = {
  name: 'stand-ins',
  setup(build) {
    build.onResolve({ filter: /\/client\.ts$/ }, () => ({ path: here('stand-in-client.ts') }));
    build.onResolve({ filter: /\/workspace-window\.ts$/ }, () => ({ path: here('stand-in-window.ts') }));
    if (!realCore) build.onResolve({ filter: /core\/view-core\.ts$/ }, () => ({ path: here('stand-in-core.ts') }));
  },
};

// Lumiverse's default dark theme, and a light one. `div { ... !important }` and the like stand for a person's own CSS.
const STYLE = `
:root { --lumiverse-primary: rgba(147,112,219,.9); --lumiverse-primary-015: rgba(147,112,219,.15); --lumiverse-primary-020: rgba(147,112,219,.2); --lumiverse-primary-050: rgba(147,112,219,.5); --lumiverse-primary-text: rgba(186,135,255,.95);
  --lumiverse-success: #22c55e; --lumiverse-warning: #f59e0b; --lumiverse-warning-015: rgba(245,158,11,.15); --lumiverse-bg: rgba(28,24,38,.95); --page: #14111c; --card: rgba(35,30,48,.6);
  --lumiverse-border: rgba(147,112,219,.12); --lumiverse-border-hover: rgba(147,112,219,.25); --lumiverse-text: rgba(255,255,255,.9); --lumiverse-text-muted: rgba(255,255,255,.65); --lumiverse-text-dim: rgba(255,255,255,.4);
  --lumiverse-fill-subtle: rgba(0,0,0,.1); --lumiverse-fill: rgba(0,0,0,.15); --lumiverse-fill-hover: rgba(0,0,0,.2); --lumiverse-radius: 8px; --lumiverse-font-family: -apple-system, "Segoe UI", "Noto Sans", sans-serif; }
:root.light { --lumiverse-bg: #fff; --page: #f3f1f7; --card: #fff; --lumiverse-text: rgba(20,16,30,.92); --lumiverse-text-muted: rgba(20,16,30,.65); --lumiverse-text-dim: rgba(20,16,30,.45); --lumiverse-border: rgba(90,60,160,.18); --lumiverse-border-hover: rgba(90,60,160,.35); --lumiverse-fill-subtle: rgba(90,60,160,.05); --lumiverse-fill-hover: rgba(90,60,160,.1); --lumiverse-primary-text: #6d43c0; }
* { box-sizing: border-box; } html, body { height: 100%; margin: 0; }
body { background: var(--page); color: var(--lumiverse-text); font: 14px/1.6 var(--lumiverse-font-family); overflow: hidden; }
#app { height: 100%; } .view { position: relative; display: flex; height: 100%; } .column { position: relative; flex: 1; display: flex; justify-content: center; min-width: 0; } .inner { display: flex; flex-direction: column; width: 100%; max-width: 884px; min-width: 0; }
.scroller { flex: 1; min-height: 0; overflow: auto; padding: 16px 12px; } .virtual { max-width: 860px; margin: auto; } .row { padding-bottom: 8px; }
.card { padding: 12px 16px; border: 1px solid var(--lumiverse-border); border-radius: 14px; background: var(--card); user-select: text; } .card.user { margin-left: 15%; }
.name { font-weight: 600; } .content p { margin: 6px 0; } ._proseDialogue_x { color: #d5b3ff; } [style*="color"] ._proseDialogue_x { color: inherit; } .spindle-message-tag-pending { padding: 6px 10px; font-size: 12px; opacity: .7; }
.composer { position: relative; z-index: 34; display: flex; flex-wrap: wrap; gap: 8px; padding: 10px 12px; } .composer textarea { flex: 1 1 260px; min-width: 0; height: 40px; background: var(--card); color: inherit; border: 1px solid var(--lumiverse-border); border-radius: 10px; }
.extras { display: flex; flex-wrap: wrap; gap: 6px; } .action { display: flex; align-items: center; gap: 6px; color: inherit; background: var(--card); border: 1px solid var(--lumiverse-border); border-radius: 8px; } .action svg { width: 14px; height: 14px; } [hidden] { display: none !important; }
.drawer { position: fixed; z-index: 9992; inset: 0 auto 0 0; width: min(420px, 100vw); display: none; flex-direction: column; background: var(--page); border-right: 1px solid var(--lumiverse-border); } .drawer.open { display: flex; } .drawer-title { padding: 12px 14px; font-weight: 600; } .drawer-body { flex: 1; overflow: auto; padding: 12px; }
.widget { position: fixed; z-index: 9980; cursor: grab; touch-action: none; user-select: none; } .widget-content { width: 100%; height: 100%; }
.backdrop { position: fixed; inset: 0; z-index: 10000; display: grid; place-items: center; background: #0009; } .modal { display: flex; flex-direction: column; background: var(--page); border: 1px solid var(--lumiverse-border); border-radius: 12px; overflow: hidden; } .modal-head { display: flex; justify-content: space-between; padding: 10px 16px; } .modal-body { overflow: auto; padding: 16px; }
button { text-transform: lowercase; letter-spacing: .3em; } #app header, #app strong { color: red; }`;

export async function serve() {
  const built = await Bun.build({ entrypoints: [here('page.ts')], root, target: 'browser', format: 'esm', external: ['/scripts/world-info.js'], plugins: [standIns], throw: false });
  if (!built.success) throw new Error(built.logs.map(String).join('\n'));
  const script = await built.outputs[0]!.text();
  const page = `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Lumiverse stand-in</title><style>${STYLE}</style>
    <div id="app"><div class="view" data-lumiverse-surface="chat-body"><div class="column" data-lumiverse-surface="chat-column"><div class="inner" data-lumiverse-surface="chat-column-inner">
      <div class="scroller"><div class="virtual"></div></div><div class="composer" data-component="InputArea"><span data-spindle-mount="chat_input_tools_left"></span><textarea placeholder="Message"></textarea><div class="extras"></div></div></div></div>
      <div data-spindle-mount="chat_sidebar_right" style="display:contents"></div></div>
    <aside class="drawer" data-lumiverse-surface="viewport-drawer"><div class="drawer-title"></div><div class="drawer-body"></div></aside></div><script type="module" src="/page.js"></script></html>`;
  const files: Record<string, [string, string]> = { '/': [page, 'text/html'], '/page.js': [script, 'text/javascript'], '/favicon.ico': ['', 'image/x-icon'] };
  const server = Bun.serve({ port: 0, hostname: '127.0.0.1', fetch(request) {
    const file = files[new URL(request.url).pathname];
    return file ? new Response(file[0], { headers: { 'Content-Type': `${file[1]}; charset=utf-8` } }) : new Response('Not found', { status: 404 });
  } });
  return { url: `http://127.0.0.1:${server.port}/`, stop: () => server.stop(true) };
}
