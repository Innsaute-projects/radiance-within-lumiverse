// The World State window: a floating Lumiverse widget, full screen on a phone. Without the ui_panels permission it
// opens in Lumiverse's own pop-up instead.
import type { SpindleFloatWidgetHandle, SpindleFrontendContext } from 'lumiverse-spindle-types';
import { createWorldFrame, type FrameServices, type WorldFrame } from './world-frame.ts';
import { besideDrawer, isSheet, LEAST, uiScale, viewport, windowRect, type Rect } from './place.ts';

export interface WorldWindow {
  /** `drawer`: Lumiverse's drawer, when it is open. It lies over floating widgets, but not over a pop-up. */
  open(drawer?: { left: number; right: number }): void;
  close(): void;
  readonly isOpen: boolean;
  refresh(): void;
  chatChanged(): void;
  dispose(): void;
}

/** `toggled` hears when the window opens or closes: the dock makes way for it. */
export function createWorldWindow(ctx: SpindleFrontendContext, services: FrameServices, toggled: () => void = () => {}): WorldWindow {
  let now: { frame: WorldFrame; root: HTMLElement; close(): void } | null = null;
  let back: Element | null = null;

  function close() {
    const shown = now;
    if (!shown) return;
    now = null;
    shown.close();
    toggled();
    // Back to where you were, unless you have moved on.
    if (back instanceof HTMLElement && back.isConnected && (document.activeElement === document.body || !document.activeElement)) back.focus({ preventScroll: true });
    back = null;
  }
  function open(drawer?: { left: number; right: number }) {
    // Shown already: to the front. One that was hidden with Lumiverse's own menu is no longer on the page and opens
    // anew, and so does one that would stay behind the drawer.
    if (now?.root.isConnected && !drawer) { now.frame.focus(); return; }
    close();
    back = document.activeElement;
    let widget: SpindleFloatWidgetHandle | null = null;
    const screen = viewport(ctx), scale = uiScale(ctx), usual = windowRect(services.memory.get(), screen);
    const rect = drawer ? besideDrawer(usual, screen, { left: drawer.left / scale, right: drawer.right / scale }) : usual, sheet = isSheet(screen);
    if (rect) try {
      widget = ctx.ui.createFloatWidget({ width: rect.width, height: rect.height, initialPosition: { x: rect.x, y: rect.y }, snapToEdge: false, chromeless: true, fullscreen: sheet });
    } catch (error) {
      // Not allowed to float (ui_panels), or too many floating widgets already.
      console.info('[Radiance Within] The World State window opens as a pop-up.', error);
    }
    now = widget && rect ? floating(widget, rect, sheet) : popUp();
    toggled();
    // Lumiverse puts the root on the page a moment later.
    const { frame } = now;
    requestAnimationFrame(() => requestAnimationFrame(() => { if (now?.frame === frame) { frame.refresh(); frame.focus(); } }));
  }

  function popUp() {
    const modal = ctx.ui.showModal({ title: 'World State', width: 1120, maxHeight: Math.round(viewport(ctx).height * .9) });
    const scroller = () => { for (let node = modal.root as HTMLElement | null; node; node = node.parentElement) if (/auto|scroll/.test(getComputedStyle(node).overflowY)) return node; return modal.root; };
    const frame = createWorldFrame({ root: modal.root, place: 'modal', services, scroller, onClose: close });
    let gone = false;
    modal.onDismiss(() => { if (gone) return; gone = true; frame.dispose(); if (now?.frame === frame) { now = null; back = null; toggled(); } });
    return { frame, root: modal.root, close() { if (!gone) modal.dismiss(); } };
  }

  function floating(widget: SpindleFloatWidgetHandle, start: Rect, asSheet: boolean) {
    const { root } = widget, { memory } = services;
    let rect = start, sheet = asSheet;
    const frame = createWorldFrame({ root, place: sheet ? 'sheet' : 'window', services, onClose: close, onSize() {
      memory.patch({ big: memory.get().big !== true });
      fit();
    } });
    const grips = [['ew-resize', 'top:46px;right:0;bottom:14px;width:7px', 1, 0], ['ns-resize', 'left:0;right:14px;bottom:0;height:7px', 0, 1], ['nwse-resize', 'right:0;bottom:0;width:18px;height:18px', 1, 1]] as const;
    const handles = grips.map(([cursor, where, wide, high]) => {
      const grip = document.createElement('div');
      grip.dataset.spindleFloatResizeHandle = widget.widgetId;
      grip.style.cssText = `position:absolute;z-index:2;touch-action:none;cursor:${cursor};${where}`;
      root.append(grip);
      resizeBy(grip, wide, high);
      return grip;
    });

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
    // The handles stand on the frame's edges and not inside its rounded, clipped corners.
    function look(big: boolean) {
      root.style.cssText = 'position:relative;width:100%;height:100%;';
      for (const grip of handles) grip.hidden = sheet || big;
    }
    // Lumiverse moves the widget; its size is ours to set.
    function resizeBy(grip: HTMLElement, wide: number, high: number) {
      grip.addEventListener('pointerdown', event => {
        if (event.button !== 0) return;
        event.preventDefault(); event.stopPropagation();
        const scale = uiScale(ctx), screen = viewport(ctx), from = { x: event.clientX, y: event.clientY, width: rect.width, height: rect.height };
        let frameId = 0;
        const move = (next: PointerEvent) => {
          rect = { ...rect,
            width: Math.round(Math.max(LEAST.width, Math.min(from.width + wide * (next.clientX - from.x) / scale, screen.width - rect.x - 4))),
            height: Math.round(Math.max(LEAST.height, Math.min(from.height + high * (next.clientY - from.y) / scale, screen.height - rect.y - 4))) };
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
      // A large window that is dragged keeps its size; its place is not the one to come back to.
      if (memory.get().big !== true) memory.patch({ left: Math.round(x), top: Math.round(y) });
    });
    window.addEventListener('resize', fit);
    look(memory.get().big === true);
    return { frame, root, close() { window.removeEventListener('resize', fit); undrag(); frame.dispose(); call(() => widget.destroy()); } };
  }

  return {
    open, close,
    get isOpen() { return !!now; },
    refresh() { now?.frame.refresh(); },
    // With no chat there is nothing to show; another chat is shown from its beginning.
    chatChanged() { if (!services.readers.hasChat()) close(); else now?.frame.reset(); },
    dispose: close,
  };
}
