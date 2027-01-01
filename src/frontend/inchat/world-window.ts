// The World State window: a floating Lumiverse widget, full screen on a phone. Without the ui_panels permission it
// opens in Lumiverse's own pop-up instead.
import type { SpindleFloatWidgetHandle, SpindleFrontendContext } from 'lumiverse-spindle-types';
import { resetBodySelection } from '#up/ui/body-state.js';
import { createWorldFrame, type FrameServices, type WorldFrame } from './world-frame.ts';
import { besideDrawer, EDGE, isSheet, LEAST, uiScale, viewport, windowRect, type Rect } from './place.ts';

export interface OpenedFrom {
  /** What gets the focus back when the window is closed; the World State button when left out. */
  button?: HTMLElement;
  /** Lumiverse's drawer, when it is open. It lies over floating widgets, but not over a pop-up. */
  drawer?: { left: number; right: number };
}
export interface WorldWindow {
  open(from?: OpenedFrom): void;
  /** What upstream's World State button does: opens it, or closes the open one. */
  toggle(from?: OpenedFrom): void;
  close(options?: { focus?: boolean }): void;
  readonly isOpen: boolean;
  /** `always`: also while a reply is being written. */
  refresh(always?: boolean): void;
  dispose(): void;
}

/** The browser's CloseWatcher, which TypeScript does not know yet. */
interface Watcher { onclose: (() => void) | null; destroy(): void }

export interface WorldWindowOptions {
  /** The window opened or closed: the dock makes way for it. */
  toggled(): void;
  /** Whether there is a dock. */
  docked(): boolean;
  /** The World State button. */
  button(): HTMLElement | null;
}

export function createWorldWindow(ctx: SpindleFrontendContext, services: FrameServices, { toggled, docked, button }: WorldWindowOptions): WorldWindow {
  let now: { frame: WorldFrame; root: HTMLElement; close(): void } | null = null;
  let back: HTMLElement | null = null;
  /** Hears the phone's back gesture while the window fills the screen. */
  let gesture: Watcher | null = null;

  // Upstream: there a phone's back gesture closes the window, where the browser can tell us, instead of leaving the chat.
  // Lumiverse takes no notice of that gesture, for a floating widget or for its pop-up. Asked as the window is shown.
  function hearBack() {
    const Watcher = (window as { CloseWatcher?: new () => Watcher }).CloseWatcher;
    if (!Watcher || !isSheet(viewport(ctx))) return;
    try { gesture = new Watcher(); gesture.onclose = () => { gesture = null; close(); }; } catch { gesture = null; }
  }

  function deafen() {
    gesture?.destroy();
    gesture = null;
  }

  function gone() {
    now = null;
    deafen();
    // The dock comes back with what you had open in it.
    if (!docked()) { services.view.open.clear(); resetBodySelection(); }
    toggled();
  }
  function close({ focus = true } = {}) {
    const shown = now;
    if (!shown) return;
    now = null;
    shown.close();
    gone();
    if (focus && back?.isConnected) back.focus({ preventScroll: true });
    back = null;
  }
  function open({ button: from, drawer }: OpenedFrom = {}) {
    // Shown already: to the front. One that was hidden with Lumiverse's own menu is no longer on the page and opens
    // anew, and so does one that would stay behind the drawer.
    if (now?.root.isConnected && !drawer) { now.frame.focus(); return; }
    close({ focus: false });
    back = from ?? button();
    let widget: SpindleFloatWidgetHandle | null = null;
    const screen = viewport(ctx), scale = uiScale(ctx), usual = windowRect(services.memory.get(), screen);
    const sheet = isSheet(screen);
    // One that fills the screen has no room beside the drawer, and would stand behind it: the pop-up stands over it.
    const rect = !drawer ? usual : sheet ? null : besideDrawer(usual, screen, { left: drawer.left / scale, right: drawer.right / scale });
    if (rect) try {
      widget = ctx.ui.createFloatWidget({ width: rect.width, height: rect.height, initialPosition: { x: rect.x, y: rect.y }, snapToEdge: false, chromeless: true, fullscreen: sheet });
    } catch (error) {
      // Not allowed to float (ui_panels), or too many floating widgets already.
      console.info('[Radiance Within] The World State window opens as a pop-up.', error);
    }
    now = widget && rect ? floating(widget, rect, sheet) : popUp();
    hearBack();
    toggled();
    // Lumiverse puts the root on the page a moment later.
    const { frame } = now;
    requestAnimationFrame(() => requestAnimationFrame(() => { if (now?.frame === frame) { frame.refresh(); frame.focus(); } }));
  }

  function popUp() {
    // Lumiverse fits the height asked for into the screen anew at every resize, so a phone asks for what does when it is
    // turned upright as well.
    const screen = viewport(ctx), high = isSheet(screen) ? Math.max(screen.width, screen.height) : screen.height;
    const modal = ctx.ui.showModal({ title: 'World State', width: 1120, maxHeight: Math.round(high * .9) });
    const scroller = () => { for (let node = modal.root as HTMLElement | null; node; node = node.parentElement) if (/auto|scroll/.test(getComputedStyle(node).overflowY)) return node; return modal.root; };
    const frame = createWorldFrame({ root: modal.root, place: 'modal', services, scroller, onClose: close });
    // Laid out anew for an upright or a turned phone, as the floating window is.
    const fit = () => frame.setPlace('modal');
    window.addEventListener('resize', fit);
    let dismissed = false;
    modal.onDismiss(() => { if (dismissed) return; dismissed = true; window.removeEventListener('resize', fit); frame.dispose(); if (now?.frame === frame) { back = null; gone(); } });
    return { frame, root: modal.root, close() { if (!dismissed) modal.dismiss(); } };
  }

  function floating(widget: SpindleFloatWidgetHandle, start: Rect, asSheet: boolean) {
    const { root } = widget, { memory } = services;
    let rect = start, sheet = asSheet;
    const frame = createWorldFrame({ root, place: sheet ? 'sheet' : 'window', services, onClose: close, onSize() {
      memory.patch({ big: memory.get().big !== true });
      fit();
    } });
    // Upstream's window has the browser's own handle in its corner. Lumiverse sizes the widget, so this one stands in for it.
    const grip = document.createElement('div');
    grip.dataset.spindleFloatResizeHandle = widget.widgetId;
    grip.style.cssText = 'position:absolute;right:1px;bottom:1px;z-index:2;width:16px;height:16px;touch-action:none;cursor:nwse-resize;background:linear-gradient(135deg, transparent 58%, #9fb3c2 58% 63%, transparent 63% 76%, #9fb3c2 76% 81%, transparent 81%);';
    root.append(grip);
    resizeBy(grip);
    // Its header moves it, but not its buttons, and not while it is large.
    frame.head.addEventListener('pointerdown', event => { if (memory.get().big === true || event.target instanceof Element && event.target.closest('button')) event.stopPropagation(); });

    const call = (run: () => void) => { try { run(); } catch { /* Lumiverse took the widget away (the permission was withdrawn). */ } };
    // Puts the window where it was left, inside the screen as it is now.
    function fit() {
      const screen = viewport(ctx), saved = memory.get(), was = sheet;
      sheet = isSheet(screen);
      rect = windowRect(saved, screen);
      call(() => {
        if (sheet !== was || (sheet && !widget.isFullscreen())) widget.setFullscreen(sheet);
        if (!sheet) { widget.setSize(rect.width, rect.height); widget.moveTo(rect.x, rect.y); }
      });
      frame.setPlace(sheet ? 'sheet' : 'window');
      frame.setBig(saved.big === true);
      look(saved.big === true);
    }
    function look(big: boolean) {
      root.style.cssText = 'position:relative;width:100%;height:100%;';
      grip.style.display = sheet || big ? 'none' : '';
    }
    // Lumiverse moves the widget; its size is ours to set.
    function resizeBy(grip: HTMLElement) {
      grip.addEventListener('pointerdown', event => {
        if (event.button !== 0) return;
        event.preventDefault(); event.stopPropagation();
        const scale = uiScale(ctx), screen = viewport(ctx), from = { x: event.clientX, y: event.clientY, width: rect.width, height: rect.height };
        let frameId = 0;
        const move = (next: PointerEvent) => {
          rect = { ...rect,
            width: Math.round(Math.max(LEAST.width, Math.min(from.width + (next.clientX - from.x) / scale, screen.width - rect.x - EDGE))),
            height: Math.round(Math.max(LEAST.height, Math.min(from.height + (next.clientY - from.y) / scale, screen.height - rect.y - EDGE))) };
          frameId ||= requestAnimationFrame(() => { frameId = 0; call(() => widget.setSize(rect.width, rect.height)); });
        };
        const end = () => {
          grip.removeEventListener('pointermove', move); grip.removeEventListener('pointerup', end); grip.removeEventListener('pointercancel', end);
          memory.patch({ width: rect.width, height: rect.height });
        };
        try { grip.setPointerCapture(event.pointerId); } catch { /* The pointer is gone already. */ }
        grip.addEventListener('pointermove', move); grip.addEventListener('pointerup', end); grip.addEventListener('pointercancel', end);
      });
    }
    const undrag = widget.onDragEnd(({ x, y }) => {
      rect = { ...rect, x, y };
      memory.patch({ left: Math.round(x), top: Math.round(y) });
    });
    window.addEventListener('resize', fit);
    look(memory.get().big === true);
    // Lumiverse's own menu hides a widget by taking its root off the page, and can show it again, with no event for
    // either. The back gesture is a window's that can be seen.
    let there: 'coming' | 'shown' | 'hidden' = 'coming';
    const watch = new ResizeObserver(() => {
      if (!root.isConnected) { if (there === 'shown') { there = 'hidden'; deafen(); } return; }
      if (there === 'hidden') hearBack();
      there = 'shown';
    });
    watch.observe(root);
    return { frame, root, close() { watch.disconnect(); window.removeEventListener('resize', fit); undrag(); frame.dispose(); call(() => widget.destroy()); } };
  }

  return {
    open, close,
    get isOpen() { return !!now; },
    toggle(from) { if (now?.root.isConnected) close(); else open(from); },
    refresh(always) { now?.frame.refresh(always); },
    dispose: () => close({ focus: false }),
  };
}
