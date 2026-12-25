// The room beside the chat for the World State dock (upstream's host-dock.js, watchDock). The dock takes what is free
// on one side of the messages, and nothing of Lumiverse's is moved for it.
//
// Lumiverse keeps the messages and the message box in one column, as wide as its chat width setting says, in the
// middle of the chat view. A portrait beside the chat has a place of its own there and is not free room, and the handles
// of its drawer and its portrait at the edge of the screen stay in reach, as a top bar at the side does in upstream.
import { dockSpot } from '#up/host-dock.js';
import { dockSettings } from '#up/ui/world-dock.js';
import type { RadianceClient } from '../../shared/contract.ts';

export type DockRoom = 'panel' | 'tab' | 'none' | 'covered';
/** Where the dock stands, in layout pixels from the chat view's corner. `edge`: how far the small tab is from the side. */
export type DockSpot = { room: 'panel'; left: number; top: number; width: number; height: number } | { room: 'tab'; top: number; height: number; edge: number } | { room: 'none' };

const surface = (name: string) => document.querySelector<HTMLElement>(`[data-lumiverse-surface="${name}"]`);
/** The chat view, where the dock is put, and what in it decides the room. */
export const chatParts = () => ({ view: surface('chat-body'), area: surface('chat-column'), column: surface('chat-column-inner') });

export function measureDock(side: 'left' | 'right', size: number): DockSpot {
  const { view, area, column } = chatParts();
  if (!view || !area || !column) return { room: 'none' };
  // Lumiverse zooms its page ("UI scale"): what is measured is larger than what is set.
  const box = view.getBoundingClientRect(), scale = box.width / view.offsetWidth || 1;
  const at = (x: number) => (x - box.left) / scale, free = area.getBoundingClientRect(), chat = column.getBoundingClientRect();
  if (!(box.width > 0)) return { room: 'none' };
  let from = at(free.left), to = at(free.right);
  for (const handle of document.querySelectorAll('button[class*="_portraitTab_"], button[class*="_drawerTab_"]')) {
    const { left, right, width } = handle.getBoundingClientRect();
    if (!width) continue;
    // The drawer's handle goes away from the edge with the open drawer, and comes back there.
    if (/_drawerTab_/.test(handle.className)) { if (drawerSide() === 'right') to = Math.min(to, at(box.right - width)); else from = Math.max(from, at(box.left + width)); }
    else if (left >= chat.right) to = Math.min(to, at(left)); else if (right <= chat.left) from = Math.max(from, at(right));
  }
  return dockSpot({ left: at(chat.left), right: at(chat.right), top: 0, width: view.offsetWidth, height: view.offsetHeight, from, to }, side, size) as DockSpot;
}

const drawerBox = () => { const box = surface('viewport-drawer')?.getBoundingClientRect(); return box?.width ? box : null; };
/** The side of the screen Lumiverse's drawer comes from. */
export function drawerSide(): 'left' | 'right' | null {
  const box = drawerBox();
  return !box ? null : box.left + box.right > innerWidth ? 'right' : 'left';
}
/** Whether it stands open over the chat now. */
function drawerOpen(): boolean {
  const box = drawerBox(), view = chatParts().view?.getBoundingClientRect();
  return !!box && !!view && box.left < view.right - 1 && box.right > view.left + 1;
}

/** What the dock finds beside the chat now; 'panel' while it is switched off, as upstream's dockRoom(). */
export function dockRoom(client: RadianceClient): DockRoom {
  const { on, side, size } = dockSettings(client.core?.dock() ?? null);
  if (!on) return 'panel';
  const { room } = measureDock(side, size);
  return room === 'panel' && drawerSide() === side && drawerOpen() ? 'covered' : room;
}
