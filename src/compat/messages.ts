// Lumiverse messages in the shape the upstream trackers read, with the hidden blocks from the vault back in place.
import { IDENTIFIER, type StMessage } from '../shared/contract';
import { entryFor, joinReply, readVault, type VaultData } from '../core/vault';

/**
 * A message as an event carries it (extra.spindle_metadata) or as chat.getMessages gives it (metadata beside
 * extra). Both hold the same fields otherwise.
 */
export interface LumiMessage {
  id: string;
  index_in_chat: number;
  is_user: boolean;
  name: string;
  content: string;
  send_date: number;
  swipe_id: number;
  swipes: (string | null)[];
  swipe_dates: number[];
  extra?: Record<string, any>;
  metadata?: Record<string, any>;
  hidden?: boolean;
}

/** Lumiverse counts in seconds; an import could have left milliseconds. */
export function isoDate(value: unknown): string {
  if (typeof value !== 'number' || !Number.isFinite(value)) return '';
  const date = new Date(value > 1e11 ? value : value * 1000);
  return Number.isNaN(date.getTime()) ? '' : date.toISOString();
}

export const vaultOf = (message: LumiMessage): VaultData | null =>
  readVault((message.metadata ?? message.extra?.spindle_metadata)?.[IDENTIFIER]);

export const activeSwipe = (message: LumiMessage): number =>
  Number.isSafeInteger(message.swipe_id) && message.swipe_id >= 0 ? message.swipe_id : 0;

/** The date a swipe is known by. Only an old import has none of its own. */
const dateOf = (message: LumiMessage, swipe: number) => message.swipe_dates?.[swipe] ?? message.send_date;

function textOf(message: LumiMessage, swipe: number, text: string, vault: VaultData | null): string {
  if (message.is_user || !vault) return text;
  return joinReply(text, entryFor(vault, message.swipes ?? [], message.swipe_dates ?? [], swipe));
}

export interface ConvertOptions {
  /** Also the other swipes: only a branch asks for them (chat-branch.js). */
  swipes?: boolean;
}

export function toStMessage(message: LumiMessage, { swipes = false }: ConvertOptions = {}): StMessage {
  const swipe = activeSwipe(message), extra = message.extra ?? {}, vault = vaultOf(message);
  const note = !message.is_user && extra.spindle_role === 'system';
  const stamps = (index: number) => { const date = isoDate(dateOf(message, index)); return { send_date: date, gen_started: date, gen_finished: date }; };
  // Upstream only asks which kind of message this is and whether something is attached.
  const kept: Record<string, unknown> = {};
  if (note) kept.type = 'narrator';
  if (Array.isArray(extra.attachments) && extra.attachments.length) kept.media = extra.attachments.map((item: any) => ({ type: item?.type ?? 'file' }));
  const speaker = !message.is_user ? extra.character_id ?? extra.greeting_character_id : null;
  const result: StMessage = {
    lumiId: message.id,
    is_user: !!message.is_user,
    is_system: message.hidden === true || extra.hidden === true || note,
    name: message.name ?? '',
    mes: textOf(message, swipe, message.content ?? '', vault),
    ...stamps(swipe),
    swipe_id: swipe,
    extra: kept,
  };
  if (typeof speaker === 'string' && speaker) result.original_avatar = speaker;
  if (swipes && !message.is_user && (message.swipes?.length ?? 0) > 1) {
    result.swipes = message.swipes.map((text, index) => index === swipe ? result.mes : textOf(message, index, text ?? '', vault));
    result.swipe_info = message.swipes.map((_, index) => ({ ...stamps(index), extra: kept }));
  }
  return result;
}

/** What crosses to the views: they never look at other swipes. */
export function toWire(message: StMessage): StMessage {
  if (!message.swipes) return message;
  const { swipes: _swipes, swipe_info: _info, ...rest } = message;
  return rest;
}

const FIELDS = ['is_user', 'is_system', 'name', 'mes', 'send_date', 'gen_started', 'gen_finished', 'swipe_id', 'original_avatar'] as const;
export function sameMessage(a: StMessage, b: StMessage): boolean {
  return a.lumiId === b.lumiId && FIELDS.every(field => a[field] === b[field])
    && JSON.stringify([a.extra, a.swipes, a.swipe_info]) === JSON.stringify([b.extra, b.swipes, b.swipe_info]);
}

/**
 * Brings `known` up to `next` in place, because upstream remembers what it read by message object.
 * It looks at the text and the swipe number to see a change, so the one change it would miss, another
 * date under the same text and number, gets an object of its own.
 */
export function updateMessage(known: StMessage | undefined, next: StMessage): StMessage {
  if (!known) return next;
  if (known.mes === next.mes && known.swipe_id === next.swipe_id && known.send_date !== next.send_date) return next;
  for (const key of ['original_avatar', 'swipes', 'swipe_info'] as const) if (!(key in next)) delete known[key];
  return Object.assign(known, next);
}

/**
 * The reply Lumiverse has put in place and not written yet. The chat ends before it, as SillyTavern's does
 * until the first words arrive.
 */
export function isStaged(message: LumiMessage): boolean {
  return !message.is_user && !message.content && (message.swipes?.length ?? 1) <= 1
    && message.extra?.spindle_role !== 'system' && !(Array.isArray(message.extra?.attachments) && message.extra.attachments.length);
}

/**
 * The chat of one core: a live array in host order. It keeps an object per Lumiverse message and says
 * from which place on something changed.
 */
export class ChatMirror {
  /** The array upstream holds on to. Always the same one, changed in place. */
  readonly chat: StMessage[] = [];
  private raw: LumiMessage[] = [];
  private made = new WeakMap<LumiMessage, StMessage>();
  private objects = new Map<string, StMessage>();
  /** The whole chat, while a prompt sees less of it. */
  private held: StMessage[] | null = null;
  private waiting = false;

  constructor(private options: ConvertOptions = {}, private changed: (from: number) => void = () => {}) {}

  /** Also the messages the chat leaves out. */
  get messages(): readonly LumiMessage[] { return this.raw; }
  find(id: string | undefined): LumiMessage | undefined { return id === undefined ? undefined : this.raw.find(message => message.id === id); }
  indexOf(id: string | undefined): number { return id === undefined ? -1 : this.chat.findIndex(message => message.lumiId === id); }

  setOptions(options: ConvertOptions): void {
    if (!!options.swipes === !!this.options.swipes) return;
    this.options = options;
    this.made = new WeakMap();
    this.publish();
  }
  /** Everything, as just read from the host. */
  replace(messages: LumiMessage[]): void {
    this.raw = [...messages].sort((a, b) => a.index_in_chat - b.index_in_chat);
    this.publish();
  }
  /** One message from an event. False when it does not fit what is known, and the chat has to be read again. */
  put(message: LumiMessage): boolean {
    const at = this.raw.findIndex(item => item.id === message.id);
    if (at >= 0) {
      if (this.raw[at]!.index_in_chat !== message.index_in_chat) return false;
      this.raw[at] = message;
    } else {
      const last = this.raw.at(-1);
      if (last && last.index_in_chat >= message.index_in_chat) return false;
      this.raw.push(message);
    }
    this.publish();
    return true;
  }
  remove(id: string): void {
    this.raw = this.raw.filter(message => message.id !== id);
    this.publish();
  }

  /**
   * While a prompt is written the chat can end earlier than the stored one: on a swipe, with the reply being
   * replaced. Changes meanwhile are held back until release().
   */
  hold(length: number = this.chat.length): void {
    this.held ??= [...this.chat];
    if (length < this.chat.length) this.chat.length = length;
  }
  release(): void {
    if (!this.held) return;
    for (let index = this.chat.length; index < this.held.length; index++) this.chat.push(this.held[index]!);
    this.held = null;
    if (this.waiting) this.publish();
  }

  private convert(message: LumiMessage): { message: StMessage; fresh: boolean } {
    const before = this.objects.get(message.id), made = this.made.get(message);
    if (made && made === before) return { message: made, fresh: false };
    const next = toStMessage(message, this.options);
    if (before && sameMessage(before, next)) { this.made.set(message, before); return { message: before, fresh: false }; }
    const result = updateMessage(before, next);
    this.made.set(message, result);
    this.objects.set(message.id, result);
    return { message: result, fresh: true };
  }
  private publish(): void {
    if (this.held) { this.waiting = true; return; }
    this.waiting = false;
    const last = this.raw.at(-1), shown = last && isStaged(last) ? this.raw.slice(0, -1) : this.raw;
    let from = -1;
    const next = shown.map((message, index) => {
      const made = this.convert(message);
      if (from < 0 && (made.fresh || this.chat[index] !== made.message)) from = index;
      return made.message;
    });
    if (from < 0 && next.length === this.chat.length) return;
    if (from < 0) from = next.length;
    if (this.objects.size > this.raw.length + 50) {
      const here = new Set(this.raw.map(message => message.id));
      for (const id of this.objects.keys()) if (!here.has(id)) this.objects.delete(id);
    }
    this.chat.length = Math.min(this.chat.length, from);
    for (let index = from; index < next.length; index++) this.chat.push(next[index]!);
    this.changed(from);
  }
}
