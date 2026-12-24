import { connectLab } from '/home/claude/radiance-within-lumiverse/lab/api.ts';
import { createClient } from '/home/claude/radiance-within-lumiverse/src/frontend/client.ts';
import { normalizeState } from '/home/claude/radiance-within-lumiverse/upstream/ui/workspace-state.js';
const lab = await connectLab(); const ext = (await lab.request('GET', '/spindle')) as any; const list = Array.isArray(ext) ? ext : ext.data ?? ext.extensions; const id = list.find((e: any) => e.identifier === 'radiance_within').id;
const chat = await lab.newChat('Review big workspace'); const start = Date.now(), at = () => ((Date.now() - start) / 1000).toFixed(1) + ' s';
const session = [...crypto.getRandomValues(new Uint8Array(16))].map(b => b.toString(16).padStart(2, '0')).join('');
let ws: WebSocket, handlers: any[] = [], events = new Map<string, any[]>(), over = false, closes = 0;
function open() { ws = new WebSocket(`ws://127.0.0.1:7860/api/ws?frontend_session=${session}`, { headers: { cookie: lab.cookie, origin: 'http://127.0.0.1:7860' } } as never);
  ws.onmessage = e => { const m = JSON.parse(String(e.data)); if (m.event === 'SPINDLE_FRONTEND_MSG' && m.payload.identifier === 'radiance_within') { console.log(at(), 'from backend:', m.payload.data.type); for (const h of handlers) h(m.payload.data); } for (const h of events.get(m.event) ?? []) h(m.payload); };
  ws.onclose = e => { if (over) return; closes++; console.log(at(), 'SOCKET CLOSED', e.code, e.reason); setTimeout(open, 1000); }; }
open(); await new Promise(r => setTimeout(r, 1000));
const client = createClient({ sendToBackend(p: any) { const text = JSON.stringify({ type: 'SPINDLE_BACKEND_MSG', extensionId: id, payload: p }); console.log(at(), 'to backend:', p.type, (text.length / 1e6).toFixed(2), 'MB'); if (ws.readyState === 1) ws.send(text); }, getActiveChat: () => ({ chatId: chat }), onBackendMessage(h: any) { handlers.push(h); return () => {}; }, events: { on(n: string, h: any) { events.set(n, [...events.get(n) ?? [], h]); return () => {}; } } } as any);
await new Promise(r => setTimeout(r, 2500));
const core = client.core!, scope = core.workspaceScope()!, state = JSON.parse(core.storage.getItem(scope)!);
const SIZE = Number(process.argv[2]); const name = 'review.filler'; 
state.lastSaved = state.lastSaved ?? null; const room = SIZE - JSON.stringify(state).length; state.values['world.notes'] = 'x'.repeat(Math.max(0, room - Number(process.argv[3] ?? 0))) + '夜'.repeat(Number(process.argv[3] ?? 0)); const text = JSON.stringify(state);
console.log('workspace of', text.length, 'units; upstream allows 4000000');
core.storage.setItem(scope, text); await new Promise(r => setTimeout(r, 9000)); over = true;
console.log({ closes }); const seen = await new Promise<any>(r => setTimeout(r, 10)); client.dispose(); process.exit(0);
