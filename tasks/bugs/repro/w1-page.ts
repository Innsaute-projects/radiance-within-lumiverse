// One page over the real client, which hears Lumiverse 1.3.0's events in the order its source sends them. Shared by the W1 repros.
import { createClient } from '../../../src/frontend/client';
import { chat, saved, story } from '../../../tests/inchat/story';
export const wait = (ms: number) => new Promise(done => setTimeout(done, ms));
export function open(first = 'chat-1') {
  let back: (message: any) => void = () => {}, active: any = { chatId: first, characterId: 'c', avatarImageId: null }, seq = 0;
  const events = new Map<string, (payload: any) => void>(), said: any[] = [], states = new Map<string, (value: any) => void>();
  const ctx: any = {
    host: { extensionInstallationId: 'ours' }, getActiveChat: () => active,
    sendToBackend: (message: any) => { said.push(message); }, onBackendMessage: (handler: any) => { back = handler; return () => {}; },
    events: { on: (name: string, handler: any) => { events.set(name, handler); return () => {}; } },
    state: { get: () => active, subscribe: (id: string, handler: any) => { states.set(id, handler); return () => {}; } },
  };
  const client = createClient(ctx);
  const hellos = () => said.filter(message => message.type === 'rw:hello');
  return {
    client, said, hellos,
    /** The backend answers the last question. */
    answer(settings = {}) { const { chatId, ask } = hellos().at(-1); back({ type: 'rw:snapshot', ask, snapshot: { protocol: 1, version: 't', seq: ++seq, context: { ...chat, chatId }, messages: story(), store: saved(), settings, generating: false } }); },
    tell: (event: string, payload: any) => events.get(event)?.(payload),
    /** state-selectors.ts: 'chat.active' is told again whenever one of its three fields changes. */
    active(chatId: string | null, characterId: string | null) { active = { chatId, characterId, avatarImageId: null }; states.get('chat.active')?.(active); },
  };
}
