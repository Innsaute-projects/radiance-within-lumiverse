// The World State window's frame: its header and buttons around the panel, the same wherever it stands.
//
// The shadow host itself is what scrolls. Lumiverse's touch guard on installed iPhones looks for something scrollable
// from outside the shadow root; with the scroller inside, it would find none and block every swipe.
import { icon } from '#up/ui/ui.js';
import { styledRoot } from './styles.ts';
import { createWorldPanel, type PanelView } from './world-panel.ts';
import type { BrowserMemory } from './local.ts';
import { narrowPage, PHONE_WIDTH } from './place.ts';
import type { Readers } from './readers.ts';

export type FramePlace = 'window' | 'sheet' | 'modal' | 'dock';
export interface FrameServices {
  readers: Readers;
  presetNote(): string | null;
  memory: BrowserMemory;
  view: PanelView;
  openPage(page: string | null): void;
  /** Selects the Radiance Within preset and says how it went. */
  turnOn(): Promise<void>;
}
export interface FrameOptions {
  root: HTMLElement;
  place: FramePlace;
  services: FrameServices;
  /** The dock has no way to be closed, as in upstream: the World State page of the workspace switches it. */
  onClose?(): void;
  /** The size button: make the window large or not, or open the dock's large window. */
  onSize?(): void;
  /** What scrolls, where that is not the frame itself (Lumiverse's pop-up). */
  scroller?: () => HTMLElement;
}
export interface WorldFrame {
  readonly host: HTMLElement;
  readonly head: HTMLElement;
  setPlace(place: FramePlace): void;
  setBig(big: boolean): void;
  setDock(side: 'left' | 'right', size: number): void;
  /**
   * Draws soon, once for many changes at the same moment. The window waits for the end of a reply that is being written,
   * as upstream's does; `always`: for what you chose yourself.
   */
  refresh(always?: boolean): void;
  reset(): void;
  focus(): void;
  dispose(): void;
}

const EXPAND = '<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 3H3v6M15 3h6v6M9 21H3v-6M15 21h6v-6"/></svg>';
const COMPRESS = '<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 9h6V3M21 9h-6V3M3 15h6v6M21 15h-6v6"/></svg>';
const SETTLE = 40;

export function createWorldFrame({ root, place, services, onClose, onSize, scroller }: FrameOptions): WorldFrame {
  const { readers } = services;
  const host = document.createElement('div');
  root.append(host);
  const shadow = styledRoot(host, 'panels');
  const frame = document.createElement('div');
  frame.id = 'radiance-hud-window';
  frame.dataset.native = '';
  frame.tabIndex = -1;
  frame.innerHTML = `<header class="radiance-hud-head">
      <span class="radiance-hud-grip" aria-hidden="true">${icon('grip')}</span><span class="radiance-hud-icon" aria-hidden="true">${icon('globe')}</span><strong id="radiance-hud-title">World State</strong><span class="radiance-hud-where" aria-live="polite"></span>
      <span class="radiance-hud-tools">
        <button type="button" class="menu_button radiance-hud-page" aria-label="Open this tab's page in the workspace" title="Open this tab's page in the workspace">${icon('pen')}<span>Edit</span></button>
        <button type="button" class="menu_button radiance-hud-size"></button>
        <button type="button" class="menu_button radiance-hud-close" aria-label="Close World State" title="Close">${icon('close')}</button>
      </span>
    </header>
    <div class="radiance-hud-body"></div>`;
  shadow.append(frame);
  const part = (selector: string) => frame.querySelector<HTMLElement>(selector)!;
  const head = part('.radiance-hud-head'), where = part('.radiance-hud-where'), content = part('.radiance-hud-body');
  const pageButton = part('.radiance-hud-page'), sizeButton = part('.radiance-hud-size');

  const panel = createWorldPanel({
    content, scroller: scroller ?? (() => host), readers, presetNote: services.presetNote, memory: services.memory, view: services.view, openPage: services.openPage,
    turnOn: services.turnOn,
  });
  pageButton.addEventListener('click', () => services.openPage(panel.page()));
  sizeButton.addEventListener('click', () => onSize?.());
  part('.radiance-hud-close').addEventListener('click', () => onClose?.());

  // Lumiverse drags a floating widget from wherever it is pressed: only the header reaches it, so what is in the
  // window can be selected and scrolled.
  content.addEventListener('pointerdown', event => event.stopPropagation());
  content.addEventListener('contextmenu', event => event.stopPropagation());
  frame.addEventListener('keydown', event => {
    if (event.key === 'Escape') { if (current === 'dock' || current === 'modal') return; event.stopPropagation(); onClose?.(); return; }
    // Lumiverse has shortcuts of its own on these.
    if (['Enter', ' ', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End'].includes(event.key)) event.stopPropagation();
  });
  // A click in the dock leaves you typing where you were.
  let typing: HTMLElement | null = null;
  frame.addEventListener('mousedown', event => {
    const active = document.activeElement;
    typing = current === 'dock' && active instanceof HTMLTextAreaElement && active.closest('[data-component="InputArea"]') ? active : null;
    if (typing && event.target instanceof Element && event.target.closest('button, summary, a, [role="button"]')) event.preventDefault();
  }, true);
  frame.addEventListener('click', () => { typing?.focus({ preventScroll: true }); typing = null; });

  // "Live", or that a reply is being written and the window shows what it was told.
  function sayLive() {
    const writing = readers.writing(), text = writing ? 'Reply in progress' : 'Live';
    frame.classList.toggle('is-writing', writing);
    if (where.textContent !== text) where.textContent = text;
  }
  function draw() { sayLive(); panel.draw(); }
  let timer: ReturnType<typeof setTimeout> | undefined;
  function refresh(always = false) {
    if (current !== 'dock' && !always && readers.generating()) return;
    timer ??= setTimeout(() => { timer = undefined; draw(); }, SETTLE);
  }
  const stop = readers.onWriting(() => { sayLive(); refresh(readers.writing()); });

  let current = place;
  const label = (button: HTMLElement, text: string) => { button.title = text; button.setAttribute('aria-label', text); };
  function setBig(big: boolean) {
    if (current === 'dock') { sizeButton.innerHTML = EXPAND; sizeButton.removeAttribute('aria-pressed'); label(sizeButton, 'Open the large window'); return; }
    sizeButton.innerHTML = big ? COMPRESS : EXPAND;
    sizeButton.setAttribute('aria-pressed', String(big));
    head.style.cursor = big ? 'default' : '';
    label(sizeButton, big ? 'Back to the size you set' : 'Make the window large');
  }
  function setPlace(next: FramePlace) {
    current = next;
    frame.classList.toggle('is-sheet', next === 'sheet');
    frame.classList.toggle('is-modal', next === 'modal');
    // A phone on its side has the whole screen and room across: only an upright one is laid out narrow.
    frame.classList.toggle('is-narrow', next === 'sheet' && narrowPage() || next === 'modal' && innerWidth <= PHONE_WIDTH);
    frame.classList.toggle('is-docked', next === 'dock');
    frame.setAttribute('role', next === 'dock' ? 'complementary' : 'dialog');
    frame.setAttribute('aria-labelledby', 'radiance-hud-title');
    if (next === 'dock') frame.removeAttribute('aria-modal'); else frame.setAttribute('aria-modal', 'false');
    host.style.cssText = next === 'modal' ? '' : 'width:100%;height:100%;overflow:auto;overscroll-behavior:contain;touch-action:pan-x pan-y pinch-zoom;user-select:text;-webkit-user-select:text;scrollbar-width:thin;scrollbar-color:#4b6177 transparent;background:#0d1d2f;'
      + (next === 'window' ? 'border:1px solid #8c79609c;border-radius:12px;box-shadow:0 18px 50px #000b,0 0 0 1px #00000040;' : '');
    // Only the header moves the window, so a finger on it must not scroll.
    head.style.touchAction = next === 'window' ? 'none' : '';
  }
  setPlace(place);
  setBig(services.memory.get().big === true);
  draw();

  return {
    host, head, setPlace, setBig, refresh,
    setDock(side, size) { frame.dataset.side = side; frame.style.setProperty('--dock-size', String(size / 100)); },
    reset() { panel.reset(); draw(); },
    focus() { frame.focus({ preventScroll: true }); },
    dispose() { clearTimeout(timer); stop(); panel.dispose(); host.remove(); },
  };
}
