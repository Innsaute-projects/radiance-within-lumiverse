// The "Radiance Within" drawer tab: the extension's home. It opens the windows and the workspace's pages, says whether
// the trackers run in this chat and what they still need, and holds this port's own switches.
import type { SpindleFrontendContext } from 'lumiverse-spindle-types';
import { quickPages } from '#up/host-buttons.js';
import { esc, icon } from '#up/ui/ui.js';
import type { RadianceClient } from '../../shared/contract.ts';
import { dockChoices, type Dock } from './dock.ts';
import { styledRoot } from './styles.ts';

export const TAB_ICON = icon('spark', '').replace('width="20" height="20"', 'width="20" height="20" xmlns="http://www.w3.org/2000/svg"');

/** What each permission is for, in the words of the person who has to give it. */
export const PERMISSIONS: Record<string, string> = {
  chats: 'To know which chat is open and whose story it is.',
  chat_mutation: 'To read the replies, and to keep the hidden updates out of the saved text.',
  generation: 'To notice when a reply starts and ends.',
  interceptor: 'To tell each reply what the story has tracked so far. Without it nothing is tracked.',
  presets: 'To add, check and select the Radiance Within preset.',
  characters: 'To keep each character’s story apart and read their names.',
  personas: 'To know your character’s name.',
  world_books: 'To read the active lorebook entries for Abilities and currencies.',
  ui_panels: 'To show World State in a window of its own and beside the chat. Without it, it opens as a pop-up.',
};
const PAGE_ICONS: Record<string, string> = { abilities: 'wand', family: 'tree', layout: 'home', reputation: 'flag', rivals: 'shield', relationships: 'users', notebook: 'book' };

export interface DrawerOptions {
  ctx: SpindleFrontendContext; client: RadianceClient; dock: Dock;
  /** `drawer`: where Lumiverse's drawer stands now, over everything that floats. */
  openWorld(drawer: { left: number; right: number }): void;
  openPage(page: string | null): void;
  turnOn(): Promise<string>;
}
export interface Drawer { refresh(): void; dispose(): void }

export function createDrawer({ ctx, client, dock, openWorld, openPage, turnOn }: DrawerOptions): Drawer {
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
  // A switch shows what you chose until the backend has confirmed it.
  let vault: boolean | null = null;

  function stateHtml(): string {
    const core = client.core;
    if (!core) return `<section class="state" role="status"><strong>Connecting…</strong><p>Waiting for the Radiance Within backend.</p></section>`;
    const { chatId, presetActive, presetName } = core.snapshot.context;
    const outcome = `<p class="said" role="status"${said ? '' : ' hidden'}>${esc(said)}</p>`;
    if (!chatId) return `<section class="state"><strong>No chat is open</strong><p>Open a chat to see its story. The workspace opens without one too, with the settings new chats start from.</p>${outcome}</section>`;
    if (presetActive) return `<section class="state is-on"><strong>On in this chat</strong><p>It runs with the preset “${esc(presetName ?? 'Radiance Within')}”.</p>${outcome}</section>`;
    return `<section class="state is-off"><strong>Off in this chat</strong><p>${presetName ? `This chat uses the preset “${esc(presetName)}”.` : 'The Radiance Within preset is not in use.'} Story replies update nothing until a Radiance Within preset is in use.</p>
      <button type="button" class="btn is-main" data-do="preset" data-key="preset"${busy ? ' disabled' : ''}>${icon('power')}Use the Radiance Within preset</button>${outcome}</section>`;
  }
  const row = (key: string, on: boolean, title: string, text: string) => `<div class="row"><div><strong id="label-${key}">${title}</strong><p class="hint">${text}</p></div><button type="button" class="switch" role="switch" aria-checked="${on}" aria-labelledby="label-${key}" data-do="${key}" data-key="${key}"></button></div>`;
  function dockHtml(): string {
    const { on, side } = dockChoices(client), room = on ? dock.room() : 'panel';
    const note = !client.core?.snapshot.context.chatId ? '' : room === 'none' ? '<p class="hint" role="status">There is no room beside the chat on this screen. World State opens as a window instead.</p>'
      : room === 'refused' ? '<p class="hint" role="status">Lumiverse did not allow the panel. It needs the “ui_panels” permission.</p>' : '';
    const choice = (id: string, label: string) => `<button type="button" class="btn" data-do="side" data-side="${id}" data-key="side-${id}" aria-pressed="${side === id}">${label}</button>`;
    return `${row('dock', on, 'Open in the Background', 'Keeps World State open beside the chat, in every chat.')}${on ? `<div class="sides" role="group" aria-label="Side">${choice('left', 'Left of the chat')}${choice('right', 'Right of the chat')}</div>${note}` : ''}`;
  }
  function draw() {
    if (disposed) return;
    const core = client.core, values = core?.values() ?? {}, kept = vault ?? core?.snapshot.settings.vault !== false;
    const pages = (quickPages(values) as { id: string; title: string }[]).map(({ id, title }) => `<button type="button" class="page" data-do="page" data-page="${esc(id)}" data-key="page-${esc(id)}">${icon(PAGE_ICONS[id] ?? 'spark')}<span>${esc(title)}</span></button>`).join('');
    const html = `${stateHtml()}
      ${missing.length ? `<section class="missing"><h3>Not allowed yet</h3><ul>${missing.map(name => `<li><strong>${esc(name)}</strong><p>${esc(PERMISSIONS[name] ?? 'Radiance Within asks for this permission.')}</p></li>`).join('')}</ul><button type="button" class="btn" data-do="allow" data-key="allow"${asking ? ' disabled' : ''}>Allow ${missing.length === 1 ? 'it' : 'them'}…</button></section>` : ''}
      <section><h3>Windows</h3><div class="windows"><button type="button" class="btn is-main" data-do="world" data-key="world">${icon('globe')}World State</button><button type="button" class="btn" data-do="page" data-page="" data-key="workspace">${icon('external')}Open workspace</button></div></section>
      ${pages ? `<section><h3>Quick access</h3><div class="pages">${pages}</div></section>` : ''}
      <section>${dockHtml()}</section>
      <section>${row('vault', kept, 'Keep hidden updates out of the saved replies', 'What a reply notes for the trackers is stored beside the message instead of in its text, so lorebooks and long-term memory never read it.')}</section>`;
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
    const { do: what, page: name, side } = button.dataset;
    if (what === 'world') openWorld((tab.root.closest('[data-lumiverse-surface]') ?? tab.root).getBoundingClientRect());
    else if (what === 'page') openPage(name || null);
    else if (what === 'preset') void use();
    else if (what === 'allow') void allow();
    else if (what === 'dock') { client.core?.setDock({ on: !dockChoices(client).on }); dock.place(); draw(); }
    else if (what === 'side') { client.core?.setDock({ side }); dock.place(); draw(); }
    else if (what === 'vault') {
      if (!client.core) return;
      vault = button.getAttribute('aria-checked') !== 'true';
      client.send({ type: 'rw:settings-patch', clientId: client.clientId, patch: { vault } });
      draw();
    }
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
    dock.place();
  }

  const undo = [
    client.onChange(what => {
      if (what === 'settings') vault = null;
      if (what === 'chat' || what === 'context') { if (what === 'chat') said = ''; void check(); }
      if (what !== 'messages' && what !== 'generating') refresh();
    }),
    tab.onActivate(() => { void check(); draw(); }),
  ];
  draw();
  void check();
  return { refresh, dispose() { disposed = true; clearTimeout(timer); for (const stop of undo) stop(); tab.destroy(); } };
}
