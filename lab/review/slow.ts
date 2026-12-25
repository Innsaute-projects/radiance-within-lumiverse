// A long chat opened over a slow line, with the extension's real client code.
import net from 'node:net';
import { connectLab } from '/home/claude/radiance-within-lumiverse/lab/api.ts';
import { createClient } from '/home/claude/radiance-within-lumiverse/src/frontend/client.ts';
const RATE = Number(process.argv[2]), COUNT = Number(process.argv[3]), SECONDS = Number(process.argv[4] ?? 45), reuse = process.argv[5];
const lab = await connectLab();
const ext = (await lab.request('GET', '/spindle')) as any; const list = Array.isArray(ext) ? ext : ext.data ?? ext.extensions; const id = list.find((e: any) => e.identifier === 'radiance_within').id;
let chat = reuse;
if (!chat) { chat = await lab.newChat('Review long chat');
  const prose = 'Mira looks at the rain and says nothing for a long while. "You came back," she tells you. '.repeat(28);
  for (let i = 0; i < COUNT; i++) await lab.request('POST', `/chats/${chat}/messages`, { is_user: i % 2 === 0, name: i % 2 ? 'Mira' : 'Kai', content: i % 2 ? prose + i : 'I nod and walk on. ' + i }); }
console.log('chat', chat);
const proxy = net.createServer(client => { const up = net.connect(7860, '127.0.0.1'); client.pipe(up); up.setTimeout(0);
  let last = Date.now(), credit = 0; up.on('data', d => { up.pause(); const wait = d.length / RATE * 1000; client.write(d); setTimeout(() => up.resume(), wait); });
  up.on('close', () => client.destroy()); client.on('close', () => up.destroy()); up.on('error', () => client.destroy()); client.on('error', () => up.destroy()); }).listen(7990);
const start = Date.now(), at = () => ((Date.now() - start) / 1000).toFixed(1) + ' s';
const session = [...crypto.getRandomValues(new Uint8Array(16))].map(b => b.toString(16).padStart(2, '0')).join('');
let ws: WebSocket, handlers: ((p: any) => void)[] = [], events = new Map<string, ((p: any) => void)[]>(), parts = 0, bytes = 0, snapshots = 0, closes = 0, hellos = 0, over = false;
function open() { ws = new WebSocket(`ws://127.0.0.1:7990/api/ws?frontend_session=${session}`, { headers: { cookie: lab.cookie, origin: 'http://127.0.0.1:7860', host: '127.0.0.1:7860' } } as never);
  ws.onmessage = e => { const m = JSON.parse(String(e.data)); if (m.event === 'SPINDLE_FRONTEND_MSG' && m.payload.identifier === 'radiance_within') { if (m.payload.data.type === 'rw:part') { parts++; bytes += String(e.data).length; } if (m.payload.data.type === 'rw:snapshot') { snapshots++; console.log(at(), `snapshot, ${(String(e.data).length / 1e6).toFixed(2)} MB, chat ${m.payload.data.snapshot.context.chatId === chat}`); } for (const h of handlers) h(m.payload.data); } for (const h of events.get(m.event) ?? []) h(m.payload); };
  ws.onclose = e => { if (over) return; closes++; console.log(at(), 'LUMIVERSE SOCKET CLOSED', e.code, e.reason); setTimeout(open, 1000); }; }
open(); await new Promise(r => setTimeout(r, 1500));
const client = createClient({ sendToBackend(payload: any) { if (payload.type === 'rw:hello') { hellos++; console.log(at(), 'hello'); } if (ws.readyState === 1) ws.send(JSON.stringify({ type: 'SPINDLE_BACKEND_MSG', extensionId: id, payload })); }, getActiveChat: () => ({ chatId: chat }), onBackendMessage(h: any) { handlers.push(h); return () => {}; }, events: { on(n: string, h: any) { events.set(n, [...events.get(n) ?? [], h]); return () => {}; } } } as any);
let whole = 0, first = ''; client.onBackendMessage(m => { if (m.type === 'rw:snapshot') { whole++; first ||= at(); console.log(at(), 'whole snapshot for the frame,', m.snapshot.messages.length, 'messages'); } });
await new Promise(r => setTimeout(r, SECONDS * 1000)); over = true;
console.log({ hellos, parts, megabytes: bytes / 1e6, wholeSnapshots: whole + (client.core ? 0 : 0), closes, messages: client.core?.snapshot.messages.length }); client.dispose(); process.exit(0);
