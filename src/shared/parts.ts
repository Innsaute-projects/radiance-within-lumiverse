// Long messages cross between page and backend in parts.
//
// Lumiverse drops a message above 4 MiB and closes a connection with more than 8 MiB waiting on it
// (src/ws/transport.ts, src/ws/handler.ts). So a part stays far below both, and only a few are on the way at a
// time: the next one leaves when the other side says that an earlier one arrived. Everything keeps its order.
import type { PartAnswer, PartMessage } from './contract';

/** Characters in one part. As JSON inside JSON, and in the widest script, that is still well below 1 MiB. */
export const PART = 128 * 1024;
const AHEAD = 3;

function cut(text: string): string[] {
  const parts: string[] = [];
  for (let at = 0; at < text.length;) {
    let end = Math.min(text.length, at + PART);
    // Never between the two halves of one character.
    if (end < text.length && (text.charCodeAt(end - 1) & 0xfc00) === 0xd800) end--;
    parts.push(text.slice(at, end));
    at = end;
  }
  return parts;
}

export interface SendOptions<M> {
  /** Older messages that this one makes pointless. */
  replaces?(older: M): boolean;
  /** Also the one that is on its way already. */
  evenNow?: boolean;
}

export class PartSender<M extends object> {
  private queue: M[] = [];
  private current: { message: M; parts: string[]; id: string; sent: number; heard: number } | null = null;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private count = 0;

  /**
   * patience: begin again when nothing is heard for this long. Only for a sender that nobody asks again:
   * repeating by itself is what fills a slow connection.
   */
  constructor(private post: (message: M | PartMessage) => void, private name: string, private patience?: number) {}

  send(message: M, { replaces, evenNow = false }: SendOptions<M> = {}): void {
    if (replaces) {
      this.queue = this.queue.filter(older => !replaces(older));
      if (evenNow && this.current && replaces(this.current.message)) this.stop();
    }
    this.queue.push(message);
    this.next();
  }
  /** Whether such a message is still waiting or on its way. */
  holds(match: (message: M) => boolean): boolean { return !!this.current && match(this.current.message) || this.queue.some(match); }

  answer({ id, index }: PartAnswer): void {
    const { current } = this;
    if (!current || current.id !== id) return;
    if (index < 0) { this.restart(); return; }
    current.heard = Math.min(current.parts.length, Math.max(current.heard, index + 1));
    if (current.heard < current.parts.length) this.push(); else { this.stop(); this.next(); }
  }
  /** A new connection, or a receiver that forgot: what was on its way may be lost. */
  restart(): void { if (this.current) this.begin(this.current.message, this.current.parts); }
  clear(): void { this.queue = []; this.stop(); }

  private stop(): void { this.current = null; if (this.timer) clearTimeout(this.timer); this.timer = null; }
  private next(): void {
    while (!this.current && this.queue.length) {
      const message = this.queue.shift()!, text = JSON.stringify(message);
      if (text.length <= PART) this.post(message); else this.begin(message, cut(text));
    }
  }
  private begin(message: M, parts: string[]): void {
    this.current = { message, parts, id: `${this.name}:${++this.count}`, sent: 0, heard: 0 };
    this.push();
  }
  private push(): void {
    const current = this.current!;
    if (this.patience) {
      if (this.timer) clearTimeout(this.timer);
      this.timer = setTimeout(() => this.restart(), this.patience);
    }
    while (current === this.current && current.sent < current.parts.length && current.sent - current.heard < AHEAD) {
      const index = current.sent++;
      this.post({ type: 'rw:part', id: current.id, index, count: current.parts.length, text: current.parts[index]! });
    }
  }
}

export class PartReceiver<M> {
  private id: string | null = null;
  private parts: string[] = [];
  private length = 0;
  /** longest: characters in the longest message this side takes. */
  constructor(private answer: (message: PartAnswer) => void, private longest = Infinity) {}

  /** The whole message once its last part is here. */
  take({ id, index, count, text }: PartMessage): M | null {
    if (typeof id !== 'string' || typeof text !== 'string' || !Number.isSafeInteger(index) || !Number.isSafeInteger(count) || index < 0 || index >= count) return null;
    if (index === 0) { this.id = id; this.parts = []; this.length = 0; }
    if (id !== this.id || index !== this.parts.length) { this.answer({ type: 'rw:part-ok', id, index: -1 }); return null; }
    this.length += text.length;
    if (this.length > this.longest) { this.id = null; this.parts = []; return null; }
    this.parts.push(text);
    this.answer({ type: 'rw:part-ok', id, index });
    if (this.parts.length < count) return null;
    const whole = this.parts.join('');
    this.id = null; this.parts = [];
    try { return JSON.parse(whole) as M; } catch { return null; }
  }
}
