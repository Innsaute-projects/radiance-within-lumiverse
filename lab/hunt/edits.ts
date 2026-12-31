// What a player can change on the workspace pages, made by the original's own page code, without its page: the same on both
// sides, over the bridge each side gives. The page's state is built as ui/main.js builds it (bindHost), and saved as it saves.
import { freshChatState, normalizeState } from '#up/ui/workspace-state.js';
import { handleWorldAction } from '#up/ui/world-panels.js';
import { handleBondsAction } from '#up/ui/bonds-panels.js';
import { handleAbilitiesAction, abilitiesView } from '#up/ui/abilities.js';
import { handleStoryAction } from '#up/ui/story-panels.js';
import { handleSeedsAction, seedsView } from '#up/ui/seeds.js';
import { handleBodyAction, switchBodyTracking } from '#up/ui/body-state.js';
import { handleReputationAction } from '#up/ui/reputation.js';
import { handleFamilyAction } from '#up/ui/family-tree.js';
import { handleNPCRelationshipAction } from '#up/ui/npc-relationships.js';
import { answerProposal, viewOf } from '#up/ui/rivals-own.js';
import { switchSystem } from '#up/ui/system-switch.js';
import { SYSTEMS } from '#up/ui/systems.js';
import { getQuests, setQuests } from '#up/ui/quest-model.js';
import { takeInQuests } from '#up/ui/quest-state.js';

const strict = { strict: true, nativeMode: true };
const PARTS: [reader: string, name: string][] = [['readWorldState', 'world'], ['readBonds', 'bonds'], ['readQuests', 'questState'], ['readBody', 'bodyState'], ['readAbilities', 'abilities'], ['readFamily', 'familyTree'], ['readRelations', 'npcRelations'], ['readReputation', 'reputation'], ['readRivals', 'rivalState'], ['readNotebook', 'notebook'], ['readSeeds', 'seeds']];
/** The page's state over a bridge, and its api for the panels. */
export function page(bridge: any, { fresh = false } = {}) {
  const restored = fresh ? null : bridge.load(), state: any = restored ? normalizeState(restored, strict) : normalizeState(bridge.fresh(), strict), said: string[] = [], once = new Map<string, any>();
  const read = (name: string) => { if (!once.has(name)) once.set(name, bridge[name]?.() ?? null); return once.get(name); };
  const host = (target: any) => Object.defineProperties(target, Object.fromEntries(Object.entries({ hasChat: () => bridge.hasChat !== false, sharing: () => bridge.sharing === true, storyUpdates: () => bridge.readStoryUpdates((state.values['storyReports.approvals'] ?? []).map((item: any) => item.sourceId)), releaseStatus: () => null,
    notebook: () => read('readNotebook'), worldState: () => read('readWorldState'), worldChanges: () => read('readWorldChanges'), bonds: () => read('readBonds'), abilities: () => read('readAbilities'), reputation: () => read('readReputation'), rivals: () => read('readRivals'), family: () => read('readFamily'),
    relations: () => read('readRelations'), blocks: () => read('readBlocks'), seeds: () => read('readSeeds'), body: () => read('readBody'), quests: () => read('readQuests'), colors: () => read('readColors') }).map(([name, get]) => [name, { get, enumerable: true, configurable: true }])));
  Object.assign(state, { nativeMode: true, host: host({}) });
  let asked = false, changed = false;
  const api: any = { state, changed() { changed = true; }, render() {}, closeModal() {}, navigate() {}, modal: ({ title }: any) => { said.push(`asks: ${title}`); }, toast: (text: string) => { said.push(text); }, guardDirty: () => false };
  const save = () => { const next = normalizeState(state, strict); next.lastSaved = new Date().toISOString(); bridge.save(next); once.clear(); };
  /** Reset: the replies already here count as read. */
  const behind = () => { for (const [reader, name] of PARTS) if (Array.isArray(state.values[`${name}.absorbed`])) state.values[`${name}.absorbed`] = [...new Set([...state.values[`${name}.absorbed`], ...(read(reader)?.replies ?? []).map((reply: any) => reply?.key).filter((key: any) => typeof key === 'string')])].slice(-20000); };
  return { state, get api() { asked = true; return api; }, /** Unless a button was pressed that did nothing. */ changed: () => changed || !asked, said, save, behind, fresh: () => bridge.fresh({ alone: true }) };
}
type Page = ReturnType<typeof page>;

/** A button with what the page wrote on it, in a dialog with these fields filled in. */
function button(dataset: Record<string, unknown>, fields: Record<string, string> = {}, extra: Record<string, any> = {}): any {
  const field = (name: string, value: string) => ({ name, value, dataset: {}, checked: true, validity: {} });
  const all = Object.entries(fields).map(([name, value]) => field(name, value));
  const dialog: any = { dataset: extra.form ?? {}, querySelector: (query: string) => { for (const [part, node] of Object.entries(extra.nodes ?? {})) if (query.includes(part)) return node; const name = /\[name="([^"]+)"\]/.exec(query)?.[1]; return name ? all.find(item => item.name === name) ?? null : /form/.test(query) ? dialog : null; },
    querySelectorAll: (query: string) => extra.lists?.[query] ?? [], closest: () => dialog };
  return { dataset: Object.fromEntries(Object.entries(dataset).map(([key, value]) => [key, String(value)])), closest: () => dialog, getAttribute: () => null };
}
const at = <T>(list: readonly T[] | undefined, n: number): T | undefined => list?.length ? list[n % list.length] : undefined;
const NAMES = ['Mira', 'Wren', 'Old Hale', 'Tomas'];
type Edit = (page: Page, n: number) => unknown;
const people = (page: Page) => (page.state.host.worldState?.replies ?? []).flatMap((reply: any) => reply.ops.flatMap((op: any) => op.who ?? [])).concat((page.state.values['world.cast'] ?? []).map((person: any) => person.name));
const items = (page: Page) => (page.state.host.worldState?.replies ?? []).flatMap((reply: any) => reply.part === 'inventory' ? reply.ops.flatMap((op: any) => op.name ?? op.item ?? []) : []).concat((page.state.values['inventory.items'] ?? []).map((item: any) => item.name));
const bonded = (page: Page) => (page.state.host.bonds?.replies ?? []).flatMap((reply: any) => reply.ops.flatMap((op: any) => op.who ?? op.name ?? [])).concat((page.state.values['bonds.people'] ?? []).map((person: any) => person.name));
const world = (action: string, dataset: (page: Page, n: number) => any, fields?: (n: number) => any): Edit => (page, n) => handleWorldAction(`world:${action}`, button(dataset(page, n), fields?.(n)), page.api);
const bonds = (action: string, dataset: (page: Page, n: number) => any, fields?: (n: number) => any, extra?: any): Edit => (page, n) => handleBondsAction(`bonds:${action}`, button(dataset(page, n), fields?.(n), extra), page.api);
const named = (names: (page: Page) => string[]) => (page: Page, n: number) => ({ name: at(names(page), n) ?? 'Nobody' });
const none = () => ({});
const custom = (label: string, tag: string) => ({ 'block-name': label, 'block-tag': tag, 'block-kind': 'text', 'block-desc': 'Say the mood of {{char}} for {{user}}.', 'block-content': '', 'block-visibility': 'open' });
const truths = (page: Page) => { const own = page.state.values['demo.notebook'] ?? [], told = (page.state.host.notebook?.replies ?? []).flatMap((reply: any) => reply.ops.flatMap((op: any) => op.id ?? [])); return [...own.map((truth: any) => truth.id), ...told]; };

export const EDITS: Record<string, Edit> = {
  'world person removed': world('person-remove-confirm', named(people)), 'world person away': world('person-away', named(people)), 'world person back': world('person-back', named(people)),
  'world person added': world('person-save', none, n => ({ 'person-name': at(NAMES, n)!, 'person-where': 'here', 'person-mood': 'Calm', 'person-outfit': 'A grey coat' })),
  'world scene saved': world('scene-save', none, n => ({ 'scene-location': `Mill ${n % 9}`, 'scene-weather': 'Clear', 'scene-clock': '18:30', 'scene-date': '3 October, Year 1204', 'scene-threads': 'Find the ferryman' })),
  'world clock on': world('clock-add', (_, n) => ({ minutes: 15 * (1 + n % 9) })), 'world cleared': world('reset-confirm', none), 'world you': world('player-save', none, () => ({ 'player-outfit': 'A travel cloak', 'player-hands': 'A lantern', 'player-condition': 'Rested' })),
  'item added': world('item-save', none, n => ({ 'item-name': at(['rope', 'Healing Salve', 'brass key'], n)!, 'item-qty': '2', 'item-note': 'in the pack' })), 'item more': world('item-more', named(items)), 'item less': world('item-less', named(items)), 'item removed': world('item-remove-confirm', named(items)),
  'inventory over': world('inventory-reset-confirm', none), 'money set': (page, n) => { page.state.values['world.currencies'] = n % 2 ? ['silver', 'crowns'] : []; },
  'bonds person removed': bonds('person-remove-confirm', named(bonded)), 'bonds person added': bonds('person-save', none, n => ({ 'bond-name': at(NAMES, n)! })), 'bonds standing': bonds('standing', none),
  'bonds joined': bonds('join-save', (page, n) => ({ name: at(bonded(page), n) ?? 'A', other: at(bonded(page), n + 1) ?? 'B' })),
  'bonds number': (page, n) => { const name = at(bonded(page), n), row = { value: String(n % 90), dataset: { bondField: 'Trust' }, validity: {} }; if (name) handleBondsAction('bonds:person-save', button({}, { 'bond-name': name }, { nodes: { 'data-person': { dataset: { person: name } } }, lists: { '[data-bond-field]': [row] } }), page.api); },
  'ability added': (page, n) => handleAbilitiesAction('abilities:save', button({}, { 'ab-name': at(['Ember Ward', 'Night Eyes'], n)!, 'ab-type': 'Spell', 'ab-description': 'Warm air', 'ab-known': 'you', 'ab-lost': 'no' }), page.api),
  'ability removed': (page, n) => handleAbilitiesAction('abilities:remove-confirm', button({ id: at(abilitiesView(page.state).items as any[], n)?.id }), page.api),
  'abilities asked again': page => handleAbilitiesAction('abilities:refill', button({}), page.api), 'abilities paused': page => handleAbilitiesAction('abilities:tracking', button({}), page.api),
  'quest taken in': page => takeInQuests(page.state),
  'quest status': (page, n) => { const records: any[] = getQuests(page.state), quest = at(records, n); if (quest) setQuests(page.state, records.map(item => item === quest ? { ...item, status: at(['active', 'failed', 'offered', 'abandoned'], n)! } : item)); },
  'truth written': (page, n) => handleStoryAction('story:truth-save', button({}, { truth: `The miller lied ${n % 9}`, hiddenFrom: 'Mira', when: 'they talk' }, { nodes: { 'data-truth-id': { dataset: { truthId: '' } } } }), page.api),
  'truth filed': (page, n) => handleStoryAction('story:truth-reveal', button({ id: at(truths(page), n) }), page.api), 'truth deleted': (page, n) => handleStoryAction('story:truth-delete-confirm', button({ id: at(truths(page), n) }), page.api),
  'truths fewer': (page, n) => { page.state.values['notebook.maxTruths'] = 1 + n % 4; },
  'seed happened': (page, n) => handleSeedsAction('seeds:happened', button({ id: at(seedsView(page.state).items as any[], n)?.id }), page.api), 'seed removed': (page, n) => handleSeedsAction('seeds:remove', button({ id: at(seedsView(page.state).items as any[], n)?.id }), page.api),
  'seeds forgotten': page => handleSeedsAction('seeds:forget-confirm', button({}), page.api), 'planting paused': page => handleSeedsAction('seeds:planting', button({}), page.api),
  'body tracker added': (page, n) => handleBodyAction('body:tracker-add', button({ id: at(['blood', 'stamina', 'mana', 'hunger'], n) }), page.api), 'body tracker removed': (page, n) => handleBodyAction('body:tracker-remove', button({ id: at((page.state.values['bodyState.trackers'] ?? []) as any[], n)?.id }), page.api),
  'body part set': (page, n) => handleBodyAction('body:area-save', button({}, { severity: at(['light', 'lost', 'healthy', 'severe'], n)!, note: 'by hand', treatment: '', treatmentNotes: '' }, { form: { kind: 'regions', id: at(['left_arm', 'right_leg', 'head'], n) } }), page.api),
  'body paused': page => switchBodyTracking(page.state, page.state.values['bodyState.tracking'] === false),
  'fame paused': page => handleReputationAction('reputation:tracking', button({}), page.api), 'fame asked again': page => handleReputationAction('reputation:refill', button({}), page.api), 'fame notices': (page, n) => handleReputationAction('reputation:notices', button({ side: n % 2 ? 'fame' : 'infamy' }), page.api), 'known as': (page, n) => { page.state.values['reputation.subjectName'] = at(['The Courier', '{user}'], n)!; },
  'rival accepted': (page, n) => { const rival = at(viewOf(page.state).proposals as any[], n); if (rival) answerProposal(page.state, rival.id, true); }, 'rival refused': (page, n) => { const rival = at(viewOf(page.state).proposals as any[], n); if (rival) answerProposal(page.state, rival.id, false); },
  'family paused': page => handleFamilyAction('family:tracking', button({}), page.api), 'relations paused': page => handleNPCRelationshipAction('relationship:tracking', button({}), page.api),
  'custom block added': (page, n) => handleStoryAction('story:block-save', button({}, custom(at(['Mood', 'Omens'], n)!, at(['MoodRing', 'Omens'], n)!)), page.api),
  'custom block retagged': (page, n) => { const block: any = at(page.state.values['blockStack.custom'] as any[], n); if (block) handleStoryAction('story:block-save', button({}, custom(`${block.label}s`, `${block.tag}${n % 7}`), { nodes: { 'data-block-id': { dataset: { blockId: block.id } } } }), page.api); },
  'custom block deleted': (page, n) => { const block: any = at(page.state.values['blockStack.custom'] as any[], n); if (block) handleStoryAction('story:block-delete-confirm', button({ id: block.id }), page.api); },
  'block up': (page, n) => handleStoryAction('story:block-up', button({ id: at(page.state.values['blockStack.order'] as string[], n) }), page.api), 'block hidden': (page, n) => { page.state.values[`blockStack.overrides.${at(page.state.values['blockStack.order'] as string[], n)}.visibility`] = at(['hidden', 'open'], n)!; },
  'block removed': (page, n) => handleStoryAction('story:block-remove', button({ id: at(page.state.values['blockStack.order'] as string[], n) }), page.api), 'block added': (page, n) => handleStoryAction('story:block-add', button({ id: at(['chatter', 'world', 'inventory', 'bonds', 'quests', 'body'], n) }), page.api),
  'status block read': (page, n) => { page.state.values['world.card'] = n % 3 ? [{ label: 'Time', feeds: 'time', show: true }, { label: 'Place', feeds: 'location', show: true }, { label: 'Present', feeds: 'present', show: true }] : []; },
  'pronouns': (page, n) => { page.state.values['story.pronouns'] = at(['she/her', 'he/him', 'they/them', ''], n)!; }, 'language': (page, n) => { page.state.values['story.language'] = at(['German', 'English', 'Japanese'], n)!; },
  'writing window': (page, n) => { page.state.values['writing.window'] = at(['6', '10', '20'], n)!; page.state.values['writing.ignore'] = n % 2 ? ['nods'] : []; }, 'color chosen': (page, n) => { page.state.values['dialogueColors.assignments'] = [{ id: 'c1', sourceAvatar: '', name: at(NAMES, n)!, traits: '', color: '#AA33CC', avoid: '' }]; },
  'reset': page => { const next: any = normalizeState(page.fresh(), strict); page.state.values = next.values; page.behind(); }, 'defaults': page => { page.state.values = (freshChatState() as any).values; page.behind(); },
  ...Object.fromEntries((SYSTEMS as readonly any[]).map(({ id, key }) => [`system ${id}`, (page: Page) => switchSystem(page.state, id, !(page.state.values[key] === true || (page.state.values[key] !== false && id !== 'colors' && id !== 'sounds')))])),
};
