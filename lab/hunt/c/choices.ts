// What a chat runs with, changed right before a send or at the same time with it: preset, binding, names, lorebooks.
//   scripts/bun.sh lab/hunt/c/choices.ts [tries]
import { start, world, told, expected, firstDifference, until } from '../c-kit.ts';
const tries = Number(process.argv[2] ?? 6), { lab, chatId, page, presetId } = await start('Choices');
const card = (await lab.request('POST', '/characters', { name: 'Choices', description: 'A clerk.', first_mes: 'Hello.' })).id;
const other = (await lab.request('POST', '/presets', { name: 'Something else', provider: 'loom', parameters: {}, prompt_order: [], prompts: {}, metadata: {} }).catch(error => (console.log(String(error.message)), null)))?.id;
await lab.script([`She nods.${world('Loc: The mill, Harrow\nClock: Day 1, 08:15\nMira.Mood: calm')}`]); await lab.send('I wave.', { chatId });
const status = 'Day: 4 | Arc: Arc 2: The Mansion\nThe road is long.';
const count: Record<string, string[]> = {};
/** together: the change and the send leave at the same moment, so that either order is right. */
async function round(name: string, act: () => Promise<unknown>, judge: (text: string, all: string) => string, together = false) {
  await lab.script([status]); const user = await lab.addUserMessage('I wait.', chatId);
  const from = lab.events.length, changing = act(); if (!together) await changing;
  const turn = await lab.generate({ chatId, wait: false }); await changing;
  await lab.waitForEvent('GENERATION_ENDED', from, p => p.generationId === turn.generationId);
  const request = await lab.lastRequest(); (count[name + (together ? ' (at once)' : '')] ??= []).push(judge(told(request), JSON.stringify(request.body.messages)));
}
const rename = async (name: string) => lab.request('PUT', `/presets/${presetId}`, { name, expected_cache_revision: (await lab.request('GET', `/presets/${presetId}`)).cache_revision });
const on = (text: string) => text ? 'on' : 'off';
for (let n = 0; n < tries; n++) {
  if (other) for (const together of [false, true]) {
    await round('bind the chat to another preset', () => lab.request('PUT', `/preset-profiles/chat/${chatId}`, { preset_id: other, block_states: {} }), on, together);
    await round('take the binding away', () => lab.request('DELETE', `/preset-profiles/chat/${chatId}`), on, together);
    await round('select another preset', () => lab.request('PUT', '/settings/activeLoomPresetId', { value: other }), on, together);
    await round('select ours again', () => lab.request('PUT', '/settings/activeLoomPresetId', { value: presetId }), on, together);
  }
  for (const together of [false, true]) {
    await round('rename our preset', () => rename('My own copy'), on, together);
    await round('name it back', () => rename('Radiance Within Holo Alpha 1'), on, together);
    await round('rename the persona', () => lab.request('PUT', `/personas/${lab.seed.personaId}`, { name: `Kai${n}` }), text => text.includes(`Kai${n}`) ? /Kai(?!\d)/.test(text) ? 'both names' : 'new' : 'old', together);
    await lab.request('PUT', `/personas/${lab.seed.personaId}`, { name: 'Kai' });
    await round('rename the card', () => lab.request('PUT', `/characters/${lab.seed.characterId}`, { name: `Mirabel${n}` }), (text, all) => `${text.includes(`Mirabel${n}`) ? 'new' : 'old'}/${all.includes(`Mirabel${n}`) ? 'new' : 'old'}`, together);
    await lab.request('PUT', `/characters/${lab.seed.characterId}`, { name: 'Mira' });
  }
}
// A timetable in the chat's lorebook, for Planted Seeds.
const table = (n: number) => [1, 2, 3].map(day => `${day}. **The Broken Wheel ${n} (Day ${3 + day}, 10:00):** Rem goes to the well.`).join('\n');
await lab.script([status]); await lab.send('I walk.', { chatId });
const entry = (await lab.request('POST', `/world-books/${lab.seed.worldBookId}/entries`, { comment: 'Arc 2: The Mansion', key: ['Arc 2'], content: table(0) })).id;
for (let n = 1; n <= tries; n++) for (const together of [false, true]) await round('change a timetable', () => lab.request('PUT', `/world-books/${lab.seed.worldBookId}/entries/${entry}`, { content: table(n * 10 + Number(together)) }), text => { const found = /Broken Wheel (\d+)/.exec(text)?.[1]; return found === undefined ? 'not told' : found === String(n * 10 + Number(together)) ? 'new' : 'old'; }, together);
await round('unhook the lorebook', () => lab.request('PUT', `/chats/${chatId}/world-books/${lab.seed.worldBookId}`, { attached: false }), text => /Broken Wheel/.test(text) ? 'still told' : 'gone');
await round('hook it on again', () => lab.request('PUT', `/chats/${chatId}/world-books/${lab.seed.worldBookId}`, { attached: true }), text => /Broken Wheel/.test(text) ? 'told' : 'not told');
await lab.request('DELETE', `/world-books/${lab.seed.worldBookId}/entries/${entry}`);
for (const [name, seen] of Object.entries(count)) console.log(`${name}: ${Object.entries(Object.groupBy(seen, item => item)).map(([key, all]) => `${key} ${all!.length}`).join(', ')}`);
page.close(); lab.close(); process.exit();
