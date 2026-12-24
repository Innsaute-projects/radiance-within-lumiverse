// Small text changes made to upstream's files while they are bundled. The files themselves stay as they are.
// Each patch must match exactly once, so an upstream update that moves the text stops the build instead of
// quietly dropping the change.
import { join, relative, sep } from 'node:path';

export interface Patch {
  /** Path inside upstream/. */
  file: string;
  find: string;
  replace: string;
  why: string;
}

const upstream = join(import.meta.dir, '..', 'upstream');

/** One phrase of upstream's that names SillyTavern where this port means Lumiverse. */
function say(file: string, find: string, replace: string): Patch {
  return { file, find, replace, why: 'names the app the reader is in' };
}

export const patches: readonly Patch[] = [
  // The page runs in a sandboxed frame: no query string, and no way to reach into the window around it.
  // src/workspace/boot.ts sets window.radianceWorkspace before main.js runs.
  {
    file: 'ui/main.js',
    find: `const nativeMode = new URLSearchParams(window.location.search).get('host') === '1';`,
    replace: `const nativeMode = true;`,
    why: 'the frame has no address to carry ?host=1',
  },
  {
    file: 'ui/main.js',
    find: `const startPage=new URLSearchParams(window.location.search).get('page');`,
    replace: `const startPage=window.radianceWorkspace?.page;`,
    why: 'the frame has no address to carry ?page=',
  },
  {
    file: 'ui/main.js',
    find: `window.parent.radianceWorkspaceFor?.(window)`,
    replace: `window.radianceWorkspace?.bridge`,
    why: 'the frame cannot reach its parent; the bridge is built inside it',
  },
  {
    file: 'ui/main.js',
    find: `src="assets/radiance-sidebar-cat-doodle.png"`,
    replace: `src="\${window.radianceWorkspace.cat}"`,
    why: 'the frame loads nothing from the network',
  },

  // Dev mode is not part of the port.
  {
    file: 'ui/main.js',
    find: ` {id:'devmode',title:'Dev mode',icon:'code',group:'preset',description:'Import new versions of your preset, read every section, and choose the one SillyTavern receives.'},\n`,
    replace: '',
    why: 'Dev mode is not ported: no page, no search result',
  },
  {
    file: 'ui/story-panels.js',
    find: `
   <div class="s-card-actions"><a class="btn primary" href="#devmode" data-nav="devmode">\${icon('code')}Open Dev mode</a></div>
   <p class="s-release-fallback">Prefer a fixed preset? Download one, then import and select it in SillyTavern’s Chat Completion preset menu. It always sends its own text; switch on its Dialogue Colors card in Prompt Manager if you want colored dialogue. \${RELEASES.map(item => \`<a href="../release/\${encodeURIComponent(item.name)}.json" download>\${icon('download')}\${esc(item.name)}</a>\`).join(' ')}</p>\`)`,
    replace: '`)',
    why: 'Dev mode is not ported, and the preset files are SillyTavern’s; the extension installs its own',
  },
  {
    file: 'ui/story-panels.js',
    find: `Select Radiance Within Live, a fixed Radiance Within preset or your own preset made of [[tags]].`,
    replace: `Select the Radiance Within preset.`,
    why: 'the live and [[tags]] presets need Dev mode',
  },

  // Saves go to the server.
  { file: 'ui/main.js', find: `state.lastSaved ? 'Saved in this browser' : 'Ready'`, replace: `state.lastSaved ? 'Saved' : 'Ready'`, why: 'saves are kept by Lumiverse, not by the browser' },
  { file: 'ui/main.js', find: `Changes save automatically in this browser.`, replace: `Changes save automatically.`, why: 'saves are kept by Lumiverse, not by the browser' },

  // Words.
  say('ui/main.js', `and the SillyTavern preset that carries them.`, `and the preset that carries them.`),
  say('ui/main.js', `'SillyTavern did not select the preset. Pick “'+releaseName+'” in the Chat Completion presets.'`, `'Lumiverse did not select the preset. Pick “'+releaseName+'” in its preset list.'`),
  say('ui/story-panels.js', `card('SillyTavern preset', '',`, `card('Lumiverse preset', '',`),
  say('ui/story-panels.js', `<dt>Selected in SillyTavern</dt>`, `<dt>Selected in Lumiverse</dt>`),
  say('ui/story-panels.js', `Change it in SillyTavern’s own preset menu.`, `Change it in Lumiverse’s own preset list.`),
  say('ui/story-panels.js', `selected in SillyTavern, so story replies do not receive it yet.`, `selected in Lumiverse, so story replies do not receive it yet.`),
  say('ui/story-panels.js', `selected in SillyTavern.</p>`, `selected in Lumiverse.</p>`),
  say('ui/abilities.js', `selected in SillyTavern`, `selected in Lumiverse`),
  say('ui/abilities.js', `lorebooks active in SillyTavern`, `lorebooks active in Lumiverse`),
  say('ui/blocks.js', `selected in SillyTavern`, `selected in Lumiverse`),
  say('ui/body-state.js', `selected in SillyTavern`, `selected in Lumiverse`),
  say('ui/bonds-panels.js', `selected in SillyTavern`, `selected in Lumiverse`),
  say('ui/family-tree.js', `selected in SillyTavern`, `selected in Lumiverse`),
  say('ui/npc-relationships.js', `selected in SillyTavern`, `selected in Lumiverse`),
  say('ui/quest-state.js', `selected in SillyTavern`, `selected in Lumiverse`),
  say('ui/reputation.js', `selected in SillyTavern`, `selected in Lumiverse`),
  say('ui/rivals.js', `selected in SillyTavern`, `selected in Lumiverse`),
  say('ui/seeds.js', `selected in SillyTavern`, `selected in Lumiverse`),
  say('ui/world-panels.js', `selected in SillyTavern`, `selected in Lumiverse`),
  say('ui/world-currency.js', `SillyTavern’s active lorebooks`, `Lumiverse’s active lorebooks`),
  say('ui/world-currency.js', `SillyTavern’s lorebook entries`, `Lumiverse’s lorebook entries`),
  say('ui/world-dock.js', `A smaller size here or a narrower chat in SillyTavern’s settings makes room.`, `A smaller size here or a narrower chat in Lumiverse’s settings makes room.`),
  say('ui/world-dock.js', `opens the window. A narrower chat in SillyTavern’s settings makes room.`, `opens the window. A narrower chat in Lumiverse’s settings makes room.`),
  say('ui/world-dock.js', `SillyTavern’s side panel is open`, `Lumiverse’s side panel is open`),
  say('ui/dialogue-colors.js', `keeps it for the rest of that chat. With a fixed Radiance Within preset, also switch on its Dialogue Colors card in Prompt Manager.`, `keeps it for the rest of that chat. Also switch on the Dialogue Colors block in the Radiance Within preset.`),
  say('ui/dialogue-colors.js', `the story uses your choice. With a fixed Radiance Within preset, also switch on its Dialogue Colors card in Prompt Manager.`, `the story uses your choice. Also switch on the Dialogue Colors block in the Radiance Within preset.`),
  // Only in bundles that take upstream's host files.
  say('host-buttons.js', `'not-selected': 'SillyTavern did not select the preset. Pick “Radiance Within Holo Alpha 1” in the Chat Completion presets.'`, `'not-selected': 'Lumiverse did not select the preset. Pick “Radiance Within Holo Alpha 1” in its preset list.'`),
  say('host-buttons.js', `unavailable: 'SillyTavern did not select the preset. Pick “Radiance Within Holo Alpha 1” in the Chat Completion presets.'`, `unavailable: 'Lumiverse did not select the preset. Pick “Radiance Within Holo Alpha 1” in its preset list.'`),
];

/** Applies the patches of one upstream file. Throws when one does not match exactly once. */
export function applyPatches(file: string, text: string, list: readonly Patch[] = patches): string {
  for (const patch of list) {
    if (patch.file !== file) continue;
    const count = text.split(patch.find).length - 1;
    if (count !== 1) {
      throw new Error(`Patch for upstream/${file} matched ${count} times, expected once (${patch.why}):\n${patch.find.trim().slice(0, 200)}`);
    }
    // A function, so that "$&" and the like in the new text mean nothing.
    text = text.replace(patch.find, () => patch.replace);
  }
  return text;
}

/** `applied` collects the files whose patches were used. */
export function patchPlugin(applied = new Set<string>()): Bun.BunPlugin {
  const files = new Set(patches.map(patch => patch.file));
  return {
    name: 'radiance-upstream-patches',
    setup(build) {
      build.onLoad({ filter: /[\\/]upstream[\\/].*\.js$/ }, async ({ path }) => {
        const file = relative(upstream, path).split(sep).join('/');
        const text = await Bun.file(path).text();
        if (!files.has(file)) return { contents: text, loader: 'js' };
        const contents = applyPatches(file, text);
        applied.add(file);
        return { contents, loader: 'js' };
      });
    },
  };
}

/** The plugin scripts/build.ts gives every bundle. */
export const upstreamPatches = patchPlugin();
