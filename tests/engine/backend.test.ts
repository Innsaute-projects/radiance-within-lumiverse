// The whole way: a reply with hidden blocks, the stored message, the next prompt, and what a page shows.
import { describe, expect, test } from 'bun:test';
import { IDENTIFIER } from '../../src/shared/contract';
import { FakeLumiverse } from './fake-spindle';
import { Table, change, hidden, world } from './harness';

const scene = (place: string, clock = '18:00') => world(`Loc: ${place}\nClock: ${clock}`);
const place = (view: { core: any }) => view.core.services.worldState.view()?.view.scene.location;

describe('a story', () => {
  test('World State, Inventory and Bonds go from a reply into the vault and into the next prompt', async () => {
    const table = new Table(), { host } = table, chat = host.newChat(), view = await table.view(chat);
    const first = await table.play(chat, 'I follow Mira.', `Mira opens the archive.${hidden(['World_Update', 'Loc: The archive, Lantern Row\nClock: 17:49\nMira.Mood: relieved\nMira.Present: yes'],
      ['Inventory_Update', 'Gained: Brass key | Why: Mira gave it to you'], ['Bonds_Update', 'Mira.Affection: +2 (you came back)'])}`);
    expect(first.told).toContain('<World_State>');
    expect(first.told).toContain('<Bonds_Update>');
    // Stored without the blocks, which are kept beside it.
    const row = host.last(chat);
    expect(row.content).toBe('Mira opens the archive.');
    expect(row.swipes).toEqual(['Mira opens the archive.']);
    expect(JSON.stringify(row.extra.spindle_metadata[IDENTIFIER])).toContain('Brass key');
    // The page reads the reply as it was written.
    expect(view.core.snapshot.messages.at(-1)!.mes).toContain('Gained: Brass key');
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
    expect(row.swipes).toEqual(['The harbor.', 'The mill (swipe).', 'The mill (regenerate).']);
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

  test('a swipe written in the background is split once it is chosen', async () => {
    const table = new Table(), { host } = table, chat = host.newChat(), view = await table.view(chat);
    await table.play(chat, 'Go on.', `The gate.${scene('North Gate')}`);
    const redone = await table.redo(chat, 'swipe', `The mill.${scene('Old Mill')}`, { background: true });
    expect(redone.told).not.toContain('North Gate');
    expect(place(view)).toBe('North Gate');
    const row = host.last(chat);
    expect(row.swipe_id).toBe(0);
    expect(row.swipes[1]).toContain('<World_Update>');
    host.swipeTo(row.id, 1); await host.settle();
    expect(place(view)).toBe('Old Mill');
    expect(row.swipes).toEqual(['The gate.', 'The mill.']);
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
    expect(host.row(middle).swipes).toEqual(['B.', 'B2.']);
  });

  test('a Continue sees the reply it goes on with and adds to what it said', async () => {
    const table = new Table(), { host } = table, chat = host.newChat(), view = await table.view(chat);
    const { messageId } = await table.play(chat, 'Go on.', `She stops at the gate.${scene('North Gate')}`);
    const before = view.core.services.worldState.read().replies.map((reply: any) => reply.key);
    const more = await table.redo(chat, 'continue', ` Then she runs.${world('Loc: Salt Harbor')}`);
    expect(more.told).toContain('North Gate');
    // The instruction stands before the reply that is continued, which Lumiverse puts last.
    expect(more.prompt.findIndex((item: any) => item.content === 'She stops at the gate.')).toBeGreaterThan(more.prompt.findIndex((item: any) => item.content.includes('<World_Update>')));
    expect(host.row(messageId!).content).toBe('She stops at the gate. Then she runs.');
    expect(place(view)).toBe('Salt Harbor');
    const after = view.core.services.worldState.read().replies.map((reply: any) => reply.key);
    expect(after.slice(0, before.length)).toEqual(before);
    expect(after).toHaveLength(before.length + 1);
    // In the middle of a word, and with the very same update again.
    await table.redo(chat, 'continue', `ning on.${world('Loc: Salt Harbor')}`);
    expect(host.row(messageId!).content).toBe('She stops at the gate. Then she runs.ning on.');
    host.edit(messageId!, 'She stops at the gate. Then she runs.'); await host.settle();
    // And once more on top of both.
    await table.redo(chat, 'continue', ` She waits.${world('Weather: fog')}`);
    expect(host.row(messageId!).content).toBe('She stops at the gate. Then she runs. She waits.');
    const told = await table.peek(chat);
    expect(told).toContain('Salt Harbor'); expect(told).toContain('fog');
    expect(view.core.services.worldState.read().replies.map((reply: any) => reply.key).slice(0, 2)).toEqual(after);
  });

  test('a Continue that starts before the reply was split counts nothing twice', async () => {
    const table = new Table(), { host } = table, chat = host.newChat(), view = await table.view(chat);
    host.say(chat, 'Go on.');
    const { messageId } = await host.generate(chat, 'normal', { text: `The gate.${hidden(['Inventory_Update', 'Gained: Copper coin x3 | Why: found'])}` });
    // No pause: the whole text is what is continued.
    await host.generate(chat, 'continue', { text: ' A bell rings.' });
    await host.settle();
    expect(view.core.services.worldState.read().replies).toHaveLength(1);
    expect(host.row(messageId!).content).not.toContain('Inventory_Update');
    expect(host.row(messageId!).content).toContain('A bell rings.');
  });

  test('editing and deleting', async () => {
    const table = new Table(), { host } = table, chat = host.newChat(), view = await table.view(chat);
    await table.play(chat, 'One.', `The gate stands open.${scene('North Gate')}`);
    const { messageId } = await table.play(chat, 'Two.', `The harbor lies still.${scene('Salt Harbor')}`);
    // The person edits what they see; the update that belongs to it stays.
    host.edit(messageId!, 'The harbor lies still, for once.'); await host.settle();
    expect(place(view)).toBe('Salt Harbor');
    expect(await table.peek(chat)).toContain('Salt Harbor');
    expect(host.row(messageId!).content).toBe('The harbor lies still, for once.');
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

  test('a group: the one who replies, and the settings of the group', async () => {
    const table = new Table(), { host } = table, chat = host.newChat('u1', { metadata: { group: true, character_ids: ['mira', 'tomas'] } }), view = await table.view(chat);
    expect(view.core.currentScope()).toContain('"group"');
    await table.play(chat, 'Hello, both.', `Mira bows.${scene('North Gate')}`);
    const { prompt } = await host.generate(chat, 'normal', { text: `Tomas grunts.${scene('Salt Harbor')}`, speaker: 'tomas' }); await host.settle();
    expect(Table.told(prompt)).toContain('North Gate');
    expect(host.last(chat).content).toBe('Tomas grunts.');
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
    host.set('u1', 'activeLoomPresetId', 'p-other'); await host.settle(60);
    expect(view.core.snapshot.context).toMatchObject({ presetName: 'Something else', presetActive: false });
    const text = `B.${scene('Salt Harbor')}`, other = await table.play(chat, 'Two.', text);
    expect(other.told).toBe(''); expect(other.breakdown).toEqual([]);
    expect(host.last(chat).content).toBe(text);
    // Back again: what was written meanwhile counts, and its blocks stay out of the history.
    host.set('u1', 'activeLoomPresetId', 'p-ours'); await host.settle(60);
    const back = await table.play(chat, 'Three.', 'C.');
    expect(back.told).toContain('Salt Harbor');
    const history = back.prompt.filter((item: any) => item.__isChatHistory);
    expect(history.map((item: any) => item.content)).toEqual(['*Mira waves.* "Hello."', 'One.', 'A.', 'Two.', 'B.', 'Three.']);
    expect(history[4]).toMatchObject({ role: 'assistant', sourceMessageId: host.messages(chat)[4]!.id, sourceIndexInChat: 4 });
  });

  test('a preset that was only bound to this generation counts for it', async () => {
    const table = new Table(), { host } = table, chat = host.newChat();
    host.set('u1', 'activeLoomPresetId', 'p-other');
    host.say(chat, 'One.');
    const { prompt } = await host.generate(chat, 'normal', { presetId: 'p-ours', text: `A.${scene('North Gate')}` }); await host.settle();
    expect(Table.told(prompt)).toContain('<World_State>');
    expect(host.last(chat).content).toBe('A.');
  });

  test('impersonation and quiet generations get nothing, and take nothing away', async () => {
    const table = new Table(), { host } = table, chat = host.newChat();
    await table.play(chat, 'One.', `A.${scene('North Gate')}`);
    for (const type of ['impersonate', 'quiet']) { const { prompt } = await host.generate(chat, type); await host.settle(); expect(prompt).toHaveLength(5); }
    expect(await table.peek(chat)).toContain('North Gate');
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
    // And when nothing works at all, the prompt goes out as it came.
    session.core.compat.emit = async () => { throw new Error('all is lost'); };
    host.say(chat, 'Three.');
    const { prompt, breakdown } = await host.generate(chat, 'normal'); await host.settle();
    expect(prompt).toHaveLength(8); expect(breakdown).toEqual([]);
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
      expect(host.last(chat).content, permission).toBe('B.');
      expect(place(view), permission).toBe('Salt Harbor');
      view.dispose();
    }
  }, 30000);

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
    expect(host.last(chat).content).toBe('B begins.');
    expect(view.core.snapshot.generating).toBe(false);
    expect((await table.play(chat, 'Three.', 'C.')).told).toContain('Salt Harbor');
    expect(table.errors()).toEqual([]);
  });
});

describe('the vault and its host', () => {
  test('switched off, replies stay as written and the history is still clean', async () => {
    const table = new Table(), { host } = table, chat = host.newChat(), view = await table.view(chat);
    view.client.send({ type: 'rw:settings-patch', clientId: view.client.clientId, patch: { vault: false } }); await host.settle();
    const text = `A.${scene('North Gate')}`;
    await table.play(chat, 'One.', text);
    expect(host.last(chat).content).toBe(text); expect(host.updates).toBe(0);
    const { prompt, told } = await table.play(chat, 'Two.', 'B.');
    expect(told).toContain('North Gate');
    expect(prompt.find((item: any) => item.sourceIndexInChat === 2).content).toBe('A.');
  });

  test('a host that cannot keep the blocks is never given them', async () => {
    const table = new Table(), { host } = table; table.backend.dispose();
    delete host.capabilities['chat-lean-messages-v1'];
    table.backend = (await import('../../src/backend/backend')).startBackend(host.spindle);
    const chat = host.newChat(), text = `A.${scene('North Gate')}`;
    await table.play(chat, 'One.', text);
    expect(host.last(chat).content).toBe(text); expect(host.updates).toBe(0);
  });

  test('blocks that were not kept go back into the reply', async () => {
    const table = new Table(), { host } = table, chat = host.newChat(), text = `A.${scene('North Gate')}`;
    host.forgetful = true;
    await table.play(chat, 'One.', text);
    expect(host.last(chat).content).toBe(text);
    await table.play(chat, 'Two.', `B.${scene('Salt Harbor')}`);
    expect(host.last(chat).content).toContain('<World_Update>');
    expect(await table.peek(chat)).toContain('Salt Harbor');
  });

  test('two versions of one second are left alone', async () => {
    const table = new Table(), { host } = table, chat = host.newChat();
    await table.play(chat, 'One.', 'A.');
    const row = host.last(chat);
    host.later = () => host.clock; // time stands still
    host.clock = row.swipe_dates[0]!;
    await table.redo(chat, 'swipe', `B.${scene('Old Mill')}`);
    expect(host.last(chat).content).toContain('<World_Update>');
    expect(await table.peek(chat)).toContain('Old Mill');
  });

  test('a multipart message in the history loses its blocks and keeps its picture', async () => {
    const { stripHistory } = await import('../../src/backend/prompt');
    const picture = { type: 'image' as const, data: 'x', mime_type: 'image/png' };
    const messages: any[] = [{ role: 'assistant', content: [{ type: 'text', text: `A.${scene('North Gate')}` }, picture], __isChatHistory: true, sourceMessageId: 'm1' },
      { role: 'assistant', content: scene('North Gate').trim(), __isChatHistory: true, sourceMessageId: 'm2' }, { role: 'system', content: `Not history.${scene('X')}` }];
    expect(stripHistory(messages, [])).toEqual([{ role: 'assistant', content: [{ type: 'text', text: 'A.' }, picture], __isChatHistory: true, sourceMessageId: 'm1' }, messages[2]] as any);
  });
});
