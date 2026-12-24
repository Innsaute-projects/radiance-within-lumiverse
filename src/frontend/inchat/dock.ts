// "Open in the Background" (upstream host-dock.js): the World State window stands open beside the chat, in every chat
// of the account, as a Lumiverse dock panel. The choices are upstream's (on, side, size) and kept in its settings.
import type { SpindleDockPanelHandle, SpindleDockPanelOptions, SpindleFrontendContext } from 'lumiverse-spindle-types';
import { dockSettings } from '#up/ui/world-dock.js';
import type { RadianceClient } from '../../shared/contract.ts';
import { createWorldFrame, type FrameServices, type WorldFrame } from './world-frame.ts';
import { DOCK, dockFits, dockWidth, touchScreen, viewport } from './place.ts';

export interface DockChoices { on: boolean; side: 'left' | 'right'; size: number }
/** Why the dock is not seen although it is switched on. */
export type DockRoom = 'panel' | 'none' | 'refused';
export interface Dock {
  /** Follows the choices, the chat and the room there is. */
  place(): void;
  room(): DockRoom;
  refresh(): void;
  chatChanged(): void;
  dispose(): void;
}
export const dockChoices = (client: RadianceClient): DockChoices => dockSettings(client.core?.dock() ?? null);

// Lumiverse stands side panels on the side chosen in its own settings; this asks it to keep to the one chosen here.
// It is not in the published types, and a host that does not know it ignores it.
type DockOptions = SpindleDockPanelOptions & { respectRequestedEdge?: boolean };

export function createDock(ctx: SpindleFrontendContext, client: RadianceClient, services: FrameServices, large: { open(): void; readonly isOpen: boolean }): Dock {
  let now: { panel: SpindleDockPanelHandle; frame: WorldFrame; side: string; watch: ResizeObserver } | null = null;
  let refused = false, disposed = false;

  function take() {
    const shown = now;
    now = null;
    if (!shown) return;
    shown.watch.disconnect();
    shown.frame.dispose();
    try { shown.panel.destroy(); } catch { /* Lumiverse took it away already. */ }
  }
  function place() {
    if (disposed) return;
    const choices = dockChoices(client);
    if (!choices.on) refused = false;
    // As upstream: the large window stands in for it while it is open.
    if (!choices.on || large.isOpen || !services.readers.hasChat() || !dockFits(viewport(ctx), touchScreen(), choices.size)) { take(); return; }
    // Closed from Lumiverse's side (its Extension UI list, or the permission was withdrawn and given again).
    if (now && (now.side !== choices.side || !now.panel.root.isConnected && !fresh)) take();
    if (!now) stand(choices);
    now?.frame.setDock(choices.side, choices.size);
  }
  // The panel is put on the page a moment after it is asked for.
  let fresh = false;
  function stand(choices: DockChoices) {
    let panel: SpindleDockPanelHandle;
    const options: DockOptions = { edge: choices.side, title: 'World State', size: dockWidth(services.memory.get()), minSize: DOCK.least, maxSize: DOCK.most, resizable: true, chromeless: true, respectRequestedEdge: true };
    try { panel = ctx.ui.requestDockPanel(options); refused = false; } catch (error) {
      if (!refused) console.info('[Radiance Within] The World State dock could not be opened.', error);
      refused = true;
      return;
    }
    fresh = true;
    setTimeout(() => { fresh = false; }, 1000);
    const { root } = panel;
    root.style.cssText = `height:100%;box-sizing:border-box;background:#0d1d2f;border-${choices.side === 'left' ? 'right' : 'left'}:1px solid #8c79609c;`;
    const frame = createWorldFrame({ root, place: 'dock', services, onSize: () => large.open(), onClose() { client.core?.setDock({ on: false }); place(); } });
    // The width you drag it to is kept.
    let timer: ReturnType<typeof setTimeout> | undefined;
    const watch = new ResizeObserver(() => { clearTimeout(timer); timer = setTimeout(() => { const width = Math.round(root.offsetWidth); if (now?.panel === panel && width >= DOCK.least && width !== dockWidth(services.memory.get())) services.memory.patch({ dockWidth: width }); }, 400); });
    watch.observe(root);
    now = { panel, frame, side: choices.side, watch };
    // Its contents are measured once it stands on the page.
    requestAnimationFrame(() => requestAnimationFrame(() => now?.panel === panel && frame.refresh()));
  }
  const resized = () => place();
  window.addEventListener('resize', resized);

  return {
    place,
    room: () => now || large.isOpen ? 'panel' : refused ? 'refused' : 'none',
    refresh() { now?.frame.refresh(); },
    chatChanged() { place(); now?.frame.reset(); },
    dispose() { disposed = true; window.removeEventListener('resize', resized); take(); },
  };
}
