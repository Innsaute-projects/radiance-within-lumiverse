// Where the floating window stands, in layout pixels (Lumiverse zooms its whole page with "UI scale").
import type { SpindleFrontendContext } from 'lumiverse-spindle-types';
import { FULL_SCREEN } from '#up/host-buttons.js';
import type { Remembered } from './local.ts';

export interface Size { width: number; height: number }
export interface Rect extends Size { x: number; y: number }

/** Upstream's sizes (host.css and host-buttons.js), as parts of the screen: large, and the most a window can be. */
const LARGE = { left: .02, top: .03, width: .96, height: .94 }, MOST = { width: .98, height: .96 };
export const LEAST: Size = { width: 380, height: 260 };
const USUAL: Size = { width: 1120, height: 820 };
/** Lumiverse keeps floating widgets this far from the edges. */
export const EDGE = 12;
/** Lumiverse's own breakpoint for phones. */
export const PHONE_WIDTH = 600;

const between = (value: number, least: number, most: number) => Math.round(Math.min(Math.max(value, least), Math.max(least, most)));

const zoom = (): number => Number.parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--lumiverse-ui-scale')) || 1;
export function viewport(ctx: SpindleFrontendContext): Size {
  try { const size = ctx.ui.geometry?.layoutViewportSize(); if (size && size.width > 0) return size; } catch { /* An older host. */ }
  const scale = zoom();
  return { width: innerWidth / scale, height: innerHeight / scale };
}
/** Rendered pixels (pointer moves) to layout pixels. */
export const uiScale = (ctx: SpindleFrontendContext): number => innerWidth / viewport(ctx).width || 1;

/** As narrow as Lumiverse's own phones: the message box has no room for more buttons. */
export const isNarrow = (screen: Size): boolean => screen.width <= PHONE_WIDTH;
/**
 * A phone, upright or on its side: the World State window fills the screen. By the original's own sizes, which are the
 * real window's as in host.css, and also where Lumiverse's "UI scale" leaves no more room than its phones have.
 */
export const isSheet = (screen: Size): boolean => globalThis.matchMedia?.(FULL_SCREEN).matches === true || isNarrow(screen);
/** A page as narrow as a phone held upright, for where no context is at hand. */
export const narrowPage = (): boolean => innerWidth / zoom() <= PHONE_WIDTH;

export function windowRect(saved: Remembered, screen: Size): Rect {
  if (saved.big) return { x: Math.round(screen.width * LARGE.left), y: Math.round(screen.height * LARGE.top), width: Math.round(screen.width * LARGE.width), height: Math.round(screen.height * LARGE.height) };
  const wide = Math.min(screen.width * MOST.width, screen.width - 2 * EDGE), high = Math.min(screen.height * MOST.height, screen.height - 2 * EDGE);
  // A saved size below these was never one of the window's own.
  const kept = { width: (saved.width ?? 0) >= 340 ? saved.width! : USUAL.width, height: (saved.height ?? 0) >= 200 ? saved.height! : USUAL.height };
  const width = between(kept.width, Math.min(LEAST.width, wide), wide), height = between(kept.height, Math.min(LEAST.height, high), high);
  let x = saved.left, y = saved.top;
  if (x === undefined || y === undefined) {
    // Never moved: at the right, a little down from the top, or in the middle when that does not fit.
    x = screen.width * .97 - width; y = screen.height * .08;
    if (y + height > screen.height || x < 0) { x = (screen.width - width) / 2; y = Math.max(8, (screen.height - height) / 2); }
  }
  return { x: between(x, EDGE, screen.width - width - EDGE), y: between(y, EDGE, screen.height - height - EDGE), width, height };
}

/** Fits a window into the part of the screen that Lumiverse's drawer leaves free, or null when that is too narrow. */
export function besideDrawer(rect: Rect, screen: Size, drawer: { left: number; right: number }): Rect | null {
  const atRight = drawer.left + drawer.right > screen.width, from = atRight ? 0 : drawer.right, to = atRight ? drawer.left : screen.width;
  if (to - from < LEAST.width + 2 * EDGE) return null;
  const width = Math.min(rect.width, Math.round(to - from) - 2 * EDGE);
  return { ...rect, width, x: between(rect.x, from + EDGE, to - EDGE - width) };
}
