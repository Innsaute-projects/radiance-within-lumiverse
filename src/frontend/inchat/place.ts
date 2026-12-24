// Where the floating window stands, in layout pixels (Lumiverse zooms its whole page with "UI scale").
import type { SpindleFrontendContext } from 'lumiverse-spindle-types';
import type { Remembered } from './local.ts';

export interface Size { width: number; height: number }
export interface Rect extends Size { x: number; y: number }

export const LEAST: Size = { width: 380, height: 260 };
const USUAL: Size = { width: 1120, height: 820 };
/** Lumiverse keeps floating widgets this far from the edges. */
const EDGE = 12;
/** Lumiverse's own breakpoint for phones. */
export const PHONE_WIDTH = 600;

const between = (value: number, least: number, most: number) => Math.round(Math.min(Math.max(value, least), Math.max(least, most)));

export function viewport(ctx: SpindleFrontendContext): Size {
  try { const size = ctx.ui.geometry?.layoutViewportSize(); if (size && size.width > 0) return size; } catch { /* An older host. */ }
  const scale = Number.parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--lumiverse-ui-scale')) || 1;
  return { width: innerWidth / scale, height: innerHeight / scale };
}
/** Rendered pixels (pointer moves) to layout pixels. */
export const uiScale = (ctx: SpindleFrontendContext): number => innerWidth / viewport(ctx).width || 1;

/** Too narrow for a window with the chat behind it: the window fills the screen. */
export const isSheet = (screen: Size): boolean => screen.width <= PHONE_WIDTH;

export function windowRect(saved: Remembered, screen: Size): Rect {
  const wide = screen.width - 2 * EDGE, high = screen.height - 2 * EDGE;
  if (saved.big) return { x: EDGE, y: EDGE, width: Math.round(wide), height: Math.round(high) };
  const width = between(saved.width ?? USUAL.width, Math.min(LEAST.width, wide), wide);
  const height = between(saved.height ?? USUAL.height, Math.min(LEAST.height, high), high);
  // Never moved: at the right, a little down from the top, as upstream opens it.
  const x = between(saved.left ?? screen.width * .97 - width, EDGE, screen.width - width - EDGE);
  const y = between(saved.top ?? screen.height * .08, EDGE, screen.height - height - EDGE);
  return { x, y, width, height };
}

/** Fits a window into the part of the screen that Lumiverse's drawer leaves free, or null when that is too narrow. */
export function besideDrawer(rect: Rect, screen: Size, drawer: { left: number; right: number }): Rect | null {
  const atRight = drawer.left + drawer.right > screen.width, from = atRight ? 0 : drawer.right, to = atRight ? drawer.left : screen.width;
  if (to - from < LEAST.width + 2 * EDGE) return null;
  const width = Math.min(rect.width, Math.round(to - from) - 2 * EDGE);
  return { ...rect, width, x: between(rect.x, from + EDGE, to - EDGE - width) };
}

export const DOCK = { least: 240, most: 720, usual: 380 } as const;
export const dockWidth = (saved: Remembered): number => between(saved.dockWidth ?? DOCK.usual, DOCK.least, DOCK.most);

/** Whether a panel fits beside the chat. Lumiverse turns side panels into sheets over the chat on touch screens. */
export function dockFits(screen: Size, touch: boolean, size = 100): boolean {
  // Upstream's least width for reading, with room left for a chat column.
  return !touch && screen.width > PHONE_WIDTH && screen.width - Math.max(DOCK.least, 2.15 * size) >= 480;
}
export const touchScreen = (): boolean => { try { return matchMedia('(pointer: coarse)').matches; } catch { return false; } };
