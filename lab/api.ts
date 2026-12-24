// What an end-to-end test needs from the lab: Lumiverse's REST API and event socket, and the fake model.
//
//   const lab = await connectLab();
//   await lab.script(['Hello <!--\n<World_Update>\nMira.Mood: calm\n</World_Update>\n-->']);
//   const turn = await lab.send('I wait.');
//   turn.message.content, (await lab.lastRequest()).body.messages, turn.events
//   lab.close();
import { account, FAKE_URL, readJson, seed as readSeed, SESSION_FILE, URL_BASE, writeJson, type Seed } from './config';
import type { RecordedRequest, Reply } from './fake-model';

export type { RecordedRequest, Reply };

export interface Message {
  id: string; chat_id: string; index_in_chat: number; is_user: boolean; name: string; content: string;
  swipe_id: number; swipes: string[]; swipe_dates: number[]; send_date: number; created_at: number;
  extra: Record<string, unknown>; [key: string]: unknown;
}

export interface Event { event: string; payload: any; at: number }

export interface Turn {
  generationId: string;
  /** 'ended' also covers a failed generation: see `error`. */
  outcome: 'ended' | 'stopped';
  error?: string;
  messageId?: string;
  /** The stored reply after the generation, or null when none was kept. */
  message: Message | null;
  /** Socket events from the request on, without the token events. */
  events: Event[];
}

export interface GenerateOptions { chatId?: string; wait?: boolean; body?: Record<string, unknown> }

export class LumiverseError extends Error {
  constructor(readonly status: number, message: string) { super(message); }
}

export class Lab {
  cookie = '';
  userId = '';
  /** Every socket event since login. */
  readonly events: Event[] = [];
  private socket: WebSocket | null = null;
  private listeners = new Set<() => void>();
  private seeded: Seed | null = null;

  get seed(): Seed { return this.seeded ??= readSeed(); }

  /**
   * Reuses the last session while it is good: Lumiverse allows only about 8 sign-ins per 5 minutes per address
   * and answers 429 after that, which this waits out.
   */
  async login(): Promise<this> {
    const saved = readJson<{ cookie: string; userId: string }>(SESSION_FILE);
    if (saved) {
      const res = await fetch(`${URL_BASE}/api/v1/settings`, { headers: { cookie: saved.cookie, origin: URL_BASE } });
      await res.arrayBuffer();
      if (res.ok) { Object.assign(this, saved); return this; }
    }
    for (let attempt = 0; ; attempt++) {
      const res = await fetch(`${URL_BASE}/api/auth/sign-in/username`, {
        method: 'POST', headers: { 'content-type': 'application/json', origin: URL_BASE }, body: JSON.stringify(account()),
      });
      if (res.status === 429 && attempt < 10) {
        const { retryAfterSeconds = 30 } = await res.json() as { retryAfterSeconds?: number };
        console.log(`Sign-in limit reached, waiting ${retryAfterSeconds} s`);
        await Bun.sleep((retryAfterSeconds + 1) * 1000);
        continue;
      }
      if (!res.ok) throw new LumiverseError(res.status, `Login failed: ${await res.text()}`);
      this.cookie = res.headers.getSetCookie().map(c => c.split(';')[0]).join('; ');
      this.userId = (await res.json() as { user: { id: string } }).user.id;
      writeJson(SESSION_FILE, { cookie: this.cookie, userId: this.userId });
      return this;
    }
  }

  async request<T = any>(method: string, path: string, body?: unknown): Promise<T> {
    const res = await fetch(`${URL_BASE}/api/v1${path}`, {
      method,
      headers: { cookie: this.cookie, origin: URL_BASE, ...(body === undefined ? {} : { 'content-type': 'application/json' }) },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const text = await res.text();
    if (!res.ok) throw new LumiverseError(res.status, `${method} ${path}: ${res.status} ${text.slice(0, 300)}`);
    return (text ? JSON.parse(text) : null) as T;
  }

  /** Open the event socket. Needed for generations and waitForEvent. */
  async listen(): Promise<this> {
    const socket = new WebSocket(`${URL_BASE.replace('http', 'ws')}/api/ws`, { headers: { cookie: this.cookie, origin: URL_BASE } } as never);
    socket.onmessage = e => {
      const data = JSON.parse(String(e.data));
      if (!data.event) return;
      this.events.push({ event: data.event, payload: data.payload, at: Date.now() });
      for (const listener of [...this.listeners]) listener();
    };
    await new Promise<void>((done, fail) => { socket.onopen = () => done(); socket.onerror = () => fail(new Error('Event socket failed')); });
    this.socket = socket;
    await this.waitForEvent('CONNECTED', 0).catch(() => {});
    return this;
  }

  close(): void { this.socket?.close(); this.socket = null; }

  /** STREAM_TOKEN_RECEIVED only reaches a socket that says it is looking at the chat. */
  focus(chatId: string): void { this.socket?.send(JSON.stringify({ type: 'stream_focus', chatId })); }

  waitForEvent(name: string, from = this.events.length, match: (payload: any) => boolean = () => true, timeoutMs = 30_000): Promise<Event> {
    return new Promise((done, fail) => {
      let next = from;
      const check = () => {
        for (; next < this.events.length; next++) {
          const e = this.events[next];
          if (e.event === name && match(e.payload)) { clearTimeout(timer); this.listeners.delete(check); return done(e); }
        }
      };
      const timer = setTimeout(() => { this.listeners.delete(check); fail(new Error(`No ${name} event within ${timeoutMs} ms`)); }, timeoutMs);
      this.listeners.add(check);
      check();
    });
  }

  /** Wait until no socket event has arrived for `quietMs`: extensions rewrite messages after GENERATION_ENDED. */
  async settle(quietMs = 500, timeoutMs = 10_000): Promise<void> {
    const end = Date.now() + timeoutMs;
    let count = -1;
    while (count !== this.events.length && Date.now() < end) { count = this.events.length; await Bun.sleep(quietMs); }
  }

  // ── Chat ──

  async messages(chatId = this.seed.chatId): Promise<Message[]> {
    return (await this.request<{ data: Message[] }>('GET', `/chats/${chatId}/messages?full=true&limit=1000`)).data;
  }

  message(messageId: string, chatId = this.seed.chatId): Promise<Message> {
    return this.request('GET', `/chats/${chatId}/messages/${messageId}`);
  }

  async lastReply(chatId = this.seed.chatId): Promise<Message> {
    const found = (await this.messages(chatId)).findLast(m => !m.is_user);
    if (!found) throw new Error('No reply in this chat');
    return found;
  }

  /** A fresh chat of the seeded character, so that a test starts from the greeting alone. */
  async newChat(name = `Lab test ${Date.now()}`): Promise<string> {
    const chat = await this.request<{ id: string }>('POST', '/chats', { character_id: this.seed.characterId, name });
    await this.request('PUT', `/chats/${chat.id}/world-books/${this.seed.worldBookId}`, { attached: true });
    return chat.id;
  }

  addUserMessage(content: string, chatId = this.seed.chatId): Promise<Message> {
    return this.request('POST', `/chats/${chatId}/messages`, { is_user: true, name: 'Kai', content });
  }

  private async run(path: string, extra: Record<string, unknown>, { chatId = this.seed.chatId, wait = true, body }: GenerateOptions = {}): Promise<Turn> {
    if (!this.socket) await this.listen();
    this.focus(chatId);
    const from = this.events.length;
    const { generationId } = await this.request<{ generationId: string }>('POST', path, {
      chat_id: chatId, connection_id: this.seed.connectionId, persona_id: this.seed.personaId, ...extra, ...body,
    });
    const turn: Turn = { generationId, outcome: 'ended', message: null, events: [] };
    if (!wait) return turn;
    const done = await this.finish(turn, chatId);
    // Include what preceded GENERATION_STARTED (MESSAGE_SENT, the staged swipe).
    done.events = this.events.slice(from).filter(e => e.event !== 'STREAM_TOKEN_RECEIVED');
    return done;
  }

  /** Wait for a generation begun with `wait: false`. */
  async finish(turn: Turn, chatId = this.seed.chatId): Promise<Turn> {
    const mine = (p: any) => p.generationId === turn.generationId;
    const from = Math.max(0, this.events.findIndex(e => e.event === 'GENERATION_STARTED' && mine(e.payload)));
    const end = await Promise.race([
      this.waitForEvent('GENERATION_ENDED', from, mine, 60_000),
      this.waitForEvent('GENERATION_STOPPED', from, mine, 60_000),
    ]);
    turn.outcome = end.event === 'GENERATION_STOPPED' ? 'stopped' : 'ended';
    turn.error = end.payload.error;
    // GENERATION_STOPPED names no message; GENERATION_STARTED does (absent only for edge cases).
    const started = this.events.find(e => e.event === 'GENERATION_STARTED' && mine(e.payload));
    turn.messageId = end.payload.messageId ?? started?.payload.targetMessageId;
    await this.settle();
    turn.events = this.events.slice(from).filter(e => e.event !== 'STREAM_TOKEN_RECEIVED');
    turn.message = turn.messageId ? await this.message(turn.messageId, chatId).catch(() => null) : null;
    return turn;
  }

  /** Send a user message and generate the reply, as the input bar does. */
  async send(content: string, options: GenerateOptions = {}): Promise<Turn> {
    if (!this.socket) await this.listen();
    await this.addUserMessage(content, options.chatId);
    return this.run('/generate', { generation_type: 'normal' }, options);
  }

  generate(options?: GenerateOptions) { return this.run('/generate', { generation_type: 'normal' }, options); }
  /** Replace the last reply. Lumiverse keeps the old one as an earlier swipe. */
  regenerate(options?: GenerateOptions) { return this.run('/generate/regenerate', {}, options); }
  /** Swipe right past the last swipe: a new one is generated. */
  swipe(options?: GenerateOptions) { return this.run('/generate', { generation_type: 'swipe' }, options); }
  continue(options?: GenerateOptions) { return this.run('/generate/continue', {}, options); }

  stop(generationId?: string, chatId = this.seed.chatId) {
    return this.request('POST', '/generate/stop', { generation_id: generationId, chat_id: chatId });
  }

  /** Move to an existing swipe. */
  swipeTo(messageId: string, direction: 'left' | 'right', chatId = this.seed.chatId): Promise<Message> {
    return this.request('POST', `/chats/${chatId}/messages/${messageId}/swipe`, { direction });
  }

  edit(messageId: string, content: string, chatId = this.seed.chatId): Promise<Message> {
    return this.request('PUT', `/chats/${chatId}/messages/${messageId}`, { content });
  }

  deleteMessage(messageId: string, chatId = this.seed.chatId) {
    return this.request('DELETE', `/chats/${chatId}/messages/${messageId}`);
  }

  deleteSwipe(messageId: string, index: number, chatId = this.seed.chatId): Promise<Message> {
    return this.request('DELETE', `/chats/${chatId}/messages/${messageId}/swipe/${index}`);
  }

  branch(messageId: string, chatId = this.seed.chatId): Promise<{ id: string; metadata: Record<string, unknown> }> {
    return this.request('POST', `/chats/${chatId}/branch`, { message_id: messageId });
  }

  deleteChat(chatId: string) { return this.request('DELETE', `/chats/${chatId}`); }

  // ── Fake model ──

  private async fake<T>(path: string, init?: RequestInit): Promise<T> {
    return await (await fetch(FAKE_URL + path, init)).json() as T;
  }

  /** Queue replies, replacing what was queued. */
  script(replies: (string | Reply)[]) {
    return this.fake('/script', { method: 'POST', body: JSON.stringify({ replies, replace: true }) });
  }

  requests() { return this.fake<RecordedRequest[]>('/requests'); }
  clearRequests() { return this.fake('/requests', { method: 'DELETE' }); }

  async lastRequest(): Promise<RecordedRequest> {
    const last = (await this.requests()).at(-1);
    if (!last) throw new Error('The fake model has not been asked anything');
    return last;
  }
}

export async function connectLab(): Promise<Lab> {
  return (await (await new Lab().login()).listen());
}
