// The "Radiance Within" drawer tab. It stands in for upstream's entry in SillyTavern's Extensions panel ("Open Radiance
// Within") and has what its two buttons at the message box open. It also says whether the trackers run in this chat, and
// which of Lumiverse's permissions they still need.
import type { SpindleFrontendContext } from 'lumiverse-spindle-types';
import { quickPages } from '#up/host-buttons.js';
import { esc, icon } from '#up/ui/ui.js';
import type { RadianceClient } from '../../shared/contract.ts';
import { PAGE_ICONS } from './buttons.ts';
import { styledRoot } from './styles.ts';
import { tagsNote } from './tags-notice.ts';
import type { OpenedFrom } from './world-window.ts';

export const TAB_ICON = icon('spark', '').replace('width="20" height="20"', 'width="20" height="20" xmlns="http://www.w3.org/2000/svg"');

/** What each permission is for, in the words of the person who has to give it. */
export const PERMISSIONS: Record<string, string> = {
  chats: 'To know which chat is open and whose story it is.',
  chat_mutation: 'To read the replies.',
  generation: 'To notice when a reply starts and ends.',
  interceptor: 'To tell each reply what the story has tracked so far. Without it nothing is tracked.',
  presets: 'To add, check and select the Radiance Within preset.',
  characters: 'To keep each character’s story apart and read their names.',
  personas: 'To know your character’s name.',
  world_books: 'To read the active lorebook entries for Abilities, currencies, Planted Seeds and Fame & Infamy.',
  ui_panels: 'To show World State in a window of its own. Without it, it opens as a pop-up.',
  regex_scripts: 'To keep hidden blocks, and the secrets in them, out of Lumiverse’s long-term memory. It only matters with “Vectorize chat messages” on.',
};

export interface DrawerOptions {
  ctx: SpindleFrontendContext; client: RadianceClient;
  toggleWorld(from: OpenedFrom): void;
  openPage(page: string | null, from?: HTMLElement): void;
  /** Selects the preset and returns the outcome in plain words. */
  turnOn(): Promise<string>;
}
export interface Drawer { refresh(): void; dispose(): void }

export function createDrawer({ ctx, client, toggleWorld, openPage, turnOn }: DrawerOptions): Drawer {
  const tab = ctx.ui.registerDrawerTab({
    id: 'radiance-within', title: 'Radiance Within', shortName: 'Radiance', headerTitle: 'Radiance Within', iconSvg: TAB_ICON,
    description: 'World State, Quick access and the workspace of your story',
    keywords: ['world state', 'inventory', 'bonds', 'quests', 'body state', 'family tree', 'rivals', 'notebook', 'tracker', 'roleplay'],
  });
  const host = document.createElement('div');
  tab.root.append(host);
  const shadow = styledRoot(host, 'drawer'), page = document.createElement('div');
  page.className = 'tab';
  shadow.append(page);

  let missing: string[] = [], said = '', busy = false, asking = false, drawn = '', timer: ReturnType<typeof setTimeout> | undefined, disposed = false;

  function stateHtml(): string {
    const core = client.core;
    if (!core) return `<section class="state" role="status"><strong>Connecting…</strong><p>Waiting for the Radiance Within backend.</p></section>`;
    const { chatId, presetActive, presetName } = core.snapshot.context;
    const outcome = `<p class="said" role="status"${said ? '' : ' hidden'}>${esc(said)}</p>`;
    if (!chatId) return `<section class="state"><strong>No chat is open</strong><p>Open a chat to see its story. The workspace opens without one too, with the settings new chats start from.</p>${outcome}</section>`;
    if (presetActive) return `<section class="state is-on"><strong>On in this chat</strong><p>It runs with the preset “${esc(presetName ?? 'Radiance Within')}”.</p>${outcome}</section>`;
    const note = tagsNote(client);
    return `<section class="state is-off"><strong>Off in this chat</strong><p>${note ? esc(note) : presetName ? `This chat uses the preset “${esc(presetName)}”.` : 'The Radiance Within preset is not in use.'} Story replies update nothing until a Radiance Within preset is in use.</p>
      <button type="button" class="btn is-main" data-do="preset" data-key="preset"${busy ? ' disabled' : ''}>${icon('power')}Use the Radiance Within preset</button>${outcome}</section>`;
  }
  function draw() {
    if (disposed) return;
    const values = client.core?.values() ?? {};
    const pages = (quickPages(values) as { id: string; title: string }[]).map(({ id, title }) => `<button type="button" class="page" data-do="page" data-page="${esc(id)}" data-key="page-${esc(id)}">${icon(PAGE_ICONS[id] ?? 'spark')}<span>${esc(title)}</span></button>`).join('');
    const html = `${stateHtml()}
      ${missing.length ? `<section class="missing"><h3>Not allowed yet</h3><ul>${missing.map(name => `<li><strong>${esc(name)}</strong><p>${esc(PERMISSIONS[name] ?? 'Radiance Within asks for this permission.')}</p></li>`).join('')}</ul><button type="button" class="btn" data-do="allow" data-key="allow"${asking ? ' disabled' : ''}>Allow ${missing.length === 1 ? 'it' : 'them'}…</button></section>` : ''}
      <section><div class="windows"><button type="button" class="btn is-main" data-do="page" data-page="" data-key="workspace">${icon('external')}Open Radiance Within</button><button type="button" class="btn" data-do="world" data-key="world">${icon('globe')}World State</button></div></section>
      ${pages ? `<section><h3>Quick access</h3><div class="pages">${pages}</div></section>` : ''}`;
    if (html === drawn) return;
    drawn = html;
    const focus = (shadow.activeElement as HTMLElement | null)?.dataset.key;
    page.innerHTML = html;
    if (focus) page.querySelector<HTMLElement>(`[data-key="${CSS.escape(focus)}"]`)?.focus({ preventScroll: true });
  }
  function refresh() { timer ??= setTimeout(() => { timer = undefined; draw(); }, 40); }
  async function check() {
    if (!client.core) return;
    try { missing = await client.call('missingPermissions'); } catch { /* As known before. */ }
    refresh();
  }

  page.addEventListener('click', event => {
    const button = (event.target as Element).closest<HTMLElement>('[data-do]');
    if (!button) return;
    const { do: what, page: name } = button.dataset;
    if (what === 'world') toggleWorld({ button, drawer: (tab.root.closest('[data-lumiverse-surface]') ?? tab.root).getBoundingClientRect() });
    else if (what === 'page') openPage(name || null, button);
    else if (what === 'preset') void use();
    else if (what === 'allow') void allow();
  });
  async function use() {
    if (busy) return;
    busy = true; said = 'Switching to the preset…'; draw();
    said = await turnOn();
    busy = false; draw();
  }
  async function allow() {
    asking = true; draw();
    try { await ctx.permissions.request(missing, { reason: 'Radiance Within keeps track of your story. The drawer tab says what each permission is for.' }); } catch { /* Refused: the list stays. */ }
    asking = false;
    await check();
  }

  const undo = [
    client.onChange(what => {
      if (what === 'chat' || what === 'context') { if (what === 'chat') said = ''; void check(); }
      if (what !== 'messages' && what !== 'generating') refresh();
    }),
    tab.onActivate(() => { void check(); draw(); }),
    // Given or taken in Lumiverse's own list: the host tells the backend first, so its answer is right by now.
    ctx.events.on('SPINDLE_PERMISSION_CHANGED', (change: any) => { if (change?.extensionId === ctx.host?.extensionInstallationId) void check(); }),
  ];
  draw();
  void check();
  return { refresh, dispose() { disposed = true; clearTimeout(timer); for (const stop of undo) stop(); tab.destroy(); } };
}
