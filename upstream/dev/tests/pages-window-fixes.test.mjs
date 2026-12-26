// Faults found by looking at the pages and the World State window (2026-12-24): messages under a
// dialog, editors that lost typed text, the name of the preset, the floor plan's signs, the theme's
// text shadow, and stories written from right to left.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { harness } from './shell-fixture.mjs';
import { RELEASES, olderReleaseNames, releaseName } from '../extension/release/contract.js';
import { renderBuildingDiagram } from '../extension/ui/building-diagram.js';
import { renderLiveWorld } from '../extension/ui/live-panels.js';
import { changeHistory } from '../extension/ui/inventory-log.js';
import { freshChatState } from '../extension/ui/workspace-state.js';

const read = path => readFileSync(new URL(`../extension/${path}`, import.meta.url), 'utf8');
const said = h => h.elements.get('toasts').children.map(item => item.innerHTML).join(' ');

test('A message is lifted above an open dialog, whichever of the two comes first', () => {
  assert.match(read('ui/index.html'), /<div id="toasts"[^>]* popover="manual"/);
  const h = harness(), calls = [], box = h.elements.get('toasts');
  box.showPopover = () => calls.push(`show ${box.children.length}`); box.hidePopover = () => calls.push('hide');
  h.test.api.modal({ title: 'Add an item', body: '' });
  assert.deepEqual(calls, [], 'nothing to lift without a message');
  h.test.api.toast('Give the item a name.', { error: true });
  assert.deepEqual(calls, ['hide', 'show 1'], 'the newest thing shown is on top');
  h.test.api.closeModal(); calls.length = 0;
  h.test.api.modal({ title: 'Add an item', body: '' });
  assert.deepEqual(calls, ['hide', 'show 1'], 'and stays there when a dialog opens after it');
});

test('When SillyTavern does not select the preset, the message names one that ships', async () => {
  const h = harness();
  h.test.state.host = { useRelease: async () => ({ state: 'not-selected' }), presetEdited: async () => false, releaseStatus: () => null };
  await h.test.action('release:use', {});
  assert.match(said(h), new RegExp(`Pick “${releaseName}” in the Chat Completion presets`));
  assert.ok(RELEASES.some(release => release.name === releaseName));
  for (const name of olderReleaseNames) assert.ok(!said(h).includes(name));
});

test('Every form in a dialog that can hold typed text asks before it is thrown away', () => {
  const forms = [];
  for (const file of readdirSync(new URL('../extension/ui/', import.meta.url)).filter(name => name.endsWith('.js'))) {
    for (const [tag] of read(`ui/${file}`).matchAll(/<div class="(?:s-modal-form|bs-editor|rp-editor|dc-editor|qt-editor)(?: [^"]*)?"[^>]*/g)) forms.push([file, tag]);
    for (const [tag] of read(`ui/${file}`).matchAll(/<label [^>]*>(?=<span class="field-label">Name<\/span><input name="dmLabel")/g)) forms.push([file, tag]);
  }
  assert.ok(forms.length > 20, String(forms.length));
  // The list of a status block's lines only has ticks to set.
  const unguarded = forms.filter(([, tag]) => !/data-guard-changes/.test(tag) && !/data-card-found/.test(tag));
  assert.deepEqual(unguarded, []);
});

test('A room’s sign on the floor plan has room for the pin, the name and the count in SillyTavern’s own font', () => {
  const room = (id, name, x) => ({ id, name, kind: 'room', level: 0, x, y: 0, width: 14, height: 9, openings: [], furniture: [] });
  const location = { id: 'inn', name: 'Inn', width: 28, height: 9, rooms: [room('a', 'Common Room', 0), room('b', 'Map Room', 14)], furniture: [], openings: [], doors: [], windows: [] };
  const people = ['1', '2', '3', '4'].map((id, index) => ({ id, name: `P${id}`, color: '#AA0000', x: 3 + index * 2, y: 6, roomId: 'a', kind: index ? 'known' : 'user' }));
  const html = renderBuildingDiagram(location, { mode: 'inside', locationId: 'inn', roomId: 'a', occupants: people }, {});
  const sign = html.split('class="bd-room-label"').slice(1).find(part => part.includes('Common Room'));
  const [x, width] = [...sign.matchAll(/<rect x="([\d.-]+)"[^>]*? width="([\d.]+)"/g)][1].slice(1).map(Number), middle = Number(/<text x="([\d.-]+)"/.exec(sign)[1]);
  // Noto Sans at 14 px: "Common Room" (600) and " · 4" (500), measured in the browser.
  const text = 105 + 19;
  assert.match(sign, /Common Room<tspan[^>]*> · 4/);
  assert.ok(middle - text / 2 >= x + 18.8 + 3, `the pin ends at ${x + 18.8}, the name starts at ${middle - text / 2}`);
  assert.ok(middle + text / 2 <= x + width - 4, 'and the count ends inside the sign');
});

test('The window has no text shadow of the theme', () => {
  assert.match(read('host.css'), /#radiance-hud-window, #radiance-hud-window \*[^{]*\{ text-shadow: none; \}/);
});

test('A name written from right to left keeps to its own place in a sentence', () => {
  const world = { scene: { location: 'نزل الفانوس' }, player: {}, cast: [], threads: [], items: [], wealth: [], log: [] };
  const changes = { at: 3, scene: [], you: [], arrived: [{ name: 'سلمى', mood: 'قلقة (جدا)!', back: false }], left: [{ name: '<b>Bo', note: 'إلى القبو' }], people: [{ name: 'هيل', id: 'mood', label: 'Mood', from: 'هادئ', to: 'غاضب' }], items: [], moved: [], money: [], opened: [], closed: [], count: 3 };
  const html = renderLiveWorld({ values: {} }, { world, people: [] }, { changes });
  assert.match(html, /<span class="rp-drawer-preview"><bdi>سلمى<\/bdi> arrived · <bdi>&lt;b&gt;Bo<\/bdi> left · <bdi>هيل<\/bdi>’s mood<\/span>/);
  assert.match(html, /Arrived in the scene, <bdi>قلقة \(جدا\)!<\/bdi>/);
  assert.match(html, /Stepped away \(<bdi>إلى القبو<\/bdi>\)/);
  assert.match(html, /<b><bdi>هيل<\/bdi> · Mood<\/b><span>غاضب<\/span><span class="rp-was">was <bdi>هادئ<\/bdi><\/span>/);
  assert.match(changeHistory([{ at: 2, kind: 'item', name: 'مفتاح', from: 0, to: 1, why: 'هدية من هيل.' }]), /<small>Message 2 · <bdi>هدية من هيل\.<\/bdi><\/small>/);
  // Values that stand alone take their direction from their own script, in the window, the bar and the pages.
  assert.match(read('ui/live-panels.css'), /\.rw-ext :is\(dd,blockquote,strong,h3,h4\),[^{]*\.rp-scene-mood>p,[^{]*\{unicode-bidi:plaintext\}/);
  assert.match(read('ui/radiance.css'), /:is\(#page-content,#modal\) :is\(dd,blockquote,strong,h3,h4\),[^{]*textarea,[^{]*\{unicode-bidi:plaintext\}/);
});

test('An update that comes behind a dialog or a field in use is drawn once, when the dialog has closed or the field is left', async () => {
  const h = harness({}, { bridge: { load: () => null, fresh: () => freshChatState(), save() {}, hasChat: true } });
  const app = h.elements.get('app'), dialog = h.elements.get('modal'), document = h.context.document, page = document.activeElement;
  let html = app.innerHTML, draws = 0;
  Object.defineProperty(app, 'innerHTML', { get: () => html, set: value => { html = value; draws++; } });
  const field = name => { const node = h.node('INPUT'); node.name = name; node.matches = selector => selector.split(', ').includes('input'); return node; };
  const button = h.node('BUTTON'); button.matches = () => false;
  const frame = () => { h.flushFrames(); const count = draws; draws = 0; return count; };
  const reply = () => h.emitWindow('radiance-story-updated');
  const focus = async to => { const from = document.activeElement; document.activeElement = page; await h.emit('focusout', from, { relatedTarget: to }); document.activeElement = to; };
  h.test.navigate('inventory'); await h.flushTimers(); frame();
  await reply(); await reply();
  assert.equal(frame(), 1, 'at once with nothing in the way');
  assert.equal(frame(), 0);
  // Behind a dialog, however many come.
  const open = () => h.test.api.modal({ title: 'Find a setting', body: '<p>…</p>' }), close = async () => { h.test.api.closeModal(); await h.emitNode(dialog, 'close'); };
  open(); await reply(); assert.equal(frame(), 0); await reply(); assert.equal(frame(), 0);
  await close(); assert.equal(frame(), 1, 'once it has closed');
  open(); await close(); assert.equal(frame(), 0, 'nothing was missed');
  // The dialog's own button draws the page: that is the one time.
  open(); await reply(); frame(); await close(); h.test.render(); assert.equal(frame(), 1);
  open(); await reply(); frame(); h.test.render(); frame(); await close(); assert.equal(frame(), 0, 'the page behind it was drawn since');
  // Another dialog in its place.
  open(); await reply(); frame(); h.test.api.closeModal(); open(); await h.emitNode(dialog, 'close'); assert.equal(frame(), 0);
  await close(); assert.equal(frame(), 1);
  // In a field, and on from one field to the next.
  const name = field('currencyName'), other = field('other');
  await focus(name); await reply(); assert.equal(frame(), 0);
  await focus(other); assert.equal(frame(), 0, 'the next field has the focus');
  await focus(button); assert.equal(frame(), 1);
  await focus(name); await focus(button); assert.equal(frame(), 0);
  // A dialog that gives the focus back to the field it was opened from.
  await focus(name); open(); await reply(); frame(); await close(); document.activeElement = name; assert.equal(frame(), 0);
  await focus(page); assert.equal(frame(), 1);
  // A button pressed to leave the field stays there until it was clicked.
  await focus(name); await reply(); frame();
  await h.emit('pointerdown', button, { button: 0 }); await focus(button); assert.equal(frame(), 0, 'while it is pressed');
  await h.emit('pointerup', button, { button: 0 }); assert.equal(frame(), 1);
  await focus(name); await reply(); frame();
  await h.emit('pointerdown', button, { button: 0 }); await focus(button); await h.emit('pointerup', button, { button: 0 }); h.test.render(); assert.equal(frame(), 1, 'its click drew the page');
  // Dev mode looks again as well.
  let looked = 0; h.test.state.host.dev.load = async () => { looked++; return { activeId: '', versions: [] }; };
  h.test.navigate('devmode'); await h.flushTimers(); frame(); looked = 0;
  open(); await reply(); frame(); assert.equal(looked, 0);
  await close(); frame(); assert.equal(looked, 1);
  document.activeElement = page;
});
