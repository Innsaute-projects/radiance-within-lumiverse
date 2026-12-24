// Where the lab lives and how to reach it. Everything generated goes under LAB_HOME, never into the repo.
import { randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';

export const REPO = resolve(import.meta.dirname, '..');
export const LAB_HOME = resolve(process.env.LAB_HOME || '/home/claude/lab');
export const LUMIVERSE_SOURCE = resolve(process.env.LAB_LUMIVERSE_SOURCE || '/home/claude/lv/prolix-oc_Lumiverse');
export const LUMIVERSE = join(LAB_HOME, 'lumiverse');
export const BUN = join(LAB_HOME, 'bun', 'node_modules', '.bin', 'bun');
export const DATA = join(LAB_HOME, 'data');
export const LOGS = join(LAB_HOME, 'logs');
export const RUN = join(LAB_HOME, 'run');
export const SHOTS = resolve(process.env.LAB_SHOTS || '/home/claude/shots/lab');
export const HOST = '127.0.0.1';
export const PORT = Number(process.env.LAB_PORT || 7860);
export const FAKE_PORT = Number(process.env.LAB_FAKE_PORT || 7861);
export const URL_BASE = `http://${HOST}:${PORT}`;
export const FAKE_URL = `http://${HOST}:${FAKE_PORT}`;
export const SEED_FILE = join(DATA, 'lab-seed.json');
export const SESSION_FILE = join(DATA, 'lab-session.json');

export interface Seed {
  userId: string; connectionId: string; characterId: string; personaId: string;
  worldBookId: string; worldEntryId: string; chatId: string;
}

export function readJson<T>(path: string): T | null {
  return existsSync(path) ? JSON.parse(readFileSync(path, 'utf8')) as T : null;
}

export function writeJson(path: string, value: unknown): void {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, JSON.stringify(value, null, 2) + '\n', { mode: 0o600 });
}

/** The throwaway owner account of this lab, made up on first use. */
export function account(): { username: string; password: string } {
  const path = join(LAB_HOME, 'account.json');
  let value = readJson<{ username: string; password: string }>(path);
  if (!value) writeJson(path, value = { username: 'labowner', password: `lab-${randomBytes(12).toString('hex')}` });
  return value;
}

export function seed(): Seed {
  const value = readJson<Seed>(SEED_FILE);
  if (!value) throw new Error('The lab is not seeded. Run: bun lab/lab.ts seed');
  return value;
}
