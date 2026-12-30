// Lumiverse's own: stopping a reply at the wrong moment ends the whole server. Lumiverse d59e1369.
//   LAB_NAME=hunt-c LAB_PORT=7892 LAB_FAKE_PORT=7893 scripts/bun.sh tasks/hunt/repro/C-L1.ts [tries] [with]
// Switches the extension off first (unless "with"), as it has no part in it. Exit 1 when the server is gone. Needs `lab.ts up` afterwards.
import '../../../lab/hunt/c/guard.ts';
import { connectLab } from '../../../lab/api.ts';
import { URL_BASE } from '../../../lab/config.ts';
const tries = Number(process.argv[2] ?? 400), lab = await connectLab(), { extensions } = await lab.request<any>('GET', '/spindle'), ours = extensions[0], preset = (await lab.request('GET', '/settings/activeLoomPresetId')).value;
if (ours && process.argv[3] !== 'with' && ours.status === 'running') await lab.request('POST', `/spindle/${ours.id}/disable`);
const chatId = await lab.newChat('Stop'); let n = 0, gone = '';
const alive = () => fetch(URL_BASE, { signal: AbortSignal.timeout(3000) }).then(() => true, () => false);
// Stop is aimed at the few milliseconds after the prompt is finished and before the model has been asked: how long after the
// request that is, is measured first, and then tried around.
const spans: number[] = [];
const ask = async () => { await lab.script([{ text: 'She walks on. '.repeat(4), delayMs: 5 }]); const from = lab.events.length, began = performance.now(); const { generationId } = await lab.request('POST', '/generate', { chat_id: chatId, connection_id: lab.seed.connectionId, preset_id: preset, generation_type: 'normal' }); return { generationId, from, began }; };
try {
  for (let i = 0; i < 12; i++) { const { generationId, from, began } = await ask(); await lab.waitForEvent('GENERATION_IN_PROGRESS', from, p => p.generationId === generationId); spans.push(performance.now() - began); await lab.waitForEvent('GENERATION_ENDED', from); }
  const usual = spans.sort((x, y) => x - y)[6]!;
  for (; n < tries; n++) {
    const { generationId, began } = await ask();
    while (performance.now() - began < usual - 4 + Math.random() * 8) await new Promise(resolve => setImmediate(resolve));
    await lab.stop(generationId, chatId);
  }
} catch (error) { gone = String((error as Error).message).slice(0, 80); }
await Bun.sleep(300);
if (await alive()) { if (ours && process.argv[3] !== 'with') await lab.request('POST', `/spindle/${ours.id}/enable`); console.log(`Lumiverse still runs after ${n} stopped replies${gone ? ` (${gone})` : ''}.`); process.exit(0); }
console.log(`Lumiverse is gone after ${n} stopped replies, with the extension ${process.argv[3] === 'with' ? 'on' : 'off'}.`); process.exit(1);
