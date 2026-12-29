// Where the lab lives and how to reach it. Everything generated goes under LAB_HOME, never into the repo.
import { randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join, resolve } from 'node:path';

export const REPO = resolve(import.meta.dirname, '..');
/** Bun, Playwright, the Lumiverse source and the lab: made by scripts/setup.sh, shared by every worktree. */
export const TOOLS = resolve(process.env.RW_TOOLS || join(process.env.XDG_CACHE_HOME || join(homedir(), '.cache'), 'radiance-within-lumiverse'));
export const LAB_HOME = resolve(process.env.LAB_HOME || join(TOOLS, 'lab'));
/** The version of Lumiverse (scripts/newest-lumiverse.sh moves it). Each has a folder of its own, so that a lab that runs keeps what it runs on. */
const version = readJson<{ commit: string }>(join(REPO, 'lab', 'lumiverse.json'))!.commit.slice(0, 8);
export const LUMIVERSE_SOURCE = resolve(process.env.LAB_LUMIVERSE_SOURCE || join(TOOLS, `lumiverse-${version}`));
export const PLAYWRIGHT = resolve(process.env.PLAYWRIGHT || join(TOOLS, 'playwright/node_modules/playwright/index.mjs'));
export const CHROME = process.env.CHROME || '/usr/bin/google-chrome';
/**
 * Lumiverse plays a sound when a reply is done. Chrome plays it to nobody here: a hiccup of this machine's sound, which WSL has
 * now and then, is no error of the page.
 */
export const CHROME_ARGS = ['--no-sandbox', '--disable-audio-output'];
/** Which browser the two browser tests use: BROWSER=firefox or webkit, else the installed Chrome. */
export const BROWSER = process.env.BROWSER || 'chrome';
export async function launch() {
  // Looked at only here: other programs have a BROWSER of their own meaning, and the rest of the lab does not care.
  if (!['chrome', 'firefox', 'webkit'].includes(BROWSER)) throw new Error(`BROWSER=${BROWSER} is not chrome, firefox or webkit`);
  // Playwright reads it when it is loaded. scripts/setup.sh puts its Firefox and WebKit there.
  process.env.PLAYWRIGHT_BROWSERS_PATH = join(TOOLS, 'browsers');
  const playwright = await import(PLAYWRIGHT);
  return BROWSER === 'chrome' ? playwright.chromium.launch({ executablePath: CHROME, args: CHROME_ARGS }) : playwright[BROWSER].launch();
}
export const LUMIVERSE = join(LAB_HOME, `lumiverse-${version}`);
/** The same bun runs this repo's scripts and Lumiverse. */
export const BUN = join(TOOLS, 'bun', 'node_modules', '.bin', 'bun');
/** LAB_NAME gives a lab of its own, next to the usual one: own data, logs and account, the same Lumiverse. Give it own ports too. */
export const INSTANCE = process.env.LAB_NAME ? join(LAB_HOME, 'instances', process.env.LAB_NAME) : LAB_HOME;
export const DATA = join(INSTANCE, 'data');
export const LOGS = join(INSTANCE, 'logs');
export const RUN = join(INSTANCE, 'run');
/** Screenshots, a folder for each script. */
export const SHOTS = resolve(process.env.LAB_SHOTS || join(TOOLS, 'shots'));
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

/** The throwaway owner account of this lab, made up on first use. LAB_PASSWORD: one to remember, for a lab that a person signs in to. */
export function account(): { username: string; password: string } {
  const path = join(INSTANCE, 'account.json');
  let value = readJson<{ username: string; password: string }>(path);
  if (!value) writeJson(path, value = { username: 'labowner', password: process.env.LAB_PASSWORD || `lab-${randomBytes(12).toString('hex')}` });
  return value;
}

export function seed(): Seed {
  const value = readJson<Seed>(SEED_FILE);
  if (!value) throw new Error('The lab is not seeded. Run: bun lab/lab.ts seed');
  return value;
}
