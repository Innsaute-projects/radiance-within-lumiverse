// A make-believe Lumiverse page: a chat whose rows come and go, a drawer, floating widgets, mounts and pop-ups,
// with the parts of `ctx` that the in-chat code uses. It behaves as Lumiverse's documentation and page do, in little.
import type { StMessage } from '../../src/shared/contract.ts';

type Handler = (payload: any) => void;
const $ = <T extends HTMLElement>(selector: string) => document.querySelector<T>(selector)!;
const make = (tag: string, className = '', parent?: Element) => { const node = document.createElement(tag); node.className = className; parent?.append(node); return node; };

// ------------------------------------------------------------ how a message is drawn --
// As Lumiverse 1.3 does it: tag interceptors first, then Markdown, then a sanitizer that drops unknown tags and
// keeps their text. Only what matters to hidden blocks and dialogue colours is here.
interface Interceptor { tagName: string; removeFromMessage?: boolean; displaySlot?(payload: { content: string }): { key: string } | null }
export const interceptors = new Set<Interceptor>();
const EXTENSION = 'rw-test';
export function strip(text: string, streaming: boolean): string {
  for (const { tagName, removeFromMessage, displaySlot } of interceptors) {
    if (removeFromMessage === false) continue;
    text = text.replace(new RegExp(`<${tagName}\\b([^>]*)>([\\s\\S]*?)</${tagName}>`, 'gi'), (_all, _attributes, content) => { const slot = displaySlot?.({ content }); return slot ? `<span data-spindle-tag-display="${EXTENSION}" data-spindle-tag-display-key="${slot.key}" style="display:block;width:100%;aspect-ratio:10;"></span>` : ''; });
    if (streaming) text = text.replace(new RegExp(`<${tagName}\\b([^>]*)>[\\s\\S]*$`, 'i'), `<div class="spindle-message-tag-pending" data-spindle-extension-id="${EXTENSION}">Radiance Within is processing this part of the message...</div>`);
  }
  return text;
}
export function draw(text: string, streaming: boolean): string {
  const lines = strip(text, streaming).replace(/[“”]/g, '"').replace(/[‘’]/g, "'").split('\n'), blocks: string[] = [];
  let open: string[] = [];
  const close = () => { if (open.length) blocks.push(`<p>${inline(open.join('\n'))}</p>`); open = []; };
  for (let i = 0; i < lines.length; i++) {
    if (/^ {0,3}<!--/.test(lines[i]!)) {
      // A comment at the start of a line runs to its end, or to the end of the message.
      close();
      const from = i;
      while (i < lines.length && !lines[i]!.includes('-->')) i++;
      blocks.push(lines.slice(from, i + 1).join('\n'));
    } else if (!lines[i]!.trim()) close();
    else open.push(lines[i]!);
  }
  close();
  const page = new DOMParser().parseFromString(blocks.join('\n'), 'text/html');
  for (const node of [...page.body.querySelectorAll('*')]) if (/_|^(?:BLOCKS|NOTEBOOK|SCRIPT)$/.test(node.tagName)) node.replaceWith(...node.childNodes);
  return page.body.innerHTML;
}
const inline = (text: string) => text
  // Inside a paragraph only a whole comment is one; another is text.
  .replace(/<!--(?![\s\S]*?-->)/g, '&lt;!--')
  .replace(/<font color="([^"]*)">/g, '<span style="color:$1">').replace(/<\/font>/g, '</span>')
  .replace(/(?<![=\w])"([^"<>\n]+)"/g, '<span class="_proseDialogue_x">&quot;$1&quot;</span>').replace(/\*([^*\n]+)\*/g, '<em>$1</em>').replace(/\n/g, '<br>');

// ------------------------------------------------------------------ the chat --
const rows = new Map<string, { row: HTMLElement; content: HTMLElement; text: string }>();
const records: { id: string; wrapper: Element }[] = [];
const list = () => $('.virtual');
export const chatView = {
  /** Puts a message on the page, as scrolling does. What extensions put in it comes back a moment later. */
  mount(message: StMessage, text = message.mes, streaming = false) {
    let known = rows.get(message.lumiId);
    if (!known) {
      const row = make('div', 'row'), card = make('div', `card ${message.is_user ? 'user' : 'character'}`, row);
      row.dataset.messageId = card.dataset.messageId = message.lumiId;
      card.dataset.component = 'BubbleMessage';
      make('div', 'name', card).textContent = message.name;
      const content = make('div', 'content', card);
      content.dataset.component = 'MessageContent';
      row.dataset.order = String(order.indexOf(message.lumiId));
      const after = [...list().children].find(other => Number((other as HTMLElement).dataset.order) > Number(row.dataset.order));
      list().insertBefore(row, after ?? null);
      rows.set(message.lumiId, known = { row, content, text: '' });
      setTimeout(() => { for (const record of records) if (record.id === message.lumiId && row.isConnected && !row.contains(record.wrapper)) row.append(record.wrapper); }, 30);
    }
    // What React keeps with an element of what it was drawn from; `react: false` is a page that has none.
    if (host.react) (known.content as any).__reactFiber$test = { memoizedProps: { content: text, isUser: message.is_user, isStreaming: streaming }, return: null, alternate: null };
    known.content.toggleAttribute('data-message-streaming', streaming);
    const html = draw(text, streaming);
    // React writes the message again only when it is another one.
    if (known.text !== html) { known.text = html; known.content.innerHTML = html; }
  },
  unmount(id: string) { rows.get(id)?.row.remove(); rows.delete(id); },
  show(messages: StMessage[]) {
    order.splice(0, order.length, ...messages.map(message => message.lumiId));
    for (const id of [...rows.keys()]) if (!order.includes(id)) this.unmount(id);
    for (const record of [...records]) if (!order.includes(record.id)) { records.splice(records.indexOf(record), 1); record.wrapper.remove(); }
    for (const message of messages) this.mount(message);
  },
  row: (id: string) => rows.get(id)?.row ?? null,
};
const order: string[] = [];

// ----------------------------------------------------------------------- ctx --
const events = new Map<string, Set<Handler>>();
export const emit = (name: string, payload: unknown) => { for (const handler of events.get(name) ?? []) handler(payload); };
export const host = {
  granted: new Set(['ui_panels', 'presets']), selected: [] as string[], presetSwitch: true as boolean | 'refuses',
  widgets: 0, react: true, scale: 1, drawer: new Set<(state: { open: boolean }) => void>(),
};
const denied = (permission: string) => { if (!host.granted.has(permission)) throw new Error(`PERMISSION_DENIED:${permission}`); };
// With a "UI scale", the page has that much less room in layout pixels.
const size = () => ({ width: innerWidth / host.scale, height: innerHeight / host.scale });
const clean = (root: HTMLElement) => root;

function floatWidget(options: any = {}) {
  denied('ui_panels');
  const outer = make('div', 'widget'), content = make('div', 'widget-content', outer), root = make('div');
  let place = { x: options.initialPosition?.x ?? 0, y: options.initialPosition?.y ?? 0, width: options.width, height: options.height }, full = options.fullscreen === true;
  const ends = new Set<Handler>();
  const lay = () => { outer.classList.toggle('fullscreen', full); outer.style.cssText = full ? 'left:0;top:0;width:100vw;height:100vh' : `left:0;top:0;transform:translate3d(${place.x}px,${place.y}px,0);width:${place.width}px;height:${place.height}px`; };
  const inside = (x: number, y: number) => ({ x: Math.max(12, Math.min(x, innerWidth - place.width - 12)), y: Math.max(12, Math.min(y, innerHeight - place.height - 12)) });
  Object.assign(place, inside(place.x, place.y));
  lay();
  $('#app').append(outer);
  // The root is put in a moment later, by React.
  requestAnimationFrame(() => content.append(root));
  host.widgets++;
  // Any press that reaches the widget drags it.
  outer.addEventListener('pointerdown', event => {
    if (full || event.defaultPrevented || event.composedPath().some(node => node instanceof Element && node.matches('input, textarea, select, a[href], [data-spindle-float-resize-handle]'))) return;
    const from = { ...place }, x = event.clientX, y = event.clientY;
    let moved = false;
    const move = (next: PointerEvent) => { if (!moved && Math.hypot(next.clientX - x, next.clientY - y) < 4) return; moved = true; Object.assign(place, inside(from.x + next.clientX - x, from.y + next.clientY - y)); lay(); };
    const end = () => { removeEventListener('pointermove', move); removeEventListener('pointerup', end); if (moved) for (const handler of ends) handler({ x: place.x, y: place.y }); };
    addEventListener('pointermove', move); addEventListener('pointerup', end);
  });
  return {
    root: clean(root), widgetId: `widget-${host.widgets}`,
    moveTo(x: number, y: number) { Object.assign(place, inside(x, y)); lay(); }, getPosition: () => ({ x: place.x, y: place.y }),
    setSize(width: number, height: number) { Object.assign(place, { width, height }); lay(); }, setVisible(on: boolean) { outer.hidden = !on; }, isVisible: () => !outer.hidden,
    setFullscreen(on: boolean) { full = on; lay(); }, isFullscreen: () => full, setTouchScrollMode() {},
    destroy() { outer.remove(); root.remove(); }, onDragEnd(handler: Handler) { ends.add(handler); return () => ends.delete(handler); },
  };
}
function modal(options: any) {
  const back = make('div', 'backdrop', $('#app')), box = make('div', 'modal', back), head = make('div', 'modal-head', box), body = make('div', 'modal-body', box), root = make('div', '', body);
  make('strong', '', head).textContent = options.title;
  const close = make('button', '', head), gone = new Set<() => void>();
  close.textContent = '✕';
  close.setAttribute('aria-label', 'Close');
  box.style.cssText = `width:min(${options.width}px, 96vw);max-height:min(${options.maxHeight}px, 94vh)`;
  const dismiss = () => { if (!back.isConnected) return; back.remove(); for (const handler of gone) handler(); };
  close.onclick = dismiss;
  return { root, modalId: 'modal-1', dismiss, setTitle(title: string) { head.firstElementChild!.textContent = title; }, onDismiss(handler: () => void) { gone.add(handler); return () => gone.delete(handler); } };
}

export const ctx: any = {
  dom: {
    inject(target: Element, html: string, position: InsertPosition = 'beforeend') {
      const wrapper = make('div');
      wrapper.dataset.spindleInjId = String(records.length + 1);
      wrapper.innerHTML = html;
      target.insertAdjacentElement(position, wrapper);
      const id = target.closest<HTMLElement>('[data-message-id]')?.dataset.messageId;
      if (id) records.push({ id, wrapper });
      return wrapper;
    },
    uninject(wrapper: Element) { const at = records.findIndex(record => record.wrapper === wrapper); if (at < 0) return; records.splice(at, 1); wrapper.remove(); },
    getMessageId: (target: Element) => target.closest<HTMLElement>('[data-message-id]')?.dataset.messageId ?? null,
    findMessageElement: (id: string) => document.querySelector(`[data-message-id="${CSS.escape(id)}"]`),
    listMessageElements: () => [...document.querySelectorAll<HTMLElement>('[data-message-id]')].map(element => ({ messageId: element.dataset.messageId!, element })),
    addStyle(css: string) { const style = make('style', 'extension', document.head); style.textContent = css; return () => style.remove(); },
    cleanup() { for (const { wrapper } of records.splice(0)) wrapper.remove(); },
  },
  events: { on(name: string, handler: Handler) { if (!events.has(name)) events.set(name, new Set()); events.get(name)!.add(handler); return () => events.get(name)!.delete(handler); }, emit },
  assets: { url: (path: string) => `/frontend-assets/${path}` },
  messages: { registerTagInterceptor(options: Interceptor) { interceptors.add(options); return () => interceptors.delete(options); } },
  permissions: { request: async (names: string[]) => { for (const name of names) host.granted.add(name); return [...host.granted]; }, getGranted: async () => [...host.granted] },
  state: { get: () => ({ open: $('.drawer').classList.contains('open') }), subscribe(_id: string, handler: (state: { open: boolean }) => void) { host.drawer.add(handler); return () => host.drawer.delete(handler); } },
  host: { capabilities: { 'message-tag-display-slot-v1': 1 }, extensionInstallationId: EXTENSION, surfaces: {
    list: () => host.presetSwitch ? [{ kind: 'entity_action', id: 'switch_preset', label: 'Switch preset' }] : [],
    invoke: async (_ref: unknown, params: any) => { denied('presets'); if (host.presetSwitch === 'refuses') throw new Error('HOST_ACTION_UNAVAILABLE:entity_action:switch_preset'); host.selected.push(params.presetId); },
  } },
  ui: {
    geometry: { layoutViewportSize: size, getUiScale: () => host.scale },
    createFloatWidget: floatWidget, showModal: modal,
    mount(point: string) { const target = $(`[data-spindle-mount="${point}"]`); return target.querySelector<HTMLElement>(':scope > div') ?? make('div', '', target); },
    registerDrawerTab(options: any) {
      const root = make('div', '', $('.drawer-body')), opened = new Set<() => void>();
      $('.drawer-title').textContent = options.headerTitle ?? options.title;
      return { root, tabId: options.id, setTitle() {}, setShortName() {}, setBadge() {}, activate() { for (const handler of opened) handler(); }, destroy() { root.remove(); }, onActivate(handler: () => void) { opened.add(handler); return () => opened.delete(handler); } };
    },
    registerInputBarAction(options: any) {
      const button = make('button', 'action', $('.extras'));
      button.innerHTML = `${options.iconSvg ?? ''}<span></span>`;
      button.querySelector('span')!.textContent = options.label;
      button.hidden = options.enabled === false;
      return { actionId: options.id, setLabel() {}, setSubtitle() {}, setEnabled(on: boolean) { button.hidden = !on; }, onClick(handler: () => void) { button.addEventListener('click', handler); return () => button.removeEventListener('click', handler); }, destroy() { button.remove(); } };
    },
  },
};
