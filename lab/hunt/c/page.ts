// lab/page.ts with three things more: another chat can be opened, the page knows the extension's id, so that it hears of a restart as a real one does, and
// it can lose its line (offline / online).
import './guard.ts';
import { createClient } from '../../../src/frontend/client';
import type { Lab } from '../../api';
import { PORT, HOST, URL_BASE } from '../../config';

export interface PageOptions { port?: number; heard?(type: string, bytes: number, data: any): void; said?(type: string, bytes: number, data: any): void; closed?(code: number, reason: string): void }

export async function openPage(lab: Lab, chatId: string | null, { port = PORT, heard, said, closed }: PageOptions = {}) {
  const { extensions } = await lab.request<{ extensions: { id: string; identifier: string }[] }>('GET', '/spindle'), extensionId = extensions.find(item => item.identifier === 'radiance_within')!.id;
  const session = [...crypto.getRandomValues(new Uint8Array(16))].map(byte => byte.toString(16).padStart(2, '0')).join('');
  const state = { chatId, over: false, off: false }, inbox: ((payload: any) => void)[] = [], watching: ((value: any) => void)[] = [], events = new Map<string, ((payload: any) => void)[]>();
  let socket: WebSocket, ready: () => void;
  const connected = new Promise<void>(resolve => { ready = resolve; });
  function connect() {
    socket = new WebSocket(`ws://${HOST}:${port}/api/ws?frontend_session=${session}`, { headers: { cookie: lab.cookie, origin: URL_BASE, host: `${HOST}:${PORT}` } } as never);
    socket.onmessage = event => {
      const message = JSON.parse(String(event.data));
      if (message.event === 'CONNECTED') ready();
      if (message.event === 'SPINDLE_FRONTEND_MSG' && message.payload.identifier === 'radiance_within') { heard?.(message.payload.data.type, String(event.data).length, message.payload.data); for (const listener of inbox) listener(message.payload.data); }
      for (const listener of events.get(message.event) ?? []) listener(message.payload);
    };
    socket.onclose = event => { if (state.over) return; closed?.(event.code, event.reason); if (!state.off) setTimeout(connect, 1000); };
  }
  connect(); await connected;
  const client = createClient({
    host: { extensionInstallationId: extensionId },
    sendToBackend(payload: any) { const text = JSON.stringify({ type: 'SPINDLE_BACKEND_MSG', extensionId, payload }); said?.(payload.type, text.length, payload); if (socket.readyState === 1) socket.send(text); },
    getActiveChat: () => ({ chatId: state.chatId }),
    state: { subscribe(_: string, listener: any) { watching.push(listener); return () => {}; } }, onBackendMessage(listener: any) { inbox.push(listener); return () => {}; },
    events: { on(name: string, listener: any) { events.set(name, [...events.get(name) ?? [], listener]); return () => {}; } },
  } as any);
  return { client, offline() { state.off = true; socket.close(); }, online() { state.off = false; connect(); }, open(next: string | null) { state.chatId = next; for (const listener of watching) listener({ chatId: next }); }, close() { state.over = true; client.dispose(); socket.close(); } };
}
