// One user's saved texts, a file each, in spindle.userStorage.
//
// Lumiverse writes a file in place, so a stop halfway could cut one short: every write goes to a second file
// that then takes the first one's name. It also stops an extension without warning, so writes leave at once;
// only what is saved again while a write is on its way is put together.
import type { SpindleAPI } from 'lumiverse-spindle-types';
import { scopeParts } from '#up/host-state.js';
import { textAsKept, textToKeep } from '#up/ui/reputation-model.js';

const RECEIPT_PREFIX = 'radiance-within:hud-receipt:v1:';
export const SETTINGS_KEY = 'radiance-within:port-settings';

/** A short name for any text. */
function hashText(text: string): string {
  const pass = (seed: number) => {
    let h = seed >>> 0;
    for (let i = 0; i < text.length; i++) { h ^= text.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; }
    return h.toString(16).padStart(8, '0');
  };
  return pass(2166136261) + pass(0x9747b28c);
}

/** An id as a part of a path. One that could trouble a file system is known by its hash. */
const safe = (id: string) => /^[a-z0-9][a-z0-9-]{0,63}$/.test(id) ? id : `x${hashText(id)}${id.length}`;

export const receiptScope = (key: string): string[] | null => {
  if (!key.startsWith(RECEIPT_PREFIX)) return null;
  try { return scopeParts(JSON.parse(key.slice(RECEIPT_PREFIX.length))[0]); } catch { return null; }
};
const chatFolder = ([, kind, owner, chat]: string[]) => `${kind}-${safe(owner!)}/${safe(chat!)}`;
/** Where the receipts of one workspace are (story-runtime-requests.js). */
export const receiptFolder = (scope: string): string | null => { const parts = scopeParts(scope); return parts && `receipts/${chatFolder(parts)}/${safe(parts[4])}`; };

export function pathOf(key: string): string {
  const parts = scopeParts(key);
  if (parts) return `workspaces/${chatFolder(parts)}/${safe(parts[4])}.json`;
  const receipt = receiptScope(key);
  if (receipt) return `receipts/${chatFolder(receipt)}/${safe(receipt[4]!)}/${hashText(key)}.json`;
  if (key === SETTINGS_KEY) return 'settings.json';
  return `other/${hashText(key)}.json`;
}

export interface Saved { key: string; value: string; rev: number }
/** wake: ends the pause before the next try. waiting: who is told whether the text got to disk (written). */
interface Job { text: string | null; done: Promise<void>; wake(): void; waiting: ((there: boolean) => void)[] }
const answer = (job: Job, there: boolean) => { for (const tell of job.waiting.splice(0)) tell(there); };
/** The longest pause between two tries, in ms. Short: until one succeeds, a restart loses the text. */
const SLOWEST = 3_000;
const messageOf = (error: unknown) => error instanceof Error ? error.message : String(error);

export class UserFiles {
  /** Files that could not be read. They are set aside, never overwritten. */
  private unreadable = new Set<string>();
  private jobs = new Map<string, Job>();
  private stopped = false;

  /** told: hears each time a text could not be saved, and with null once it is saved after all. */
  constructor(private spindle: SpindleAPI, private userId: string, private told: (key: string, error: string | null) => void = () => {}) {}

  private get disk() { return this.spindle.userStorage; }

  // On disk an extraordinary deed stands in words that versions before the original's 0.6.24 can read (its index.js, storage).
  private parse(text: string, key: string | null): Saved | null {
    try {
      const data = JSON.parse(text);
      return data?.v === 1 && typeof data.key === 'string' && typeof data.value === 'string' && Number.isSafeInteger(data.rev) && (key === null || data.key === key)
        ? { key: data.key, value: textAsKept(data.value) as string, rev: data.rev } : null;
    } catch { return null; }
  }

  /**
   * The saved text of a key, or null when there is none. A file that cannot be read gives its own text:
   * upstream sees a damaged workspace in it, stops tracking, and offers it for download.
   */
  async read(key: string): Promise<Saved | null> {
    const path = pathOf(key), job = this.jobs.get(path);
    // What waits to be written is newer than the file.
    if (job) return job.text === null ? null : this.parse(job.text, key);
    let text: string;
    try {
      if (await this.disk.exists(path, this.userId)) text = await this.disk.read(path, this.userId);
      // Stopped between the two steps of its very first write.
      else if (await this.disk.exists(`${path}.new`, this.userId)) {
        return this.parse(await this.disk.read(`${path}.new`, this.userId), key);
      } else return null;
    } catch (error) {
      this.spindle.log.error(`Could not read ${path}: ${messageOf(error)}`);
      this.unreadable.add(path);
      return { key, value: `Radiance Within could not read the file ${path}: ${messageOf(error)}`, rev: 1 };
    }
    const saved = this.parse(text, key);
    if (saved) { this.unreadable.delete(path); return saved; }
    this.spindle.log.error(`${path} does not hold what was saved there. It is kept as it is.`);
    this.unreadable.add(path);
    return { key, value: text, rev: 1 };
  }

  /** Everything saved in one folder, without what cannot be read. */
  async readFolder(folder: string): Promise<Saved[]> {
    const found: Saved[] = [];
    for (const name of await this.list(folder)) {
      if (!name.endsWith('.json')) continue;
      try { const saved = this.parse(await this.disk.read(`${folder}/${name}`, this.userId), null); if (saved) found.push(saved); }
      catch (error) { this.spindle.log.warn(`Could not read ${folder}/${name}: ${messageOf(error)}`); }
    }
    return found;
  }
  private async list(folder: string): Promise<string[]> {
    try { return (await this.disk.list(folder, this.userId)).map(name => name.replace(/\\/g, '/')); }
    catch (error) { this.spindle.log.warn(`Could not list ${folder}: ${messageOf(error)}`); return []; }
  }

  /** Saves a text, or with null removes it. Does not wait. A text that cannot be saved is tried again for as long as it takes. */
  write(key: string, value: string | null, rev: number): void {
    const path = pathOf(key), text = value === null ? null : JSON.stringify({ v: 1, key, rev, value: textToKeep(value) }), job = this.jobs.get(path);
    if (job) { if (text === null) answer(job, false); job.text = text; job.wake(); return; }
    const next: Job = { text, done: Promise.resolve(), wake() {}, waiting: [] };
    this.jobs.set(path, next);
    next.done = this.run(key, path, next);
  }
  /**
   * Whether what was written last for this key gets to disk. True once it is there. False as soon as a try fails
   * (it goes on being tried), and when the key is removed or the extension stops before that.
   */
  written(key: string): Promise<boolean> {
    if (this.stopped) return Promise.resolve(false);
    const job = this.jobs.get(pathOf(key));
    if (!job) return Promise.resolve(true);
    return job.text === null ? Promise.resolve(false) : new Promise(resolve => { job.waiting.push(resolve); });
  }
  /** The extension stops: nobody is left waiting for a write. */
  stop(): void {
    this.stopped = true;
    for (const job of this.jobs.values()) answer(job, false);
  }
  private async run(key: string, path: string, job: Job): Promise<void> {
    await null; // writes of the same moment go together
    for (let failures = 0; ;) {
      const text = job.text;
      try {
        if (this.unreadable.has(path)) {
          if (await this.disk.exists(path, this.userId)) await this.disk.move(path, `${path}.damaged-${Date.now()}`, this.userId);
          this.unreadable.delete(path);
        }
        if (text === null) {
          await this.disk.delete(path, this.userId);
          await this.disk.delete(`${path}.new`, this.userId);
        } else {
          await this.disk.write(`${path}.new`, text, this.userId);
          await this.disk.move(`${path}.new`, path, this.userId);
        }
      } catch (error) {
        if (++failures <= 5 || failures % 100 === 0) this.spindle.log.error(`Could not save ${path} (try ${failures}): ${messageOf(error)}`);
        if (job.text !== null) this.told(key, messageOf(error));
        answer(job, false);
        // Quickly at first, then every few seconds, and at once when there is something newer to save.
        if (job.text !== text) continue;
        await new Promise<void>(resolve => {
          const timer = setTimeout(resolve, Math.min(200 * failures * failures, SLOWEST));
          job.wake = () => { clearTimeout(timer); resolve(); };
        });
        job.wake = () => {};
        continue;
      }
      if (job.text !== text) continue;
      if (failures) { this.spindle.log.info(`${path} is saved after all.`); this.told(key, null); }
      answer(job, true);
      break;
    }
    this.jobs.delete(path);
  }

  /** Removes the saved workspaces and receipts of a deleted chat. */
  async forget(chat: string): Promise<void> {
    const folderOf = (kind: string, [owner, folder]: string[]) => folder === safe(chat) ? `${kind}/${owner}/${folder}` : null;
    // Nothing that still waits to be written may bring a file back.
    const waiting = [...this.jobs].filter(([path]) => { const [kind, ...rest] = path.split('/'); return folderOf(kind!, rest) !== null; }).map(([, job]) => job);
    for (const job of waiting) { answer(job, false); job.text = null; job.wake(); }
    let timer: ReturnType<typeof setTimeout> | undefined;
    if (waiting.length) await Promise.race([Promise.all(waiting.map(job => job.done)), new Promise(resolve => { timer = setTimeout(resolve, 5000); })]);
    clearTimeout(timer);
    for (const kind of ['workspaces', 'receipts']) {
      const folders = new Set<string>();
      for (const name of await this.list(kind)) { const folder = folderOf(kind, name.split('/')); if (folder) folders.add(folder); }
      for (const folder of folders) try { await this.disk.delete(folder, this.userId); } catch (error) { this.spindle.log.warn(`Could not remove ${folder}: ${messageOf(error)}`); }
    }
  }
}
