// The whole way: a reply with hidden blocks, the stored message, the next prompt, and what a page shows.
import { describe, expect, test } from 'bun:test';
import { FakeLumiverse } from './fake-spindle';
import { Table, change, hidden, world } from './harness';
import { fameView, takenIn } from '#up/ui/reputation.js';

const scene = (place: string, clock = '18:00') => world(`Loc: ${place}\nClock: ${clock}`);
const place = (view: { core: any }) => view.core.services.worldState.view()?.view.scene.location;

describe('a story', () => {
  test('World State, Inventory and Bonds go from a reply into the next prompt, and the saved reply stays as it was written', async () => {
    const table = new Table(), { host } = table, chat = host.newChat(), view = await table.view(chat);
    const text = `Mira opens the archive.${hidden(['World_Update', 'Loc: The archive, Lantern Row\nClock: 17:49\nMira.Mood: relieved\nMira.Present: yes'],
      ['Inventory_Update', 'Gained: Brass key | Why: Mira gave it to you'], ['Bonds_Update', 'Mira.Affection: +2 (you came back)'])}`;
    const first = await table.play(chat, 'I follow Mira.', text);
    expect(first.told).toContain('<World_State>');
    expect(first.told).toContain('<Bonds_Update>');
    const row = host.last(chat);
    expect(row.content).toBe(text);
    expect(row.swipes).toEqual([text]);
    expect(row.extra.spindle_metadata).toBeUndefined();
    expect(host.updates).toBe(0);
    expect(view.core.snapshot.messages.at(-1)!.mes).toBe(text);
    expect(place(view)).toContain('The archive');
    expect(view.core.services.bonds.names()).toEqual(['Mira']);

    const second = await table.play(chat, 'I look around.', 'Dust.');
    expect(second.told).toContain('The archive');
    expect(second.told).toContain('Brass key');
    expect(second.told).toMatch(/Mira[^\n]*Affection/);
    expect(second.told).toContain('17:49');
    // One system message, after the history and before the preset's blocks that follow it.
    const roles = second.prompt.map((item: any) => item.__isChatHistory ? 'history' : item.content.startsWith('Core') ? 'core' : item.content.startsWith('Formatting') ? 'after' : 'ours');
    expect(roles).toEqual(['core', 'history', 'history', 'history', 'history', 'ours', 'after']);
    expect(second.breakdown).toEqual([{ messageIndex: 5, name: 'Radiance Within' }]);
    // {{user}} and {{char}} are filled in: nobody does it after an interceptor.
    expect(second.told).not.toMatch(/\{\{(?:user|char)\}\}/i);
    expect(JSON.stringify(second.prompt.filter((item: any) => item.__isChatHistory))).not.toContain('_Update>');
    expect(table.errors()).toEqual([]);
  });

  test('a reply being replaced does not count, and the new one does', async () => {
    const table = new Table(), { host } = table, chat = host.newChat(), view = await table.view(chat);
    await table.play(chat, 'Go on.', `The gate.${scene('North Gate')}`);
    await table.play(chat, 'And then?', `The harbor.${scene('Salt Harbor')}`);
    for (const type of ['swipe', 'regenerate'] as const) {
      const redone = await table.redo(chat, type, `The mill (${type}).${scene(`Old Mill ${type}`)}`);
      expect(redone.told).toContain('North Gate');
      expect(redone.told).not.toContain('Salt Harbor');
      expect(place(view)).toBe(`Old Mill ${type}`);
    }
    const row = host.last(chat);
    expect(row.swipes).toEqual([`The harbor.${scene('Salt Harbor')}`, ...['swipe', 'regenerate'].map(type => `The mill (${type}).${scene(`Old Mill ${type}`)}`)]);
    // Back to the first version: its own update counts again.
    host.swipeTo(row.id, 0); await host.settle();
    expect(place(view)).toBe('Salt Harbor');
    expect(await table.peek(chat)).toContain('Salt Harbor');
    // Deleting another version leaves each its own.
    host.deleteSwipe(row.id, 1); await host.settle();
    expect(place(view)).toBe('Salt Harbor');
    host.swipeTo(row.id, 1); await host.settle();
    expect(place(view)).toBe('Old Mill regenerate');
  });

  test('a swipe written in the background counts once it is chosen', async () => {
    const table = new Table(), { host } = table, chat = host.newChat(), view = await table.view(chat);
    await table.play(chat, 'Go on.', `The gate.${scene('North Gate')}`);
    const redone = await table.redo(chat, 'swipe', `The mill.${scene('Old Mill')}`, { background: true });
    expect(redone.told).not.toContain('North Gate');
    expect(place(view)).toBe('North Gate');
    const row = host.last(chat);
    expect(row.swipe_id).toBe(0);
    host.swipeTo(row.id, 1); await host.settle();
    expect(place(view)).toBe('Old Mill');
    expect(row.swipes).toEqual([`The gate.${scene('North Gate')}`, `The mill.${scene('Old Mill')}`]);
  });

  test('swiping an earlier reply tells the story up to it', async () => {
    const table = new Table(), { host } = table, chat = host.newChat();
    await table.play(chat, 'One.', `A.${scene('North Gate')}`);
    const middle = (await table.play(chat, 'Two.', `B.${scene('Salt Harbor')}`)).messageId!;
    await table.play(chat, 'Three.', `C.${scene('Old Mill')}`);
    const redone = await table.redo(chat, 'swipe', `B2.${scene('Lantern Row')}`, { messageId: middle });
    expect(redone.told).toContain('North Gate');
    expect(redone.told).not.toContain('Salt Harbor');
    expect(redone.told).not.toContain('Old Mill');
    expect(await table.peek(chat)).toContain('Old Mill');
    expect(host.row(middle).swipes).toEqual([`B.${scene('Salt Harbor')}`, `B2.${scene('Lantern Row')}`]);
  });

  test('a Continue sees the reply it goes on with, blocks and all, and adds to what it said', async () => {
    const table = new Table(), { host } = table, chat = host.newChat(), view = await table.view(chat);
    const text = `She stops at the gate.${scene('North Gate')}`, { messageId } = await table.play(chat, 'Go on.', text);
    const keys = () => view.core.services.worldState.read().replies.map((reply: any) => reply.key), before = keys();
    const then = ` Then she runs.${world('Loc: Salt Harbor')}`, more = await table.redo(chat, 'continue', then);
    expect(more.told).toContain('North Gate');
    // The instruction stands before the reply that is continued, which Lumiverse puts last. That one keeps its text.
    expect(more.prompt.findIndex((item: any) => item.content === text)).toBeGreaterThan(more.prompt.findIndex((item: any) => item.role === 'system' && item.content.includes('<World_Update>')));
    expect(host.row(messageId!).content).toBe(text + then);
    expect(place(view)).toBe('Salt Harbor');
    const after = keys();
    expect(after.slice(0, before.length)).toEqual(before);
    expect(after).toHaveLength(before.length + 1);
    const last = ` She waits.${world('Weather: fog')}`; await table.redo(chat, 'continue', last);
    expect(host.row(messageId!).content).toBe(text + then + last);
    const told = await table.peek(chat);
    expect(told).toContain('Salt Harbor'); expect(told).toContain('fog');
    expect(keys().slice(0, 2)).toEqual(after);
    expect(host.updates).toBe(0);
  });

  test('a Continue after two replies in a row keeps the text of the last one only', async () => {
    const table = new Table(), { host } = table, chat = host.newChat(); await table.view(chat);
    const first = `A.${hidden(['Notebook_Update', 'Truth+: T1 Tomas sold the route.'])}`, second = `B.${scene('North Gate')}`;
    await table.play(chat, 'Go on.', first); await host.generate(chat, 'normal', { text: second }); await host.settle();
    const { prompt } = await table.redo(chat, 'continue', ' And on.');
    expect(prompt.filter((item: any) => item.role === 'assistant').map((item: any) => item.content)).toEqual(['*Mira waves.* "Hello."', 'A.', second]);
  });

  test('editing and deleting', async () => {
    const table = new Table(), { host } = table, chat = host.newChat(), view = await table.view(chat);
    await table.play(chat, 'One.', `The gate stands open.${scene('North Gate')}`);
    const { messageId } = await table.play(chat, 'Two.', `The harbor lies still.${scene('Salt Harbor')}`);
    // The update belongs to the text: changed there it changes, taken out there it is gone.
    host.edit(messageId!, `The harbor lies still, for once.${scene('Quiet Harbor')}`); await host.settle();
    expect(place(view)).toBe('Quiet Harbor');
    host.edit(messageId!, 'The harbor lies still.'); await host.settle();
    expect(place(view)).toBe('North Gate');
    host.edit(messageId!, `The harbor lies still.${scene('Salt Harbor')}`); await host.settle();
    expect(await table.peek(chat)).toContain('Salt Harbor');
    // Hidden from the model, it is still part of the story.
    host.hide(messageId!, true); await host.settle();
    expect(view.core.snapshot.messages.at(-1)!.is_system).toBe(true);
    expect(await table.peek(chat)).toContain('Salt Harbor');
    host.remove(messageId!); await host.settle();
    expect(place(view)).toBe('North Gate');
    const told = await table.peek(chat);
    expect(told).toContain('North Gate'); expect(told).not.toContain('Salt Harbor');
  });

  test('a branch goes its own way from the chat it was made from', async () => {
    const table = new Table(), { host } = table, chat = host.newChat(), view = await table.view(chat);
    await change(view.client, host, values => { values['seeds.enabled'] = false; values['world.currencies'] = ['royal coin']; });
    await table.play(chat, 'One.', `A.${scene('North Gate')}`);
    const { messageId } = await table.play(chat, 'Two.', `B.${scene('Salt Harbor')}`);
    await table.play(chat, 'Three.', `C.${scene('Old Mill')}`);
    const branch = host.branch(chat, messageId!); await host.settle(20);
    // The other chat changes afterwards.
    await change(view.client, host, values => { values['world.currencies'] = ['credit']; });
    const other = await table.view(branch);
    expect(place(other)).toBe('Salt Harbor');
    expect(other.core.values()!['world.currencies']).toEqual(['royal coin']);
    expect(other.core.values()!['seeds.enabled']).toBe(false);
    const next = await table.play(branch, 'I turn back.', `D.${scene('Lantern Row')}`);
    expect(next.told).toContain('Salt Harbor');
    expect(place(other)).toBe('Lantern Row');
    expect(place(view)).toBe('Old Mill');
  });

  test('a branch knows which systems were off in the chat it comes from', async () => {
    const table = new Table(), { host } = table, chat = host.newChat(), view = await table.view(chat), rumor = (what: string) => hidden(['Fame_Update', `Rumor: ${what} | Among: Harrow townsfolk | Source: a drunk`]);
    await table.play(chat, 'One.', `A.${rumor('He sings well')}`);
    // As the page's switch leaves it (upstream's ui/system-switch.js).
    await change(view.client, host, values => { values['reputation.enabled'] = false; values['reputation.absorbed'] = view.core.services.fame.read().replies.map((reply: any) => reply.key); values['systems.left'] = ['reputation', 'world']; });
    const { messageId } = await table.play(chat, 'Two.', 'B.');
    const other = await table.view(host.branch(chat, messageId!));
    await host.settle(20);
    expect(other.core.values()!['reputation.enabled']).toBe(false);
    // The world's records are the branch's own to read, so only the other is carried.
    expect(other.core.values()!['systems.left']).toEqual(expect.arrayContaining(['reputation']));
  });

  test('who admires you is read from the persona, unless the Settings page says it', async () => {
    const table = new Table(), { host } = table, chat = host.newChat(), view = await table.view(chat), admirers = () => view.core.services.fame.read().admirers;
    expect(view.core.snapshot.context).not.toHaveProperty('personaText');
    expect(admirers()).toBe('');
    Object.assign(host.persona('u1'), { description: 'Name: Ari\nGender: Female\nAge: 24' });
    host.emit('PERSONA_CHANGED', { id: host.persona('u1').id }, 'u1'); await host.settle(400);
    expect(admirers()).toBe('men');
    await change(view.client, host, values => { values['story.pronouns'] = 'he'; });
    expect(admirers()).toBe('girls');
  });

  test('a wound has a notice, which follows swipes, branches and its switch, and is told once', async () => {
    const table = new Table(), { host } = table, chat = host.newChat(), view = await table.view(chat), wound = (line: string) => hidden(['Body_Update', line]);
    // By the number of the reply among the replies: how grave its notice is.
    const stages = ({ core }: { core: any }) => core.services.scene.bar().body ? [...core.services.body.turns()?.wounds ?? []].map(([at, alert]: any) => [core.snapshot.messages.slice(0, at).filter((message: any) => !message.is_user).length, alert.stage]) : null;
    const before = stages(view)!.length;
    expect(before).toBe(0);
    const first = await table.play(chat, 'One.', `A.${wound('Left arm: severe | poisoned | black around the cut')}`);
    // The new condition is read, and told to the model.
    expect(first.told).toContain('infection, poisoned, burn');
    const [[at]] = stages(view) as any;
    expect(stages(view)).toEqual([[at, 2]]);
    expect((await table.play(chat, 'Two.', 'B.')).told).toMatch(/Left arm[^\n]*[Pp]oisoned/);
    const { messageId } = await table.play(chat, 'Three.', `C.${wound('Thorax: critical | bleeding | run through')}`);
    expect(stages(view)).toEqual([[at, 2], [at + 2, 3]]);
    await table.redo(chat, 'swipe', 'C again.');
    expect(stages(view)).toEqual([[at, 2]]);
    const branch = await table.view(host.branch(chat, messageId!)); await host.settle(20);
    expect(stages(branch)).toEqual([[at, 2]]);
    await table.play(chat, 'Four.', 'D.'); await table.play(chat, 'Five.', 'E.'); await table.play(chat, 'Six.', 'F.');
    expect(stages(view)).toEqual([[at, 2]]);
    await change(view.client, host, values => { values['bodyState.notices'] = false; });
    expect(view.core.services.body.turns()).toBeNull();
    await change(view.client, host, values => { values['bodyState.notices'] = true; });
    expect(stages(view)).toEqual([[at, 2]]);
    // Looked after, it is no news either.
    await table.play(chat, 'Seven.', `G.${wound('Left arm: severe | bandaged, treated | drained and bound')}`);
    for (const says of ['Eight.', 'Nine.', 'Ten.', 'Eleven.', 'Twelve.', 'Thirteen.']) await table.play(chat, says, 'H.');
    expect(stages(view)).toEqual([[at, 2]]);
  });

  test('a wound that bleeds costs blood, also in a reply that says nothing of it', async () => {
    const table = new Table(), { host } = table, chat = host.newChat(), view = await table.view(chat);
    const shown = () => view.core.services.body.view()['bodyState.trackers'].find((item: any) => item.id === 'blood').value, left = async () => /Blood[^\n]*?([\d,.]+) ?\/ ?5000/.exec(await table.peek(chat))?.[1];
    await table.play(chat, 'One.', `A.${hidden(['World_Update', 'Clock: 10:00'], ['Body_Update', 'Thorax: severe | bleeding | a stab wound'])}`);
    expect(await left()).toBe('4600');
    const { messageId } = await table.play(chat, 'Two.', `B.${hidden(['World_Update', 'Clock: 10:05'])}`);
    expect(messageId).toBeTruthy(); expect(await left()).toBe('4400');
    // Another version of the reply counts by its own time, and the page shows what the model is told.
    await table.redo(chat, 'swipe', `B.${hidden(['World_Update', 'Clock: 10:02'])}`);
    expect(await left()).toBe('4520'); expect(shown()).toBe(4520);
  });

  test('one group under two names is one: on the page, in the prompt and the notices, after a swipe and in a branch', async () => {
    // No criminals: those have only a standing with the player, and no title that a notice could name.
    const RIVERS = 'Land of Rivers police', BROKERS = `${RIVERS} officers`, people = `the people of the ${RIVERS}`;
    const deed = (title: string, among: string, seen: string) => hidden(['Fame_Update', `Deed: ${title} | Among: ${among} | Seen as: ${seen} | Weight: major | Source: witnesses`]);
    const table = new Table(), { host } = table;
    // What the Fame & Infamy page works on.
    const stateOf = ({ core }: { core: any }) => ({ ...JSON.parse(core.storage.getItem(core.workspaceScope())), nativeMode: true, host: { reputation: core.services.fame.read() } });
    const groups = (of: { core: any }) => fameView(stateOf(of)).audiences.map((item: any) => item.name);
    const titles = (of: { core: any }, chatId: string) => (of.core.services.fame.turns().get(host.last(chatId).index_in_chat + 1)?.lines ?? []).filter((line: any) => line.kind === 'title').map((line: any) => [!!line.good, line.group]);
    // A group as the story makes it, for the workspace an older version left with two of them.
    const made = async (name: string) => { const chat = host.newChat(), view = await table.view(chat); await table.play(chat, 'One.', `A.${deed('Robbed the bank', name, 'condemned')}`); return fameView(stateOf(view)).audiences[0]; };
    const [one, two] = [await made(RIVERS), await made(BROKERS)];

    const chat = host.newChat(), view = await table.view(chat);
    await change(view.client, host, values => { Object.assign(values, { 'reputation.audiences': [one, two], 'reputation.activeAudienceId': two.id, 'reputation.filled': true }); });
    expect(groups(view)).toEqual([RIVERS]);
    const { messageId } = await table.play(chat, 'One.', `A.${deed('Burned the ledgers', BROKERS, 'condemned')}`);
    expect(titles(view, chat)).toEqual([[false, people]]);
    const second = await table.play(chat, 'Two.', `B.${deed('Shared the loot', RIVERS, 'divisive')}`);
    // The instruction once groups are known: no pinned prompt has it.
    expect(second.told).toContain('a new group name only for people none of them covers');
    expect(second.told).toContain(RIVERS);
    expect(second.told).not.toContain(BROKERS);
    expect(titles(view, chat)).toEqual([]);
    // An edit on the page stores the join and moves the group on view along; the reply can still be swiped away.
    await change(view.client, host, values => { Object.assign(values, takenIn(stateOf(view))); });
    expect(view.core.values()!['reputation.audiences']).toHaveLength(1);
    expect(view.core.values()!['reputation.activeAudienceId']).toBe(view.core.values()!['reputation.audiences'][0].id);
    await table.redo(chat, 'swipe', `C.${deed('Fed the orphans', BROKERS, 'admired')}`);
    const told = fameView(stateOf(view));
    expect(groups(view)).toEqual([RIVERS]);
    expect(told.records.map((item: any) => item.title).sort()).toEqual(['Burned the ledgers', 'Fed the orphans']);
    expect(titles(view, chat)).toEqual([[true, people]]);
    const branch = host.branch(chat, messageId!); await host.settle(20);
    expect(groups(await table.view(branch))).toEqual([RIVERS]);
    expect(table.errors()).toEqual([]);
  });

  test('a story in another language: the trackers stay in English, and whoever is in the scene is still found', async () => {
    const table = new Table(), { host } = table, chat = host.newChat(), view = await table.view(chat);
    const alone = 'Write every hidden update, reply panel and character thought in English only', rule = 'TRACKERS MUST BE IN ENGLISH ONLY';
    const here = () => view.core.services.worldState.view()!.view.cast.filter((person: any) => person.present).map((person: any) => person.name);
    const first = await table.play(chat, 'Hello.', `Медея открывает дверь и молча смотрит на гостя.${world('Loc: The archive\nClock: 18:00\nMedea.Mood: calm\nMedea.Present: yes')}`);
    expect(first.told).toContain(alone); expect(first.told).not.toContain(rule);
    await change(view.client, host, values => { values['story.language'] = 'Russian'; });
    // She speaks for some replies under the name the story spells, and her line says that it is she.
    let told = '';
    for (const clock of ['18:05', '18:10', '18:15', '18:20', '18:25', '18:30']) ({ told } = await table.play(chat, 'Дальше.', `Медея улыбается и ставит чай на стол.${world(`Clock: ${clock}\nMedea.Mood: amused`)}`));
    expect(told).toContain('ALL OUTPUT EXCEPT THINKING AND TRACKERS MUST BE IN RUSSIAN ONLY.');
    expect(told.split(rule)).toHaveLength(2); expect(told).not.toContain(alone);
    expect(here()).toEqual(['Medea']);
    // A name from before the trackers were in English is asked for once more.
    await table.play(chat, 'Дальше.', `Лиана входит в комнату.${world('Лиана.Present: yes\nЛиана.Mood: calm')}`);
    expect((await table.play(chat, 'Дальше.', 'Тишина.')).told).toContain('Listed in another alphabet: Лиана.');
    expect(table.errors()).toEqual([]);
  });

  test('a group: the one who replies, and the settings of the group', async () => {
    const table = new Table(), { host } = table, chat = host.newChat('u1', { metadata: { group: true, character_ids: ['mira', 'tomas'] } }), view = await table.view(chat);
    expect(view.core.currentScope()).toContain('"group"');
    await table.play(chat, 'Hello, both.', `Mira bows.${scene('North Gate')}`);
    const { prompt } = await host.generate(chat, 'normal', { text: `Tomas grunts.${scene('Salt Harbor')}`, speaker: 'tomas' }); await host.settle();
    expect(Table.told(prompt)).toContain('North Gate');
    expect(host.last(chat).content).toBe(`Tomas grunts.${scene('Salt Harbor')}`);
    expect(view.core.snapshot.context.characterId).toBe('tomas');
    expect(view.core.services.dialogue.currentSpeaker()).toEqual({ avatar: 'tomas', name: 'Tomas' });
    expect(view.core.snapshot.messages.at(-1)!.original_avatar).toBe('tomas');
    const branch = host.branch(chat, host.last(chat).id); await host.settle();
    expect(await table.peek(branch)).toContain('Salt Harbor');
  });
});

describe('what stops', () => {
  test('a paused tracker asks for nothing and sends nothing', async () => {
    const table = new Table(), { host } = table, chat = host.newChat(), view = await table.view(chat);
    await table.play(chat, 'One.', `A.${scene('North Gate')}${hidden(['Bonds_Update', 'Mira.Trust: +1 (kind)'])}`);
    await change(view.client, host, values => { values['world.tracking'] = false; values['inventory.tracking'] = false; });
    const { told } = await table.play(chat, 'Two.', 'B.');
    expect(told).not.toContain('North Gate'); expect(told).not.toContain('<World_Update>');
    expect(told).toContain('<Bonds_Update>');
  });

  test('with another preset the reply and its prompt are left alone, and the page hears of it', async () => {
    const table = new Table(), { host } = table, chat = host.newChat(), view = await table.view(chat);
    await table.play(chat, 'One.', `A.${scene('North Gate')}`);
    host.set('u1', 'activeLoomPresetId', 'p-other'); await host.settle(400);
    expect(view.core.snapshot.context).toMatchObject({ presetName: 'Something else', presetActive: false });
    const text = `B.${scene('Salt Harbor')}`, other = await table.play(chat, 'Two.', text);
    expect(other.told).toBe(''); expect(other.breakdown).toEqual([]);
    expect(host.last(chat).content).toBe(text);
    // Back again: what was written meanwhile counts, and its blocks stay out of the history.
    host.set('u1', 'activeLoomPresetId', 'p-ours'); await host.settle(400);
    const back = await table.play(chat, 'Three.', 'C.');
    expect(back.told).toContain('Salt Harbor');
    const history = back.prompt.filter((item: any) => item.__isChatHistory);
    expect(history.map((item: any) => item.content)).toEqual(['*Mira waves.* "Hello."', 'One.', 'A.', 'Two.', 'B.', 'Three.']); expect(host.messages(chat)[4]!.content).toBe(text);
    expect(history[4]).toMatchObject({ role: 'assistant', sourceMessageId: host.messages(chat)[4]!.id, sourceIndexInChat: 4 });
  });

  test('a preset that was only bound to this generation counts for it', async () => {
    const table = new Table(), { host } = table, chat = host.newChat();
    host.set('u1', 'activeLoomPresetId', 'p-other');
    host.say(chat, 'One.');
    const { prompt } = await host.generate(chat, 'normal', { presetId: 'p-ours', text: `A.${scene('North Gate')}` }); await host.settle();
    expect(Table.told(prompt)).toContain('<World_State>');
    expect(host.last(chat).content).toBe(`A.${scene('North Gate')}`);
  });

  test('Impersonate gets a clean history and no instruction, and takes nothing away', async () => {
    const table = new Table(), { host } = table, chat = host.newChat(), secret = hidden(['Notebook_Update', 'Truth+: T1 Tomas sold the route.']);
    const text = `A.${scene('North Gate')}${secret}`; await table.play(chat, 'One.', text);
    for (const type of ['impersonate', 'quiet']) {
      const { prompt } = await host.generate(chat, type); await host.settle();
      expect(prompt.map((item: any) => item.content)).toEqual(['Core engine.', '*Mira waves.* "Hello."', 'One.', 'A.', 'Formatting rules.']);
    }
    expect(host.last(chat).content).toBe(text);
    expect(await table.peek(chat)).toContain('North Gate');
  });

  test('secrets stay out of a request that does not explain them, whatever preset it uses', async () => {
    const table = new Table(), { host } = table, chat = host.newChat(), text = `A.${scene('North Gate')}${hidden(['Notebook_Update', 'Truth+: T1 Tomas sold the route.'])}`;
    await table.play(chat, 'One.', text);
    host.set('u1', 'activeLoomPresetId', 'p-other'); await host.settle(60);
    const { prompt } = await host.generate(chat, 'impersonate'); await host.settle();
    // As upstream: the secret goes, and the rest of that preset's history is left to it.
    expect(prompt[3].content).toContain('North Gate'); expect(prompt[3].content).not.toContain('Tomas sold');
    host.say(chat, 'Two.');
    const story = await host.generate(chat, 'normal'); await host.settle();
    expect(story.prompt[3].content).toBe(text);
  });

  test('a dry run shows the prompt and changes nothing', async () => {
    const table = new Table(), { host } = table, chat = host.newChat(), view = await table.view(chat);
    await table.play(chat, 'One.', `A.${scene('North Gate')}`);
    expect(await view.client.call('requestStoryUpdate', 'body')).toBe(false); // Body State tracks on its own already
    const files = JSON.stringify([...host.files]), rows = JSON.stringify(host.rows), updates = host.updates;
    for (const type of ['normal', 'swipe', 'regenerate', 'continue']) {
      const { prompt } = await host.generate(chat, type, { dry: true });
      expect(Table.told(prompt)).toContain(type === 'swipe' || type === 'regenerate' ? '<World_State>' : 'North Gate');
    }
    await host.settle();
    expect(JSON.stringify([...host.files])).toBe(files); expect(JSON.stringify(host.rows)).toBe(rows); expect(host.updates).toBe(updates);
    // A dry run of a chat nobody has played saves nothing either.
    const fresh = host.newChat(), before = host.files.size;
    expect(await table.peek(fresh)).toContain('<World_State>');
    expect(host.files.size).toBe(before);
  });

  test('a tracker that fails takes neither the prompt nor the others with it', async () => {
    const table = new Table(), { host } = table, chat = host.newChat();
    await table.play(chat, 'One.', `A.${scene('North Gate')}`);
    const session = table.backend.users.get('u1')!.loadedChat(chat)!;
    const { eventSource, eventTypes } = session.core.getContext();
    eventSource.makeFirst(eventTypes.GENERATION_STARTED, () => { throw new Error('broken tracker'); });
    expect((await table.play(chat, 'Two.', 'B.')).told).toContain('North Gate');
    // And when nothing works at all, the prompt goes out without them, and its history is clean all the same.
    session.core.compat.emit = async () => { throw new Error('all is lost'); };
    host.say(chat, 'Three.');
    const { prompt, breakdown } = await host.generate(chat, 'normal'); await host.settle();
    expect(prompt).toHaveLength(8); expect(breakdown).toEqual([]); expect(JSON.stringify(prompt)).not.toContain('North Gate');
    expect(host.logs.join('\n')).toContain('goes out without the trackers');
  });

  test('missing permissions break nothing', async () => {
    for (const permission of ['personas', 'characters', 'presets', 'chat_mutation', 'chats', 'generation', 'world_books']) {
      const host = new FakeLumiverse(); host.granted.delete(permission);
      const table = new Table(); // its own host, only to borrow the class
      table.backend.dispose(); table.host = host; table.backend = (await import('../../src/backend/backend')).startBackend(host.spindle);
      const chat = host.newChat(), view = await table.view(chat);
      host.say(chat, 'One.');
      const { prompt } = await host.generate(chat, 'normal', { text: `A.${scene('North Gate')}` }); await host.settle();
      expect(prompt.length, permission).toBeGreaterThanOrEqual(4);
      expect(await view.client.call('missingPermissions')).toEqual([permission]);
      expect(host.last(chat).content, permission).toStartWith('A.');
      // Granted now, it works from here on.
      host.permit(permission, true); await host.settle(350);
      const next = await table.play(chat, 'Two.', `B.${scene('Salt Harbor')}`);
      expect(next.told, permission).toContain('North Gate');
      expect(host.last(chat).content, permission).toBe(`B.${scene('Salt Harbor')}`);
      expect(place(view), permission).toBe('Salt Harbor');
      view.dispose();
    }
  }, 30000);

  test('the end of an old reply says nothing about a message sent after it', async () => {
    const table = new Table(), { host } = table, chat = host.newChat(), view = await table.view(chat);
    await table.play(chat, 'Hi', 'She nods.');
    const session = table.backend.users.get('u1')!.loadedChat(chat)!;
    let release!: () => void;
    const slow = session.run(() => new Promise<void>(resolve => { release = resolve; }));
    await host.settle();
    host.say(chat, 'One.');
    const old = host.generate(chat, 'normal', { stopAfter: 0 }); await new Promise(resolve => setTimeout(resolve, 20));
    const message = host.say(chat, 'Two.'); await new Promise(resolve => setTimeout(resolve, 20));
    expect(session.justSent).toBe(message.id);
    // Only now does the host say that the first one was stopped.
    release(); await slow; await old; await host.settle(20);
    expect(session.justSent).toBe(message.id);
    view.dispose();
  });

  test('a stopped generation', async () => {
    const table = new Table(), { host } = table, chat = host.newChat(), view = await table.view(chat);
    await table.play(chat, 'One.', `A.${scene('North Gate')}`);
    host.say(chat, 'Two.');
    // Before the prompt was ready.
    await host.generate(chat, 'normal', { stopAfter: 0, text: '' }); await host.settle();
    expect(host.last(chat).content).toBe('Two.');
    // In the middle: what was written stays as it is, also the half of a block.
    const text = `B begins.${scene('Salt Harbor')}`;
    await host.generate(chat, 'normal', { stopAfter: text.length - 30, text }); await host.settle();
    expect(host.last(chat).content).toBe(text.slice(0, -30));
    expect(place(view)).toBe('North Gate');
    // A failure that had saved a whole block still counts.
    await host.generate(chat, 'swipe', { fail: true, stopAfter: text.length, text }); await host.settle();
    expect(place(view)).toBe('Salt Harbor');
    expect(host.last(chat).content).toBe(text); expect(host.updates).toBe(0);
    expect(view.core.snapshot.generating).toBe(false);
    expect((await table.play(chat, 'Three.', 'C.')).told).toContain('Salt Harbor');
    expect(table.errors()).toEqual([]);
  });
});

describe('the history of a prompt', () => {
  test('a multipart message in the history loses its blocks and keeps its picture', async () => {
    const { stripHistory } = await import('../../src/backend/prompt');
    const picture = { type: 'image' as const, data: 'x', mime_type: 'image/png' };
    const messages: any[] = [{ role: 'assistant', content: [{ type: 'text', text: `A.${scene('North Gate')}` }, picture], __isChatHistory: true, sourceMessageId: 'm1' },
      { role: 'assistant', content: scene('North Gate').trim(), __isChatHistory: true, sourceMessageId: 'm2' }, { role: 'system', content: `Not history.${scene('X')}` }];
    expect(stripHistory(messages, [])).toEqual([{ role: 'assistant', content: [{ type: 'text', text: 'A.' }, picture], __isChatHistory: true, sourceMessageId: 'm1' }, messages[2]] as any);
  });
});
