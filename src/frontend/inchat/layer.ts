// The place in Lumiverse's chat view for what upstream puts on SillyTavern's page itself: the World State dock, its
// small tab and the Quick access menu. It is one of Lumiverse's own mounts, so it comes back with every chat, and
// Lumiverse's drawer and pop-ups lie over it.
import type { SpindleFrontendContext } from 'lumiverse-spindle-types';
import { styledRoot } from './styles.ts';

export interface Layer {
  /** As large as the chat view, with the styles of the World State window. Only what is put in it takes clicks. */
  readonly element: HTMLElement;
  readonly root: ShadowRoot;
  /** Runs when the chat view comes, goes or changes its size. */
  onSize(listener: () => void): void;
  /** Over the message box too, for a menu that opens there. */
  raise(on: boolean): void;
  dispose(): void;
}

export function createLayer(ctx: SpindleFrontendContext): Layer {
  const mount = ctx.ui.mount('chat_sidebar_right') as HTMLElement, element = document.createElement('div');
  mount.style.display = 'contents';
  element.style.cssText = 'position:absolute;inset:0;z-index:4;pointer-events:none;';
  mount.append(element);
  const listeners: (() => void)[] = [], sizes = new ResizeObserver(() => { for (const listener of listeners) listener(); });
  sizes.observe(element);
  return { element, root: styledRoot(element, 'layer'), onSize(listener) { listeners.push(listener); }, raise(on) { element.style.zIndex = on ? '1000' : '4'; }, dispose() { sizes.disconnect(); element.remove(); } };
}
