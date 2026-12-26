// "Open in the Background" (upstream host-dock.js, and placeDock in host-buttons.js): the World State window stands
// open beside the chat, in every chat of the account, locked in the room that is free there. With too little room a
// small tab at the edge opens the large window instead, and with none nothing is shown.
import type { SpindleFrontendContext } from 'lumiverse-spindle-types';
import { resetBodySelection } from '#up/ui/body-state.js';
import { dockSettings } from '#up/ui/world-dock.js';
import { icon } from '#up/ui/ui.js';
import type { RadianceClient } from '../../shared/contract.ts';
import { chatParts, drawerSide, measureDock } from './dock-room.ts';
import type { Layer } from './layer.ts';
import { createWorldFrame, type FrameServices, type WorldFrame } from './world-frame.ts';

export interface Dock {
  /** Follows the choices, the chat and the room there is. */
  place(): void;
  refresh(): void;
  /** Whether there is one: also between two chats, when the choices are those of the last one. */
  readonly on: boolean;
  /** Another chat, or another persona: nothing stays open or scrolled from the last one. */
  chatChanged(): void;
  dispose(): void;
}

export function createDock(ctx: SpindleFrontendContext, client: RadianceClient, layer: Layer, services: FrameServices, large: { open(): void; readonly isOpen: boolean }): Dock {
  let now: { root: HTMLElement; frame: WorldFrame } | null = null, edge: HTMLButtonElement | null = null;
  let on = false, disposed = false;
  // Kept while the next chat is on its way, or the dock would go and come at every change of chat.
  let choices = dockSettings(null);
  // Where it was scrolled to, and on which tab, for when it comes back from the large window.
  let left = { tab: '', top: 0 };

  function take() {
    if (!now) return;
    left = { tab: services.view.tab, top: now.frame.host.scrollTop };
    now.frame.dispose();
    now.root.remove();
    now = null;
  }
  function stand() {
    const root = document.createElement('div');
    root.className = 'rw-dock';
    layer.root.append(root);
    const frame = createWorldFrame({ root, place: 'dock', services, onSize: () => large.open() });
    return { root, frame };
  }
  function showEdge(spot: { edge: number } | null, side: 'left' | 'right') {
    if (!spot) { edge?.remove(); edge = null; return; }
    if (!edge) {
      edge = document.createElement('button');
      edge.type = 'button';
      edge.id = 'radiance-dock-tab';
      edge.title = 'Open World State';
      edge.innerHTML = `${icon('globe')}<span>World State</span>`;
      edge.addEventListener('click', () => large.open());
      layer.root.append(edge);
    }
    edge.dataset.side = side;
    edge.style.left = side === 'left' ? `${spot.edge}px` : 'auto';
    edge.style.right = side === 'right' ? `${spot.edge}px` : 'auto';
  }
  function place() {
    if (disposed) return;
    watch();
    if (client.core) choices = dockSettings(client.core.dock());
    if (on && !choices.on && !large.isOpen) services.view.open.clear();
    on = choices.on;
    // The large window stands in for it while it is open.
    if (!choices.on || large.isOpen) { take(); showEdge(null, choices.side); return; }
    const spot = measureDock(choices.side, choices.size);
    showEdge(spot.room === 'tab' ? spot : null, choices.side);
    if (spot.room === 'panel') {
      const back = !now;
      now ??= stand();
      for (const key of ['left', 'top', 'width', 'height'] as const) { const value = `${spot[key]}px`; if (now.root.style[key] !== value) now.root.style[key] = value; }
      now.frame.setDock(choices.side, choices.size);
      if (back && left.tab === services.view.tab) now.frame.host.scrollTop = left.top;
    } else take();
    cover();
  }
  // Lumiverse's drawer, open on this side, takes its place.
  function cover() {
    const covered = drawer && drawerSide() === choices.side;
    for (const node of [now?.root, edge]) if (node) node.style.visibility = covered ? 'hidden' : '';
  }
  let drawer = false;
  const undo: (() => void)[] = [];
  try {
    const follow = (state: { open?: boolean } | null) => { drawer = state?.open === true; cover(); };
    follow(ctx.state!.get('ui.drawer'));
    undo.push(ctx.state!.subscribe<{ open?: boolean }>('ui.drawer', follow));
  } catch { /* An older host: the drawer lies over the dock all the same. */ }

  // The room changes with the chat's width, a portrait beside it and the size of the screen.
  const sizes = new ResizeObserver(() => place());
  let watched: (Element | null)[] = [];
  function watch() {
    const parts = Object.values(chatParts());
    if (parts.every((part, index) => part === watched[index])) return;
    watched = parts;
    sizes.disconnect();
    for (const part of parts) if (part) sizes.observe(part);
  }
  layer.onSize(place);

  return {
    place,
    refresh() { now?.frame.refresh(); },
    get on() { return on; },
    chatChanged() {
      if (!on) return;
      services.view.open.clear();
      resetBodySelection();
      left = { tab: '', top: 0 };
      now?.frame.reset();
    },
    dispose() { disposed = true; sizes.disconnect(); for (const stop of undo) stop(); take(); edge?.remove(); },
  };
}
