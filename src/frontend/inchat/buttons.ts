// The two buttons at the left of the message box, and the Quick access menu (upstream host-buttons.js).
//
// World State opens the World State window, and closes it. Quick access lists the workspace's systems that are no tabs of
// that window, only those switched on, and opens the workspace on the one picked.
//
// A phone's message box has no room for two more buttons beside Lumiverse's own, so there both stand in its Extras menu.
import type { SpindleFrontendContext } from 'lumiverse-spindle-types';
import { quickPages } from '#up/host-buttons.js';
import { icon } from '#up/ui/ui.js';
import { chatParts } from './dock-room.ts';
import type { Layer } from './layer.ts';
import { isNarrow, viewport } from './place.ts';
import type { Readers } from './readers.ts';
import { styledRoot } from './styles.ts';

/** Upstream's Font Awesome icons for the pages, as the workspace draws them. */
export const PAGE_ICONS: Record<string, string> = { abilities: 'wand', family: 'tree', layout: 'home', reputation: 'flag', rivals: 'shield', relationships: 'users', notebook: 'book' };
const QUICK = 'Quick access: Radiance Within systems';

export interface HostButtons {
  /** What stands for the World State button when the focus goes back to it. */
  world(): HTMLElement | null;
  /** The World State window opened or closed. */
  worldShown(open: boolean): void;
  closeMenu(options?: { focus?: boolean }): void;
  dispose(): void;
}
export interface ButtonOptions {
  ctx: SpindleFrontendContext; layer: Layer; readers: Readers;
  toggleWorld(): void;
  openPage(page: string | null, from?: HTMLElement | null): void;
  turnOn(): Promise<void>;
}

export function createButtons({ ctx, layer, readers, toggleWorld, openPage, turnOn }: ButtonOptions): HostButtons {
  const mount = ctx.ui.mount('chat_input_tools_left') as HTMLElement, host = document.createElement('div'), row = document.createElement('div');
  row.className = 'rw-buttons';
  mount.append(host);
  styledRoot(host, 'buttons').append(row);
  function button(id: string, picture: string, label: string, run: () => void) {
    const node = document.createElement('button');
    node.type = 'button';
    node.id = id;
    node.className = 'radiance-send-button';
    node.innerHTML = icon(picture);
    node.title = label;
    node.setAttribute('aria-label', label);
    node.setAttribute('aria-expanded', 'false');
    node.addEventListener('click', run);
    // It presses itself on these; Lumiverse has shortcuts of its own.
    node.addEventListener('keydown', event => { if (event.key === 'Enter' || event.key === ' ') event.stopPropagation(); });
    row.append(node);
    return node;
  }
  const world = button('radiance-within-hud-button', 'globe', 'World State', () => { closeMenu(); toggleWorld(); });
  const quick = button('radiance-within-quick-button', 'compass', QUICK, () => (menu ? closeMenu() : openMenu()));
  quick.setAttribute('aria-haspopup', 'menu');
  // On a phone, the button of the Extras menu: what was pressed in it is gone by the time the focus comes back.
  let extras: HTMLElement | null = null;
  const lasting = (node: HTMLElement) => node.offsetWidth ? node : extras?.isConnected ? extras : null;
  const shown = (node: HTMLElement, open: boolean) => { node.classList.toggle('is-open', open); node.setAttribute('aria-expanded', String(open)); };

  // ------------------------------------------------------- Quick access --
  let menu: HTMLElement | null = null, menuWidth = 0, following = 0;
  function openMenu() {
    if (menu) return;
    menu = document.createElement('div');
    menu.id = 'radiance-quick-menu';
    menu.setAttribute('role', 'menu');
    menu.setAttribute('aria-label', 'Radiance Within systems');
    const item = (page: string, picture: string, text: string) => {
      const node = document.createElement('button');
      node.type = 'button';
      node.setAttribute('role', 'menuitem');
      node.className = 'radiance-quick-item';
      node.dataset.page = page;
      node.innerHTML = `${icon(picture)}<span></span>`;
      node.lastElementChild!.textContent = text;
      return node;
    };
    const heading = document.createElement('div');
    heading.className = 'radiance-quick-heading';
    heading.textContent = 'Radiance Within';
    menu.append(heading);
    if (!readers.active()) {
      // Nothing reaches a story reply until the Radiance Within preset is the selected one.
      const off = document.createElement('p'), use = item('', 'power', 'Use the Radiance Within preset');
      off.className = 'radiance-quick-off';
      off.textContent = 'Off: the Radiance Within preset is not selected.';
      use.dataset.action = 'use-release';
      use.classList.add('radiance-quick-use');
      menu.append(off, use);
    }
    menu.append(...(quickPages(readers.values() ?? {}) as { id: string; title: string }[]).map(({ id, title }) => item(id, PAGE_ICONS[id] ?? 'spark', title)));
    const rule = document.createElement('hr');
    rule.setAttribute('role', 'separator');
    menu.append(rule, item('', 'external', 'Open the whole workspace'));
    menu.addEventListener('click', event => {
      const node = event.target instanceof Element ? event.target.closest<HTMLElement>('.radiance-quick-item') : null;
      if (!node) return;
      const use = node.dataset.action === 'use-release';
      closeMenu({ focus: use });
      if (use) { void turnOn(); return; }
      openPage(node.dataset.page || null, lasting(quick));
    });
    menu.addEventListener('keydown', event => {
      const items = [...menu!.querySelectorAll<HTMLElement>('.radiance-quick-item')], at = items.indexOf(layer.root.activeElement as HTMLElement);
      const to = { ArrowDown: (at + 1) % items.length, ArrowUp: (at - 1 + items.length) % items.length, Home: 0, End: items.length - 1 }[event.key];
      event.stopPropagation();
      if (event.key === 'Escape') { event.preventDefault(); closeMenu(); }
      else if (to !== undefined) { event.preventDefault(); items[to]?.focus(); }
      else if (event.key === 'Tab') closeMenu({ focus: false });
    });
    layer.root.append(menu);
    layer.raise(true);
    menuWidth = window.innerWidth;
    shown(quick, true);
    follow();
    menu.querySelector<HTMLElement>('.radiance-quick-item')?.focus({ preventScroll: true });
  }
  // While it is open, in every frame: a phone's keyboard moves the message box as it comes and goes, and on an iPhone the window
  // says nothing of that. Upstream follows the window's size, which is enough in SillyTavern.
  function follow() {
    if (!menu) return;
    placeMenu();
    following = requestAnimationFrame(follow);
  }
  function placeMenu() {
    // Over its button, or on a phone over the message box.
    const shownIn = chatParts().view;
    if (!shownIn) return;
    const view = shownIn.getBoundingClientRect(), scale = view.width / layer.element.offsetWidth || 1;
    const box = (quick.offsetWidth ? quick : document.querySelector('[data-component="InputArea"]') ?? quick).getBoundingClientRect();
    const high = Math.round(view.height / scale), above = Math.round((box.top - view.top) / scale);
    // As upstream: it stays on the screen, and where it is taller than the room above its button it scrolls, as on a
    // phone on its side.
    menu!.style.maxHeight = `${Math.min(Math.max(120, above - 10), high - 8)}px`;
    menu!.style.left = `${Math.max(4, Math.min(Math.round((box.left - view.left) / scale), Math.round(view.width / scale) - menu!.offsetWidth - 4))}px`;
    // Hung over its button, but never past the top of the view: with too little room above, as with a long draft or the
    // keyboard up, it covers the button, as upstream's does.
    menu!.style.bottom = `${Math.max(4, Math.min(Math.round((view.bottom - box.top) / scale + 6), high - menu!.offsetHeight - 4))}px`;
  }
  function closeMenu({ focus = true } = {}) {
    if (!menu) return;
    cancelAnimationFrame(following);
    menu.remove();
    layer.raise(false);
    menu = null;
    shown(quick, false);
    if (focus) lasting(quick)?.focus({ preventScroll: true });
  }
  const outside = (event: PointerEvent) => { const path = event.composedPath(); if (menu && !path.includes(menu) && !path.includes(quick)) closeMenu({ focus: false }); };
  document.addEventListener('pointerdown', outside, true);

  // ------------------------------------------------------------ a phone --
  const actions = [
    ctx.ui.registerInputBarAction({ id: 'world-state', label: 'World State', iconSvg: icon('globe'), enabled: false }),
    ctx.ui.registerInputBarAction({ id: 'quick-access', label: QUICK, iconSvg: icon('compass'), enabled: false }),
  ];
  const fromExtras = (run: () => void) => () => { extras = document.querySelector<HTMLElement>('[data-component="InputArea"] button[class*="_actionBtnActive_"]') ?? extras; run(); };
  actions[0]!.onClick(fromExtras(toggleWorld));
  // The Extras menu closes itself after the click, and would take the focus with it.
  actions[1]!.onClick(fromExtras(() => { setTimeout(openMenu, 60); }));
  let phone: boolean | null = null;
  function fit() {
    const now = isNarrow(viewport(ctx));
    if (now === phone) return;
    phone = now;
    host.style.display = now ? 'none' : '';
    for (const action of actions) action.setEnabled(now);
  }
  // A phone's keyboard goes away as the menu opens: only the height changes, and the menu stays.
  const resized = () => { if (window.innerWidth !== menuWidth) closeMenu({ focus: false }); fit(); };
  window.addEventListener('resize', resized);
  fit();

  return {
    world: () => lasting(world), closeMenu,
    worldShown(open) { shown(world, open); },
    dispose() {
      closeMenu({ focus: false });
      document.removeEventListener('pointerdown', outside, true);
      window.removeEventListener('resize', resized);
      for (const action of actions) action.destroy();
      host.remove();
    },
  };
}
