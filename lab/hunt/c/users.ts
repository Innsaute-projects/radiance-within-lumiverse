// Two people of one Lumiverse, replying and saving at the same moments. What is one's says ALDER or BIRCH.
//   scripts/bun.sh lab/hunt/c/users.ts [tries]
import { start, world, told, change, until, ready } from '../c-kit.ts';
import { openPage } from './page.ts';
import { Lab } from '../../api.ts';
import { FAKE_URL, URL_BASE } from '../../config.ts';
const tries = Number(process.argv[2] ?? 25), one = await start('ALDER chat'), owner = one.lab;
const username = `birch${Date.now().toString(36)}`, password = `lab-${crypto.randomUUID()}`;
await owner.request('POST', '/users', { username, password });
const res = await fetch(`${URL_BASE}/api/auth/sign-in/username`, { method: 'POST', headers: { 'content-type': 'application/json', origin: URL_BASE }, body: JSON.stringify({ username, password }) });
if (!res.ok) throw new Error(`sign-in ${res.status}`);
const guest = Object.assign(new Lab(), { cookie: res.headers.getSetCookie().map(part => part.split(';')[0]).join('; '), userId: (await res.json() as any).user.id }), make = async (path: string, body: object) => (await guest.request('POST', path, body)).id;
const seeded: any = { userId: guest.userId, connectionId: await make('/connections', { name: 'BIRCH model', provider: 'custom', api_url: `${FAKE_URL}/v1`, model: 'fake-story', is_default: true }), characterId: await make('/characters', { name: 'Mira', description: 'BIRCH', first_mes: 'Hello.' }), personaId: await make('/personas', { name: 'Juno', description: 'BIRCH', is_default: true }), worldBookId: await make('/world-books', { name: 'BIRCH lore' }) };
Object.assign(guest, { seeded }); await guest.request('PUT', '/settings/activeProfileId', { value: seeded.connectionId }); await guest.request('PUT', '/settings/activePersonaId', { value: seeded.personaId }); await guest.listen();
const chat = await guest.newChat('BIRCH chat'), page = await openPage(guest, chat); await ready(page, chat);
const { presetId } = await page.client.call('useRelease', {}); await guest.request('PUT', '/settings/activeLoomPresetId', { value: presetId }); await until('the preset is on', () => page.client.core?.snapshot.context.presetActive);
const people = [{ word: 'ALDER', not: 'BIRCH', lab: owner, chat: one.chatId, page: one.page, name: 'Kai', heard: [] as string[] }, { word: 'BIRCH', not: 'ALDER', lab: guest, chat, page, name: 'Juno', heard: [] as string[] }];
for (const who of people) who.page.client.onBackendMessage(message => { who.heard.push(JSON.stringify(message)); });
let missing = 0, crossed = 0, prompts = 0;
for (let n = 0; n < tries; n++) {
  await owner.script(Array.from({ length: 4 }, () => ({ text: `She nods.${world(`Clock: 08:${10 + n}`)}`, delayMs: 3, chunkSize: 16 })));
  await Promise.all(people.map(async who => {
    const mark = `${who.word} ${n}`; await who.lab.request('POST', `/chats/${who.chat}/messages`, { is_user: true, name: who.name, content: `${mark} speaks.` });
    change(who.page, values => { values['world.player'] = { ...values['world.player'], outfit: mark }; });
    if (n % 3 === 0) who.page.client.send({ type: 'rw:settings-patch', clientId: who.page.client.clientId, id: mark, patch: { dock: { note: mark } } } as any);
    const from = who.lab.events.length, turn = await who.lab.generate({ chatId: who.chat, wait: false }); await who.lab.waitForEvent('GENERATION_ENDED', from, p => p.generationId === turn.generationId);
    await until('saved', () => !who.page.client.waiting());
    const request = (await owner.requests()).findLast(item => JSON.stringify(item.body.messages).includes(`${mark} speaks.`))!, all = JSON.stringify(request.body.messages); prompts++;
    if (!told(request).includes(mark)) missing++; if (all.includes(who.not)) crossed++;
  }));
}
console.log(`two users at the same moments: ${prompts} prompts, ${crossed} with something of the other's, ${missing} without the own newest save; page messages with something of the other's: ${people.map(who => who.heard.filter(text => text.includes(who.not)).length).join(' and ')} of ${people.map(who => who.heard.length).join(' and ')}`);
for (const who of people) { who.page.close(); who.lab.close(); } process.exit();
