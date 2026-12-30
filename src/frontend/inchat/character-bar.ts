// The Character State bar under each story reply: what the people in it thought, then how they felt about you once it
// ended, as of that reply. The newest is open and older ones are closed, and a closed one is drawn when it is opened.
// Or it is a tab of the World State window instead: then no reply has a bar, and panel() gives that tab what the newest
// reply's bar would show. A port of upstream's host-character-state.js. It is only a display and never part of the
// message's text.
// Above the bar, and without one too, a reply has its notices, in this order: somebody wants to be your rival, until you
// answered (upstream's ui/rival-notice.js), your body needs looking after (ui/body-notice.js), people think worse of you, or
// better (ui/infamy-notice.js, ui/fame-notice.js), a quest was taken on or ended (ui/quest-notice.js), a title of Standing
// changed (ui/standing-notice.js). Each is there while its system is on and shown.
//
// Lumiverse keeps what ctx.dom.inject() puts under a message through scrolling, so a bar is put in once and then only
// changed. When the row comes back, the bar is put back here at once: Lumiverse does so only later, and a row that grows
// above the reader while scrolling up moves everything below it. The notices stand in the same part, so the two never change places. It goes into the message's outer row, below the bubble, where Lumiverse's swipe gestures do not reach.
import type { SpindleFrontendContext } from 'lumiverse-spindle-types';
import { bondsHere, senderOf, thinkerMoods } from '#up/host-world-card.js';
import { renderBodyNotice } from '#up/ui/body-notice.js';
import { renderFameNotice } from '#up/ui/fame-notice.js';
import { renderInfamyNotice } from '#up/ui/infamy-notice.js';
import { renderCharacterState } from '#up/ui/live-panels.js';
import { renderQuestNotices } from '#up/ui/quest-notice.js';
import { isWrittenReply } from '#up/ui/reply-blocks.js';
import { renderRivalNotices } from '#up/ui/rival-notice.js';
import { renderStandingNotices, titleChanges } from '#up/ui/standing-notice.js';
import { icon } from '#up/ui/ui.js';
import { peopleInWindow } from '#up/ui/world-dock.js';
import type { RadianceClient, StMessage } from '../../shared/contract.ts';
import type { ChatList } from './chat-list.ts';
import { drawnFrom } from './drawn-from.ts';
import type { BrowserMemory } from './local.ts';
import type { PeoplePanel } from './readers.ts';
import { styledRoot } from './styles.ts';
import { beatingAt } from './wound.ts';

export interface CharacterBars { refresh(): void; panel(starting: boolean): PeoplePanel | null; chatChanged(): void; dispose(): void }

// A reply of the story that was written: not yours, not a note, and not a picture an extension posted.
const isReply = (message: StMessage | undefined): message is StMessage => !!message && isWrittenReply(message);

/** A number for each message that stays the same while it and everything before it do. */
export function createMarks() {
  const known = new Map<string, { before: number; text: string; swipe: number; sent: string; hidden: boolean; mark: number }>();
  let count = 0;
  return {
    of(chat: StMessage[]): number[] {
      let before = 0;
      return chat.map(message => {
        const was = known.get(message.lumiId), hidden = !!message.is_system;
        if (was && was.before === before && was.text === message.mes && was.swipe === message.swipe_id && was.sent === message.send_date && was.hidden === hidden) return before = was.mark;
        known.set(message.lumiId, { before, text: message.mes, swipe: message.swipe_id, sent: message.send_date, hidden, mark: ++count });
        return before = count;
      });
    },
    next: () => ++count,
    clear() { known.clear(); },
  };
}

// This near to its end, the chat counts as being at the bottom.
const NEAR_BOTTOM = 40;
// After a bar is drawn, Lumiverse measures its rows anew and takes the chat to its end, some frames later and more
// than once. For this long the place of the chat is looked after.
const SETTLE = 1500;
// The end of a reply and its text come as two messages, in either order. For this long a reply counts as just written.
const ARRIVE = 3000;

/** What stands under one reply: its notices, and its bar. `key` is '' while there is no bar. */
interface Bar { wrapper: Element; root: ShadowRoot; notices: HTMLElement | null; news: string; box: HTMLElement; head: HTMLElement; body: HTMLElement; id: string; key: string; colorOf: unknown; html: string | null; swipe: number }

export function attachCharacterBars({ ctx, client, memory, list, openPage, answerRival }: {
  ctx: SpindleFrontendContext; client: RadianceClient; memory: BrowserMemory; list: ChatList; openPage(page: string | null, from?: HTMLElement): void;
  /** Saves the answer to a proposal; false sends you to the Rivals page. */
  answerRival(id: string, accepted: boolean): boolean;
}): CharacterBars {
  const bars = new Map<string, Bar>(), marks = createMarks();
  // By message id: whether you opened or closed its bar, and what it was when it turned out to have nothing to show.
  const byHand = new Map<string, boolean>(), nothing = new Map<string, string>();
  // By message id: what its notices of Standing say, and what all of them said when they last came in.
  const notices = new Map<string, { key: string; html: string }>(), greeted = new Map<string, string>();
  // By message id: until when it counts as written just now, while the chat was open; an opened chat and a hand edit bring none.
  const fresh = new Map<string, number>();
  // The messages the chat had when it was last looked at; null before the first look.
  let seen: Set<string> | null = null;
  let source: any = null, newest: string | null = null, newestAt = -1, last: string | null = null, beating: string | null | undefined, rewritten: string | null = null, frame = 0, disposed = false;

  // ------------------------------------------------------- what replies say --
  // The replies' thoughts and bonds, read once for each change of the chat or the workspace.
  function read(chat: StMessage[]) {
    const core = client.core!, scope = core.currentScope(), { scene, bonds, quests, rivals, fame, body, worldState, palette } = core.services;
    // Without the time of the save: every page opened in the workspace saves it anew.
    const state = scope ? `${scope}\n${core.storage.getItem(scope)?.replace(/"lastSaved":"[^"]*",?/, '')}` : null;
    const user = core.snapshot.context.userName, at = marks.of(chat), end = at.at(-1) ?? 0;
    const same = source?.state === state && source.user === user;
    if (same && source.last === end && source.size === chat.length) return source;
    const bar = state === null ? null : scene.bar(), history = bar?.bonds ? bonds.history() : null;
    const turns = bar?.quests ? quests.turns() : null, asking = state === null ? null : rivals.waiting(), named = state === null ? null : fame.turns(), hurt = bar?.body ? body.turns() : null;
    return source = { state, last: end, user, size: chat.length, at, version: same ? source.version : marks.next(),
      on: !!(bar?.thoughts || history), colorOf: bar?.thoughts || history ? palette.speakers() : null, thoughts: bar?.thoughts ?? (() => []), history, turns, asking, named, hurt, beating: beatingAt(hurt, body.view, chat.length), met: history ? worldState.met() : Infinity };
  }
  // What a bar shows; '' when there is nothing. Everything from a reply is escaped by upstream's renderer.
  function contents(message: StMessage, index: number, bondsAll = memory.get().bondsAll === true): string {
    const people = source.history?.at(index) ?? [], facts = client.core!.services.worldState.at(index), thoughts = source.thoughts(message, senderOf(message, facts, people));
    const split = source.history ? bondsHere({ view: { people, fields: source.history.fields } }, facts, { at: index + 1, askers: () => source.history.askers(index) }) : null;
    return renderCharacterState({ thoughts, moods: thinkerMoods(thoughts.map((item: any) => item.name), facts), bondsAll, colorOf: source.colorOf,
      bonds: split && (split.people.length || split.starting.length) ? { ...split, fields: source.history.fields, at: index + 1 } : null });
  }

  /** The notices of a reply; '' when it has none. key: what those of Standing are read from; a quest's title can also change with a later reply. */
  function noticesOf(id: string, index: number, key: string): string {
    let known = notices.get(id);
    if (known?.key !== key) notices.set(id, known = { key, html: source.history ? renderStandingNotices(titleChanges({ people: source.history.at(index), fields: source.history.fields }, index + 1)) : '' });
    const at = index + 1;
    return renderRivalNotices(source.asking?.get(at)) + renderBodyNotice(source.hurt?.get(at)) + renderInfamyNotice(source.named?.get(at)) + renderFameNotice(source.named?.get(at)) + renderQuestNotices(source.turns?.get(at)) + known.html;
  }

  /** The message a reply is being written into now: it has no bar until it is finished. */
  const writingInto = () => client.core?.snapshot.running?.writing ?? null;
  /** Words of it stand on the page: what Lumiverse draws it from, or else what it shows. */
  function begun(row: Element | undefined): boolean {
    const area = row?.querySelector('[data-component="MessageContent"]');
    return !!area && !!(drawnFrom(area)?.content ?? area.textContent ?? '').trim();
  }

  // ------------------------------------------------------------ in the window --
  const inWindow = () => peopleInWindow(client.core?.dock() ?? null);
  // What the newest reply's bar would show, for the World State window's tab; null while the bars stand under the
  // replies or there is nothing to keep.
  let panelled: PeoplePanel & { key: string; colorOf: unknown } | null = null;
  function panel(starting: boolean): PeoplePanel | null {
    const core = client.core;
    if (disposed || !core?.snapshot.context.chatId || !inWindow()) return null;
    const chat: StMessage[] = core.getContext().chat ?? [], { on, at, version, colorOf } = read(chat);
    if (!on) return null;
    // The one that is being written does not count. But one that goes on is told of itself as it begins.
    const writing = starting && core.snapshot.running?.type === 'continue' ? null : writingInto();
    const index = chat.findLastIndex(message => isReply(message) && message.lumiId !== writing);
    if (index < 0) return { here: '', all: '' };
    const key = `${at[index]}|${version}`;
    if (panelled?.key !== key || panelled.colorOf !== colorOf) panelled = { key, colorOf, here: contents(chat[index]!, index, false), all: contents(chat[index]!, index, true) };
    return panelled;
  }

  // ------------------------------------------------------------ the replies --
  const isOpen = (id: string) => byHand.get(id) ?? (id === newest && memory.get().stateOpen !== false);
  function sync() {
    if (disposed) return;
    const core = client.core, chat: StMessage[] = core?.snapshot.context.chatId ? core.getContext().chat ?? [] : [];
    if (!core || !chat.length) { for (const bar of [...bars.values()]) drop(bar); if (core) seen = new Set(); return; }
    const said = read(chat), on = said.on && !inWindow(), told = said.on || said.turns || said.asking || said.named || said.hurt, places = new Map(chat.map((message, index) => [message.lumiId, index]));
    const writing = writingInto();
    // One that came at once was never seen being written.
    for (const { lumiId } of chat) if (seen && !seen.has(lumiId)) fresh.set(lumiId, Date.now() + ARRIVE);
    seen = new Set(places.keys());
    for (const [id, until] of fresh) if (id !== writing) { if (until === Infinity) fresh.set(id, Date.now() + ARRIVE); else if (until < Date.now()) fresh.delete(id); }
    if (writing !== null) fresh.set(writing, Infinity);
    // A reply written anew is a new one, whose notices come in again; Lumiverse writes it into the same message.
    if (writing !== null && core.snapshot.running?.type === 'regenerate') greeted.delete(writing);
    const rows = new Map(list.rows().map(({ id, row }) => [id, row]));
    // A new reply is left out of the chat until it has text. Upstream's chat has it with its first words, which close the bar
    // of the reply before: it counts as the newest once they stand on the page.
    const coming = writing !== null && !places.has(writing) && begun(rows.get(writing)), reply = coming ? chat.length : chat.findLastIndex(isReply);
    // A reply taken away to be written again does not open the one before it meanwhile.
    if (!(reply < newestAt && core.snapshot.generating && newest !== null && !places.has(newest))) {
      // What you did with the newest is how the newest is shown, so with the next reply it closes.
      const now = coming ? writing : chat[reply]?.lumiId ?? null;
      if (newest && newest !== now) byHand.delete(newest);
      newest = now; newestAt = reply;
    }
    // The chat was left at a place of ours, and not at its end; the next message is followed all the same.
    const next = chat.at(-1)!.lumiId;
    if (last !== null && next !== last && left && Math.abs(left.area.scrollTop - left.top) <= NEAR_BOTTOM) settle(left.area, null);
    if (next !== last) left = null;
    last = next;
    // A reply that is written anew says nothing meanwhile, so no older heart starts. Lumiverse empties it a moment before it says
    // that it writes; one that stays empty, as nothing came, holds nothing back. A chat that is opened just then has no mark to keep.
    const end = chat.at(-1)!, emptied = !end.is_user && !end.is_system && !end.mes.trim();
    const anew = core.snapshot.generating && ['swipe', 'regenerate'].includes(core.snapshot.running?.type ?? '');
    if (anew || beating === undefined && emptied) rewritten = writing ?? end.lumiId; else if (!emptied) rewritten = null;
    if (beating === undefined || !(anew || emptied && rewritten !== end.lumiId)) beating = chat[said.beating - 1]?.lumiId ?? null;
    let opened: Bar | null = null, moved = false;
    const area = scrollArea(list.rows()[0]?.row), atEnd = !!area && toEnd(area) <= NEAR_BOTTOM;
    // A bar that is scrolled away comes back as it was, so it is kept right too.
    for (const id of new Set([...rows.keys(), ...bars.keys()])) {
      const index = places.get(id) ?? -1, message = chat[index], row = rows.get(id);
      let bar = bars.get(id);
      // Lumiverse forgets what it kept for a message that was deleted, also when the same message comes back.
      if (bar && row && !bar.wrapper.isConnected && !replayed(bar, row)) { drop(bar); bar = undefined; moved = true; }
      // The newest one also shows what you set by hand since, when the replies after it were deleted.
      const key = `${source.at[index]}|${source.version}|${index === reply}`;
      const story = told && isReply(message) && id !== writing ? message : null, news = story ? noticesOf(id, index, key) : '';
      let shows = on && !!story && nothing.get(id) !== key && !!(index >= source.met || source.thoughts(story).length || source.history?.at(index).length);
      const open = shows && isOpen(id), full = `${key}|${open}|${open && memory.get().bondsAll === true}`;
      const known = bar?.key === full && (!open || bar.colorOf === source.colorOf), html = open && !known ? contents(story!, index) : '';
      // Known for certain only once it is read: nobody was there after all.
      if (open && !known && !html && !byHand.has(id)) { nothing.set(id, key); shows = false; }
      if (!shows && !news) { if (bar) { drop(bar); moved = true; } continue; }
      if (bar && row) inPlace(bar, row);
      if (!bar) {
        if (!row) continue;
        bar = build(id, row) ?? undefined;
        if (!bar) continue;
      }
      if (bar.news !== news) { if (announce(bar, news)) opened = bar; moved = true; }
      bar.notices?.classList.toggle('is-beating', id === beating);
      if (!shows) { if (bar.key) { bar.box.remove(); bar.key = ''; bar.swipe = -1; moved = true; } continue; }
      if (known) continue;
      // Also when you swiped to another version of the reply.
      if (open && id === newest && bar.swipe !== story!.swipe_id) opened = bar;
      if (!bar.key) bar.root.append(bar.box);
      bar.key = full; bar.colorOf = source.colorOf; bar.swipe = story!.swipe_id; moved = true;
      draw(bar, open, html);
    }
    if (moved && atEnd && !byYou) settle(area!, opened);
    byYou = false;
  }
  // Lumiverse puts a kept bar back a moment after its row; until then it is neither gone nor there.
  const waiting = new WeakMap<Element, number>();
  function replayed(bar: Bar, row: Element) {
    const since = waiting.get(row) ?? Date.now();
    waiting.set(row, since);
    if (Date.now() - since > 1500) return false;
    setTimeout(refresh, 400);
    return true;
  }
  // The bubble is drawn anew in another chat style, and then comes after the bar.
  function inPlace(bar: Bar, row: Element) {
    if (bar.wrapper.parentElement !== row) return;
    for (let node = bar.wrapper.nextElementSibling; node; node = node.nextElementSibling) if (ctx.dom.getMessageId(node) === bar.id && node.matches('[data-component]')) { row.append(bar.wrapper); return; }
  }

  // ---------------------------------------------------------------- the bar --
  function build(id: string, row: Element): Bar | null {
    let wrapper: Element;
    try { wrapper = ctx.dom.inject(row, '<div></div>', 'beforeend'); } catch { return null; }
    const host = wrapper.firstElementChild as HTMLElement, box = document.createElement('div');
    box.className = 'radiance-cstate rw-ext';
    box.innerHTML = `<button type="button" class="radiance-cstate-head" aria-expanded="false"><span>Character State</span>${icon('down')}</button><div class="radiance-cstate-body" hidden></div>`;
    const bar: Bar = { wrapper, root: styledRoot(host, 'bar', ctx.assets), notices: null, news: '', box, head: box.querySelector<HTMLElement>('.radiance-cstate-head')!, body: box.querySelector<HTMLElement>('.radiance-cstate-body')!, id, key: '', colorOf: null, html: null, swipe: -1 };
    box.addEventListener('click', event => {
      if (!(event.target instanceof Element)) return;
      if (event.target.closest('.radiance-cstate-head')) { toggle(bar); return; }
      const who = event.target.closest<HTMLElement>('[data-rp-bonds]')?.dataset.rpBonds;
      if (who) { keepReading(bar); memory.patch({ bondsAll: who === 'all' }); byYou = true; sync(); stay(bar); return; }
      const page = event.target.closest<HTMLElement>('[data-nav]');
      if (page) openPage(page.dataset.nav || null, page);
    });
    // A button presses itself on these; Lumiverse has shortcuts of its own.
    box.addEventListener('keydown', event => { if (event.key === 'Enter' || event.key === ' ') event.stopPropagation(); });
    bars.set(id, bar);
    return bar;
  }
  // Removed by hand too: Lumiverse does nothing for one it has forgotten, and putBack() may have it on the page again.
  function drop(bar: Bar) { bars.delete(bar.id); ctx.dom.uninject(bar.wrapper); bar.wrapper.remove(); }
  // Accept or Deny in a rival's notice, which goes away with the answer, and the line that opens a page.
  function answered(bar: Bar, event: MouseEvent) {
    if (!(event.target instanceof Element)) return;
    const page = event.target.closest<HTMLElement>('[data-nav]');
    if (page) { openPage(page.dataset.nav || null, page); return; }
    const button = event.target.closest<HTMLElement>('[data-rival]');
    // A double click is one answer: by then the next rival's button stands in the same place.
    if (!button || event.detail > 1) return;
    // What is left does not come in again.
    fresh.delete(bar.id);
    if (!answerRival(button.dataset.rival!, button.dataset.answer === 'accept')) { openPage('rivals', button); return; }
    keepReading(bar); byYou = true; sync(); stay(bar);
  }
  /** Whether they come in now, under the reply that was just written. */
  function announce(bar: Bar, html: string): boolean {
    bar.news = html;
    if (!html) { bar.notices?.remove(); bar.notices = null; return false; }
    if (!bar.notices) {
      bar.notices = document.createElement('div');
      // Or they would come in again whenever Lumiverse puts a reply that was scrolled away back on the page.
      // Not before the last one ended: the light on a fame notice runs longer than the notice moves. What a notice of Body
      // State does goes on for good, and is not waited for.
      bar.notices.addEventListener('animationend', event => { const node = event.currentTarget as Element; if (!node.getAnimations({ subtree: true }).some(one => one.playState !== 'finished' && one.effect?.getComputedTiming().endTime !== Infinity)) node.classList.remove('is-new'); });
      bar.notices.addEventListener('click', event => { answered(bar, event); });
      bar.notices.addEventListener('keydown', event => { if (event.key === 'Enter' || event.key === ' ') event.stopPropagation(); });
      bar.root.prepend(bar.notices);
    }
    // They come in once, under the reply that was just written.
    const met = !!greeted.get(bar.id)?.includes(html), isNew = bar.id === newest && fresh.has(bar.id) && !met;
    bar.notices.className = `radiance-notices rw-ext${isNew ? ' is-new' : ''}`;
    if (!met) greeted.set(bar.id, html);
    bar.notices.innerHTML = html;
    return isNew;
  }
  function draw(bar: Bar, open: boolean, html: string) {
    bar.box.classList.toggle('is-open', open);
    bar.head.setAttribute('aria-expanded', String(open));
    bar.body.hidden = !open;
    const next = open ? html || '<div class="rp-panel-empty">Nobody else is in this scene.</div>' : '';
    if (bar.html === next) return;
    bar.html = next;
    // The button in use keeps the focus when the bar is drawn again.
    const active = (bar.box.getRootNode() as ShadowRoot).activeElement, held = active && bar.body.contains(active) ? (active as HTMLElement).dataset : null;
    bar.body.innerHTML = next;
    if (held) bar.body.querySelector<HTMLElement>(held.rpBonds ? `[data-rp-bonds="${held.rpBonds === 'all' ? 'all' : 'here'}"]` : '[data-nav]')?.focus({ preventScroll: true });
  }
  function toggle(bar: Bar) {
    const open = !bar.box.classList.contains('is-open');
    keepReading(bar);
    byHand.set(bar.id, open);
    // The next replies come the way the newest was left.
    if (bar.id === newest) memory.patch({ stateOpen: open });
    byYou = true;
    sync();
    if (open) requestAnimationFrame(() => requestAnimationFrame(() => { reveal(bar); stay(bar); })); else stay(bar);
  }

  // ---------------------------------------------------------------- scrolling --
  // Bars come and go without moving what is being read: at its end the chat stays there, and anywhere else Lumiverse's
  // own list keeps the reader's place. This event of its own says that a part of a message was opened by hand, so that
  // it does not follow the end of the chat then; a host that does not know it ignores it.
  const keepReading = (bar: Bar) => bar.wrapper.dispatchEvent(new CustomEvent('lumiverse:collapsible-toggle-layout', { bubbles: true, composed: true }));
  function scrollArea(node: Element | undefined): HTMLElement | null {
    let area = node?.parentElement ?? null;
    while (area && !/auto|scroll/.test(getComputedStyle(area).overflowY)) area = area.parentElement;
    return area;
  }
  const toEnd = (area: HTMLElement) => area.scrollHeight - area.scrollTop - area.clientHeight;
  // The place the chat was left at by what this bar did, while it is not the end. Lumiverse takes it for a place you
  // scrolled to and would not follow the next message there. SillyTavern does.
  let left: { area: HTMLElement; top: number } | null = null, byYou = false;
  function stay(bar: Bar) { const area = scrollArea(bar.wrapper); if (area) left = { area, top: area.scrollTop }; }
  // A bar opened at the lower edge comes into view, its line first.
  function reveal(bar: Bar) {
    const area = scrollArea(bar.wrapper);
    if (!area) return;
    const box = bar.box.getBoundingClientRect(), shown = area.getBoundingClientRect(), below = Math.min(box.bottom - shown.bottom + 8, box.top - shown.top - 8);
    if (below > 0) area.scrollTop += below;
  }
  // The chat stands at its end and stays there. The open bar of a reply that has just come takes the lower half of the
  // view at most, and its notices with it three quarters, so the reply's last lines stay where they are being read. Your own scrolling is left alone.
  let unsettle = () => {};
  function settle(area: HTMLElement, bar: Bar | null) {
    unsettle();
    // Looked at in every frame, not on scroll events: Lumiverse can take the chat back to its end within one frame.
    const until = Date.now() + SETTLE, hands = ['wheel', 'touchstart', 'pointerdown', 'keydown'];
    let next = requestAnimationFrame(look), told = false;
    function look() {
      if (Date.now() > until || !area.isConnected) { stop(); return; }
      next = requestAnimationFrame(look);
      // How far down the chat may go before the bar stands above the middle, or the notices in the first quarter; below
      // zero, one stands too high.
      const above = (node: Element | null | undefined, share: number) => node?.isConnected ? node.getBoundingClientRect().top - area.getBoundingClientRect().top - area.clientHeight * share : Infinity;
      const room = Math.min(bar?.box.classList.contains('is-open') ? above(bar.box, 1 / 2) : Infinity, above(bar?.notices, 1 / 4));
      const by = Math.max(Math.min(toEnd(area), room), -area.scrollTop);
      if (Math.abs(by) > 1) {
        // Or Lumiverse goes on taking the chat to its end.
        if (by < 0) { keepReading(bar!); told = true; }
        area.scrollTop += by;
        left = null;
      }
      // Once told, Lumiverse does not follow the next message, wherever the chat stands: when a chat opens it first guesses
      // how tall the messages are, and the end can come back into view by itself. So that place is ours too.
      if (told || Math.abs(by) > 1 && toEnd(area) > NEAR_BOTTOM) left = { area, top: area.scrollTop };
    }
    function stop() {
      cancelAnimationFrame(next);
      for (const type of hands) document.removeEventListener(type, stop, { capture: true });
      unsettle = () => {};
    }
    for (const type of hands) document.addEventListener(type, stop, { capture: true, passive: true });
    unsettle = stop;
  }

  // A row that comes back has its bar before anything can measure it, or the chat would jump by the bar's height.
  function putBack() {
    for (const { id, row } of list.rows()) {
      const bar = bars.get(id);
      if (bar && !bar.wrapper.isConnected) row.append(bar.wrapper);
    }
  }
  // All changes of one frame are drawn at once.
  function refresh() { if (!frame && !disposed) frame = requestAnimationFrame(() => { frame = 0; sync(); }); }
  // The text of a reply being written changes with every word; only its first ones are news to the bars.
  const undo = [list.onChange((touched, rows) => {
    if (rows) putBack();
    const writing = writingInto();
    if (rows || writing !== null && writing !== newest && [...touched].some(row => ctx.dom.getMessageId(row) === writing)) refresh();
  })];
  refresh();
  return {
    refresh, panel,
    chatChanged() {
      for (const bar of [...bars.values()]) drop(bar);
      byHand.clear(); nothing.clear(); notices.clear(); greeted.clear(); fresh.clear(); seen = null; marks.clear(); source = null; panelled = null; newest = null; newestAt = -1; last = null; beating = undefined; rewritten = null; left = null;
      refresh();
    },
    dispose() { disposed = true; unsettle(); cancelAnimationFrame(frame); for (const stop of undo) stop(); for (const bar of [...bars.values()]) drop(bar); },
  };
}
