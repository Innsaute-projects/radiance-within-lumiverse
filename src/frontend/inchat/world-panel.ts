// The inside of the World State window and of the dock: upstream's tabbed card (host-world-card.js) with its clicks,
// folds, open cards and story clock. A port of drawNative and buildWindow in upstream's host-buttons.js; what that does
// with Megumin Suite's cards is in megumin.ts. It only shows: every edit opens the workspace on the right page.
import { renderWorldCard, TAB_PAGES } from '#up/host-world-card.js';
import { handleBodyAction, resetBodySelection } from '#up/ui/body-state.js';
import { handleQuestAction } from '#up/ui/quest-state.js';
import { handleBuildingPanel, showCurrentRoom } from '#up/ui/building-layout.js';
import { systemOn } from '#up/ui/systems.js';
import { tickLiveClocks } from '#up/ui/live-panels.js';
import { icon } from '#up/ui/ui.js';
import type { BrowserMemory } from './local.ts';
import { meguminPresent } from './megumin.ts';
import type { Readers } from './readers.ts';

/** The open tab and the opened cards, shared by the window and the dock: enlarging the dock shows the same thing. */
export interface PanelView { tab: string; open: Set<string> }
export const panelView = (): PanelView => ({ tab: 'world', open: new Set() });

export interface WorldPanelOptions {
  /** The element whose contents the panel owns. */
  content: HTMLElement;
  /** What scrolls: the shadow host, or the pop-up it stands in. */
  scroller: () => HTMLElement;
  readers: Readers;
  /** Why the preset in use does not count, where there is more to say than its name (tags-preset.ts). */
  presetNote(): string | null;
  memory: BrowserMemory;
  view: PanelView;
  openPage(page: string | null): void;
  turnOn(): Promise<void>;
}
export interface WorldPanel {
  /** Draws when something shown changed since the last time. */
  draw(): void;
  /** The workspace page of the open tab. */
  page(): string;
  /** Another chat: nothing stays open or scrolled from the last one. */
  reset(): void;
  dispose(): void;
}

// The card's HTML without the running clock's minutes, to tell a real change from the clock moving on.
const clockless = (html: string) => html.replace(/(<strong data-rp-clock[^>]*>)[^<]*/g, '$1').replace(/(<strong data-rp-date>)[^<]*/g, '$1');
// The one Font Awesome icon in the card. Lumiverse has no such font.
const POWER = '<i class="fa-solid fa-power-off" aria-hidden="true"></i>';
const press = (event: KeyboardEvent) => event.key === 'Enter' || event.key === ' ';

export function createWorldPanel({ content, scroller, readers, presetNote, memory, view, openPage, turnOn }: WorldPanelOptions): WorldPanel {
  let drawn = '', values: Record<string, any> | null = null;
  const cleanups: (() => void)[] = [];
  function listen<K extends keyof HTMLElementEventMap>(type: K, fn: (event: HTMLElementEventMap[K]) => void, capture = false) {
    content.addEventListener(type, fn, capture);
    cleanups.push(() => content.removeEventListener(type, fn, capture));
  }
  const active = () => (content.getRootNode() as ShadowRoot | Document).activeElement as HTMLElement | SVGElement | null;
  const all = <T extends HTMLElement = HTMLElement>(selector: string) => [...content.querySelectorAll<T>(selector)];
  const shownTab = () => content.querySelector<HTMLElement>('[data-rw-panel]')?.dataset.rwPanel;
  const redraw = () => { drawn = ''; draw(); };

  // ------------------------------------------------------------- drawing --
  function draw() {
    const data = readers.world(), scene = readers.scene(), abilities = readers.abilities(), people = readers.people();
    values = readers.values();
    // Body State and the quest journal as the story left them: the stored values with the replies' reports applied.
    for (const projected of [readers.body(), readers.quests()]) if (projected && values) values = { ...values, ...projected };
    const layout = view.tab === 'layout' && systemOn(values, 'layout') ? readers.layout() : null;
    const html = String(renderWorldCard(data ? { ...data, active: readers.active(), presetName: readers.presetName(), presetNote: presetNote() } : null,
      { tab: view.tab, scene, values, megumin: meguminPresent(), folds: memory.get().folds ?? {}, layout, abilities, colorOf: readers.colors(),
        people: people && { html: people[memory.get().bondsAll === true ? 'all' : 'here'] } })).replace(POWER, icon('power'));
    const same = clockless(html);
    if (same === drawn) return;
    const box = scroller(), top = box.scrollTop, before = shownTab(), focus = focusKey();
    content.innerHTML = html;
    drawn = same;
    // A tab drawn again stays where it was read; another tab starts at its top.
    const now = shownTab();
    box.scrollTop = now === before ? top : 0;
    if (view.tab === 'layout') showCurrentRoom(content);
    tickLiveClocks(content);
    for (const card of all('[data-rp-person]')) if (view.open.has(card.dataset.rpPerson!)) setCard(card, true);
    for (const part of all<HTMLDetailsElement>('[data-rp-keep]')) if (view.open.has(part.dataset.rpKeep!)) part.open = true;
    markCut();
    // A tab that is gone from the block stack: the one shown instead is the one Edit opens.
    if (now) view.tab = now;
    // Focus stays on the same control after a redraw, or in the window, so Escape still closes it.
    if (focus) (findFocus(focus) ?? content.closest<HTMLElement>('[tabindex]'))?.focus({ preventScroll: true });
  }
  // What names a control across a redraw: its tab, focus key, page or action.
  function focusKey(): { attr: string; value: string } | null {
    const node = active();
    if (!node || !content.contains(node)) return null;
    for (const attr of ['data-rw-tab', 'data-focus-key', 'data-text', 'data-rp-bonds', 'data-nav', 'data-act']) { const value = node.getAttribute(attr); if (value) return { attr, value }; }
    return { attr: '', value: '' };
  }
  const findFocus = (key: { attr: string; value: string }) => key.attr ? all(`[${key.attr}]`).find(node => node.getAttribute(key.attr) === key.value) ?? null : null;
  const focusOn = (node?: Element | null) => (node as HTMLElement | undefined)?.focus?.({ preventScroll: true });

  function showTab(id: string) {
    view.tab = id;
    redraw();
    const tab = all('[data-rw-tab]').find(item => item.dataset.rwTab === id);
    focusOn(tab);
    tab?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
  }

  // ---------------------------------------------------- cards that open in place --
  function setCard(card: HTMLElement, open: boolean) {
    card.classList.toggle('is-open', open);
    const button = card.querySelector<HTMLElement>('[data-rp-more]');
    if (!button) return;
    button.setAttribute('aria-expanded', String(open));
    button.title = open ? 'Show less' : 'Show everything';
    button.setAttribute('aria-label', `${open ? 'Show less about' : 'Show everything about'} ${card.dataset.rpPerson}`);
  }
  // "Show everything" stands only on a card with something cut short, or one already open.
  function markCut() {
    for (const card of all('[data-rp-person]')) {
      const button = card.querySelector<HTMLElement>('[data-rp-more]');
      if (!button) continue;
      const mood = card.querySelector<HTMLElement>('.rp-character-mood');
      const cut = card.classList.contains('is-open') || (!!mood && mood.scrollWidth > mood.clientWidth + 1)
        || [...card.querySelectorAll('dl > div')].some(row => row.scrollHeight > row.clientHeight + 1);
      if (button.hidden === cut) button.hidden = !cut;
    }
  }

  // -------------------------------------------------------------- clicks --
  // Choosing a part of the body or a layer stays here; editing opens the page.
  function bodyClick(control: HTMLElement) {
    const name = control.dataset.action!;
    if (name !== 'body:layer' && name !== 'body:select') { openPage('body'); return; }
    const fromList = name === 'body:select' && !control.closest('.bd-diagram');
    handleBodyAction(name, control, { state: { nativeMode: true, values: values ?? {} }, render: redraw });
    // A part chosen from the injury list while the body is scrolled out of sight: bring the body back into view.
    const card = fromList ? content.querySelector('.bs-live-body') : null;
    if (!card) return;
    const box = card.getBoundingClientRect(), frame = scroller(), shown = frame.getBoundingClientRect();
    if (box.bottom < shown.top + 100 || box.top > shown.bottom - 60) frame.scrollTo({ top: Math.max(0, frame.scrollTop + box.top - shown.top - 104), behavior: 'smooth' });
  }
  function questClick(control: HTMLElement) {
    const name = control.dataset.action!, key = control.dataset.focusKey;
    if (name !== 'quest:filter' && name !== 'quest:more') { openPage('quests'); return; }
    const nothing = () => {};
    try { handleQuestAction(name, control, { state: { nativeMode: true, values: values ?? {} }, render: redraw, changed: nothing, navigate: nothing, toast: nothing }); } catch { redraw(); }
    if (key) focusOn(all('[data-focus-key]').find(item => item.dataset.focusKey === key));
  }
  // Floors and rooms are picked here.
  function layoutClick(control: HTMLElement) {
    const { action, level, roomId } = control.dataset, onPlan = !!control.closest('svg');
    let done = true;
    try { done = handleBuildingPanel(action, control, { nativeMode: true, values: values ?? {}, host: readers.layout() ?? {} }); } catch { /* The plan is drawn again as it is. */ }
    if (!done) { openPage('layout'); return; }
    redraw();
    focusOn(all(`[data-action="${action === 'layout:floor' ? 'layout:floor' : 'layout:room-select'}"]`)
      .find(item => action === 'layout:floor' ? item.dataset.level === level : item.dataset.roomId === roomId && !!item.closest('svg') === onPlan));
  }
  function act(target: Element) {
    const near = (selector: string) => target.closest<HTMLElement>(selector);
    const tab = near('[data-rw-tab]');
    if (tab) { showTab(tab.dataset.rwTab!); return; }
    const more = near('[data-rp-more]')?.closest<HTMLElement>('[data-rp-person]');
    if (more) {
      const open = !more.classList.contains('is-open');
      setCard(more, open);
      if (open) view.open.add(more.dataset.rpPerson!); else view.open.delete(more.dataset.rpPerson!);
      markCut();
      return;
    }
    const whose = near('[data-rp-bonds]')?.dataset.rpBonds;
    if (whose) { memory.patch({ bondsAll: whose === 'all' }); draw(); return; }
    const control = near('[data-action]'), name = control?.dataset.action ?? '';
    if (control && name.startsWith('body:')) { bodyClick(control); return; }
    if (control && name.startsWith('quest:')) { questClick(control); return; }
    if (control && name.startsWith('layout:')) { layoutClick(control); return; }
    // A panel's own button names the workspace page it opens.
    const nav = near('[data-nav]');
    if (nav) { openPage(nav.dataset.nav || 'world'); return; }
    const own = near('[data-act]');
    if (own?.dataset.act === 'open-world') openPage(own.dataset.page || 'world');
    else if (own?.dataset.act === 'use-release') void turnOn().then(redraw);
    // Any other control edits something: that happens on the tab's page.
    else if (control) openPage(page());
  }
  const page = (): string => TAB_PAGES[view.tab] ?? 'blocks';

  listen('click', event => { if (event.target instanceof Element) act(event.target); });
  listen('keydown', event => {
    const target = event.target;
    if (!(target instanceof Element)) return;
    // Rooms and body parts drawn in the pictures are buttons without being <button>.
    if (press(event) && target.tagName !== 'BUTTON' && target.matches('[data-action^="layout:"], [data-action^="body:"]')) { event.preventDefault(); act(target); return; }
    const tab = target.closest<HTMLElement>('[data-rw-tab]');
    if (!tab || !['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
    const tabs = all('[data-rw-tab]'), at = tabs.indexOf(tab);
    const next = event.key === 'Home' ? 0 : event.key === 'End' ? tabs.length - 1 : (at + (event.key === 'ArrowRight' ? 1 : -1) + tabs.length) % tabs.length;
    event.preventDefault();
    showTab(tabs[next]!.dataset.rwTab!);
  });
  // A fold opened or closed is remembered (toggle does not bubble).
  listen('toggle' as keyof HTMLElementEventMap, event => {
    const node = event.target as HTMLDetailsElement;
    if (!node.isConnected) return;
    const fold = node.dataset?.rpFold, keep = node.dataset?.rpKeep;
    if (fold && /^[a-z-]{1,20}$/.test(fold)) {
      const folds = memory.get().folds ?? {};
      if (!!folds[fold] !== node.open) memory.patch({ folds: { ...folds, [fold]: node.open } });
    } else if (keep) { if (node.open) view.open.add(keep); else view.open.delete(keep); }
  }, true);

  // The width decides what is cut short.
  const sizes = new ResizeObserver(markCut);
  sizes.observe(content);
  // The story clock moves only with the roleplay; one shown as running still moves on each minute.
  const clock = setInterval(() => tickLiveClocks(content), 1000);

  return {
    draw, page,
    reset() { view.open.clear(); resetBodySelection(); scroller().scrollTop = 0; drawn = ''; },
    dispose() { sizes.disconnect(); clearInterval(clock); for (const undo of cleanups) undo(); content.replaceChildren(); },
  };
}
