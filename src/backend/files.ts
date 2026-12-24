// One user's saved texts, a file each, in spindle.userStorage.
//
// Lumiverse writes a file in place, so a stop halfway could cut one short: every write goes to a second file
// that then takes the first one's name. It also stops an extension without warning, so writes leave at once;
// only what is saved again while a write is on its way is put together.
import type { SpindleAPI } from 'lumiverse-spindle-types';
import { scopeParts } from '#up/host-state.js';
import { hashText } from '../core/vault';

const RECEIPT_PREFIX = 'radiance-within:hud-receipt:v1:';
export const SETTINGS_KEY = 'radiance-within:port-settings';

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
interface Job { text: string | null; done: Promise<void> }
const messageOf = (error: unknown) => error instanceof Error ? error.message : String(error);

export class UserFiles {
  /** Files that could not be read. They are set aside, never overwritten. */
  private unreadable = new Set<string>();
  private jobs = new Map<string, Job>();

  constructor(private spindle: SpindleAPI, private userId: string) {}

  private get disk() { return this.spindle.userStorage; }

  private parse(text: string, key: string | null): Saved | null {
    try {
      const data = JSON.parse(text);
      return data?.v === 1 && typeof data.key === 'string' && typeof data.value === 'string' && Number.isSafeInteger(data.rev) && (key === null || data.key === key)
        ? { key: data.key, value: data.value, rev: data.rev } : null;
    } catch { return null; }
  }

  /**
   * The saved text of a key, or null when there is none. A file that cannot be read gives its own text:
   * upstream sees a damaged workspace in it, stops tracking, and offers it for download.
   */
  async read(key: string): Promise<Saved | null> {
    const path = pathOf(key);
    await this.settled(path);
    let text: string;
    try {
      if (await this.disk.exists(path, this.userId)) text = await this.disk.read(path, this.userId);
      // Stopped between the two steps of its very first write.
      else if (await this.disk.exists(`${path}.new`, this.userId)) {
        const found = this.parse(await this.disk.read(`${path}.new`, this.userId), key);
        return found;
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

  /** Saves a text, or with null removes it. Does not wait. */
  write(key: string, value: string | null, rev: number): void {
    const path = pathOf(key), text = value === null ? null : JSON.stringify({ v: 1, key, rev, value }), job = this.jobs.get(path);
    if (job) { job.text = text; return; }
    const next: Job = { text, done: Promise.resolve() };
    this.jobs.set(path, next);
    next.done = this.run(path, next);
  }
  private async run(path: string, job: Job): Promise<void> {
    await null; // writes of the same moment go together
    for (let tries = 0; ;) {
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
        tries = 0;
      } catch (error) {
        this.spindle.log.error(`Could not save ${path}: ${messageOf(error)}`);
        if (++tries < 5) { await new Promise(resolve => setTimeout(resolve, 200 * tries * tries)); continue; }
      }
      if (job.text === text) break;
    }
    this.jobs.delete(path);
  }
  private settled(path: string): Promise<void> { return this.jobs.get(path)?.done ?? Promise.resolve(); }
  /** Waits until everything handed over is on disk. */
  async flush(): Promise<void> { while (this.jobs.size) await Promise.all([...this.jobs.values()].map(job => job.done)); }

  /** Removes the saved workspaces and receipts of a deleted chat, or of a deleted character. */
  async forget({ chat, character }: { chat?: string; character?: string }): Promise<void> {
    await this.flush();
    for (const kind of ['workspaces', 'receipts']) {
      const folders = new Set<string>();
      for (const name of await this.list(kind)) {
        const [owner, folder] = name.split('/');
        if (character && owner === `character-${safe(character)}`) folders.add(`${kind}/${owner}`);
        else if (chat && folder === safe(chat)) folders.add(`${kind}/${owner}/${folder}`);
      }
      for (const folder of folders) try { await this.disk.delete(folder, this.userId); } catch (error) { this.spindle.log.warn(`Could not remove ${folder}: ${messageOf(error)}`); }
    }
  }
}
