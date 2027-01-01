// Small text changes made to upstream's files while they are bundled. The files themselves stay as they are.
// Each patch must match exactly once, so an upstream update that moves the text stops the build instead of
// quietly dropping the change.
import { readFileSync } from 'node:fs';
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

/** Upstream's rules for the notices of Body State, and of Stamina and Mana after them: from the wound's comment to the next other notice's. */
const bodyNotices = /\/\* Your body needs looking after[^]*?(?=\/\* What a reply did to your name)/.exec(readFileSync(join(upstream, 'host-character-state.css'), 'utf8'))?.[0]
  ?? 'the rules of the Body State, Stamina and Mana notices, which no longer stand between these two comments';

/** Upstream's rule that sizes the World State window of a phone by the screen, with the safe area as its padding. */
const windowOverPage = /  #radiance-hud-window:not\(\.is-docked\) \{\n[^{}]*100vw !important[^{}]*\}\n/.exec(readFileSync(join(upstream, 'host.css'), 'utf8'))?.[0]
  ?? 'the rule that lays the World State window over a phone’s screen, which host.css no longer has in these words';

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
    find: `src="assets/radiance-sidebar-cat-doodle.webp"`,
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
   <div class="s-card-actions"><a class="btn primary" href="#devmode" data-nav="devmode">\${icon('code')}Open Dev mode</a></div>`,
    replace: '',
    why: 'Dev mode is not ported: no button to it',
  },
  {
    file: 'ui/story-panels.js',
    find: `Select Radiance Within Live, a fixed Radiance Within preset or your own preset made of [[tags]].`,
    replace: `Select a fixed Radiance Within preset.`,
    why: 'the live and [[tags]] presets are filled by Dev mode',
  },

  // The original offers its presets on the Preset page for the preset that Dev mode fills. Here the same card chooses
  // among the fixed ones, always: its button adds one to Lumiverse and selects it, as the banner's button does.
  {
    file: 'ui/story-panels.js',
    find: `const { presets, styles } = fixed ? { presets: [], styles: [] } : presetChoices();`,
    replace: `const presets = window.radianceWorkspace.presets(state.host?.presetName), styles = [];`,
    why: 'the versions come from the build, the one in use is the selected preset, and a style of its own is Dev mode\'s',
  },
  {
    file: 'ui/story-panels.js',
    find: `row('dev:use', 'Use this preset',`,
    replace: `row('release:use', 'Use this preset',`,
    why: 'a preset is selected in Lumiverse, not in Dev mode',
  },
  {
    file: 'ui/story-panels.js',
    find: `data-action="\${action}" data-id="\${esc(item.id)}"`,
    replace: `data-action="\${action}" data-preset="\${esc(item.label)}"`,
    why: 'the button says which preset it is for',
  },
  {
    file: 'ui/main.js',
    find: `useRelease?.({restore:name==='release:restore'});const outcome=result?.state;await checkRelease();if(RELEASE_RESULT[outcome])`,
    // The words are Dev mode's own for this button (ui/dev-mode.js, 'use').
    replace: `useRelease?.({restore:name==='release:restore',name:el.dataset.preset});const outcome=result?.state;if(outcome==='superseded')return;await checkRelease();if(name==='release:use'&&el.dataset.preset&&['added','selected'].includes(outcome))toast(el.dataset.preset+' is now in use. The next story request gets it.');else if(RELEASE_RESULT[outcome])`,
    why: 'the button says which preset it is for, and only the newest choice has something to say',
  },
  // The preset can change while the page is open: in another tab, on another device, in Lumiverse's own menu.
  {
    file: 'ui/main.js',
    find: `async function checkRelease(){let edited=false;try{edited=await state.host?.presetEdited?.()===true;}`,
    replace: `async function checkRelease(){let edited=false;try{const name=state.host?.presetName;edited=await state.host?.presetEdited?.()===true&&name;}`,
    why: 'the answer is kept with the preset it is about',
  },
  {
    file: 'ui/main.js',
    find: `if(releaseEdited&&mode==='release')`,
    replace: `if(releaseEdited&&releaseEdited===name&&mode==='release')`,
    why: 'the banner never names a preset that was not looked at',
  },
  {
    file: 'ui/main.js',
    find: `data-action="release:restore">`,
    replace: `data-action="release:restore" data-preset="\${esc(name)}">`,
    why: 'the preset the banner names is restored, whatever is in use by then',
  },
  {
    file: 'ui/main.js',
    find: `window.addEventListener('radiance-story-updated', () => {`,
    replace: `window.addEventListener('radiance-preset-changed', () => { void checkRelease().then(storyUpdated); });
window.addEventListener('radiance-story-updated', () => {`,
    why: 'src/workspace/boot.ts says when another preset is in use',
  },
  {
    file: 'host-state.js',
    find: `useRelease?.({ restore: options?.restore === true })`,
    replace: `useRelease?.({ restore: options?.restore === true, name: options?.name })`,
    why: 'the bridge hands on which preset was chosen',
  },

  // Saves go to the server.
  { file: 'ui/main.js', find: `state.lastSaved ? 'Saved in this browser' : 'Ready'`, replace: `state.lastSaved ? 'Saved in Lumiverse' : 'Ready'`, why: 'saves are kept by Lumiverse, not by the browser' },
  { file: 'ui/main.js', find: `Changes save automatically in this browser.`, replace: `Changes save automatically in Lumiverse.`, why: 'saves are kept by Lumiverse, not by the browser' },
  { file: 'ui/main.js', find: `This could not be changed. Your browser’s storage may be full.`, replace: `This could not be changed. Close the workspace and open it again.`, why: 'saves are kept by Lumiverse, not by the browser' },
  // The same words as TOO_LARGE in src/shared/contract.ts.
  { file: 'host-state.js', find: `Workspace too large for this browser. Export a copy.`, replace: `Workspace too large to save. Export a copy.`, why: 'saves are kept by Lumiverse, not by the browser' },

  // Words.
  say('ui/main.js', `and the SillyTavern preset that carries them.`, `and the Lumiverse preset that carries them.`),
  say('ui/main.js', `'SillyTavern did not select the preset. Pick “'+releaseName+'” in the Chat Completion presets.'`, `result?.message||'Lumiverse did not select the preset. Pick “'+(el.dataset.preset||releaseName)+'” in the presets.'`),
  say('ui/main.js', `Open Radiance from an active SillyTavern chat.`, `Open Radiance from an active Lumiverse chat.`),
  say('ui/story-panels.js', `import and select it in SillyTavern’s Chat Completion preset menu.`, `import and select it in Lumiverse’s preset menu.`),
  say('ui/story-panels.js', `card in Prompt Manager if you want colored dialogue.`, `card in the preset editor if you want colored dialogue.`),
  say('ui/story-panels.js', `card('SillyTavern preset', '',`, `card('Lumiverse preset', '',`),
  say('ui/story-panels.js', `<dt>Selected in SillyTavern</dt>`, `<dt>Selected in Lumiverse</dt>`),
  say('ui/story-panels.js', `Change it in SillyTavern’s own preset menu.`, `Change it in Lumiverse’s own preset menu.`),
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
  // Lumiverse's chat is as wide as the screen until it is set otherwise, so most players meet these two: they name the setting.
  {
    file: 'ui/world-dock.js',
    find: `A smaller size here or a narrower chat in SillyTavern’s settings makes room.`,
    replace: `To make room, choose a smaller size here, or a narrower Chat Width in Lumiverse’s settings, under Chat.`,
    why: 'names the setting that makes room',
  },
  {
    file: 'ui/world-dock.js',
    find: `opens the window. A narrower chat in SillyTavern’s settings makes room.`,
    replace: `opens the window. To make room, set Chat Width to Compact or Comfortable in Lumiverse’s settings, under Chat.`,
    why: 'names the setting that makes room',
  },
  // A preset made of [[tags]] (src/shared/tags-preset.ts).
  {
    file: 'ui/main.js',
    find: `\${name?\`The selected preset is “\${esc(name)}”, so\`:'Its preset is not selected, so'} story replies get none`,
    replace: `\${window.radianceWorkspace.presetNote()?esc(window.radianceWorkspace.presetNote())+' Until then':name?\`The selected preset is “\${esc(name)}”, so\`:'Its preset is not selected, so'} story replies get none`,
    why: 'nothing fills in the [[tags]] of such a preset here',
  },
  {
    file: 'host-world-card.js',
    find: `\${filled(data.presetName) ?`,
    replace: `\${data.presetNote ? \`\${esc(data.presetNote)} Until then\` : filled(data.presetName) ?`,
    why: 'nothing fills in the [[tags]] of such a preset here',
  },
  say('host-world-card.js', `in SillyTavern’s extension list`, `in Lumiverse’s extension list`),
  say('ui/world-dock.js', `SillyTavern’s side panel is open`, `Lumiverse’s side panel is open`),
  say('ui/dialogue-colors.js', `keeps it for the rest of that chat. With a fixed Radiance Within preset, also switch on its Dialogue Colors card in Prompt Manager.`, `keeps it for the rest of that chat. With a fixed Radiance Within preset, also switch on its Dialogue Colors card in the preset editor.`),
  say('ui/dialogue-colors.js', `the story uses your choice. With a fixed Radiance Within preset, also switch on its Dialogue Colors card in Prompt Manager.`, `the story uses your choice. With a fixed Radiance Within preset, also switch on its Dialogue Colors card in the preset editor.`),
  // On a phone upstream lays its window over the page itself. Here Lumiverse's floating widget fills the screen, or its
  // pop-up does, and the window fills that (inchat.css).
  {
    file: 'host.css',
    find: windowOverPage,
    replace: '',
    why: 'the window stands in a widget of Lumiverse’s, which is what fills the screen',
  },
  // The bar and the notices stand in a shadow root, which knows nothing of the page's #chat; character-bar.ts marks the last message's.
  {
    file: 'host-character-state.css',
    find: bodyNotices,
    replace: bodyNotices.replaceAll('#chat .last_mes ', '.is-last ').replaceAll('#chat ', ''),
    why: 'the notices stand in a shadow root',
  },
  {
    file: 'native-active-lore.js',
    find: `importWorldInfo = () => import('/scripts/world-info.js')`,
    replace: `importWorldInfo = async () => ({})`,
    why: 'Lumiverse has no such file; the core says which lorebooks are on',
  },
  // Only in bundles that take upstream's host files.
  say('host-buttons.js', `'not-selected': 'SillyTavern did not select the preset. Pick “Radiance Within Holo Alpha 1” in the Chat Completion presets.'`, `'not-selected': 'Lumiverse did not select the preset. Pick “Radiance Within Holo Alpha 1” in the presets.'`),
  say('host-buttons.js', `unavailable: 'SillyTavern did not select the preset. Pick “Radiance Within Holo Alpha 1” in the Chat Completion presets.'`, `unavailable: 'Lumiverse did not select the preset. Pick “Radiance Within Holo Alpha 1” in the presets.'`),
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
      build.onLoad({ filter: /[\\/]upstream[\\/].*\.(?:js|css)$/ }, async ({ path }) => {
        const file = relative(upstream, path).split(sep).join('/');
        // Stylesheets are bundled as text (src/frontend/inchat/css.d.ts).
        const text = await Bun.file(path).text(), loader = path.endsWith('.css') ? 'text' : 'js';
        if (!files.has(file)) return { contents: text, loader };
        const contents = applyPatches(file, text);
        applied.add(file);
        return { contents, loader };
      });
    },
  };
}

/** The plugin scripts/build.ts gives every bundle. */
export const upstreamPatches = patchPlugin();
