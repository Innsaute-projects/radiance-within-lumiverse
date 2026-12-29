// bun lab/lab.ts prepare | up | down | reset | status | install [dir] [--fresh] | uninstall <identifier> | seed
import { spawn, spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, openSync, readFileSync, renameSync, rmSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { Lab } from './api';
import {
  account, BUN, DATA, FAKE_PORT, FAKE_URL, HOST, INSTANCE, LAB_HOME, LOGS, LUMIVERSE, LUMIVERSE_SOURCE, PORT, readJson, REPO, RUN,
  SEED_FILE, URL_BASE, writeJson, type Seed,
} from './config';

const env = () => ({
  ...process.env,
  PATH: `${join(BUN, '..')}:${process.env.PATH}`,
  BUN_INSTALL_CACHE_DIR: join(LAB_HOME, 'bun-cache'),
});

function run(command: string, args: string[], cwd: string): void {
  console.log(`$ ${command.split('/').pop()} ${args.join(' ')}   (${cwd})`);
  const result = spawnSync(command, args, { cwd, env: env(), stdio: 'inherit' });
  if (result.status !== 0) throw new Error(`${command} ${args.join(' ')} failed (${result.status})`);
}

/** First-time work only; each step is skipped once its result exists. */
function prepare(): void {
  mkdirSync(LAB_HOME, { recursive: true });
  if (!existsSync(BUN) || !existsSync(LUMIVERSE_SOURCE)) throw new Error('The tools are missing. Run: scripts/setup.sh');
  if (!existsSync(join(LUMIVERSE, 'package.json'))) cpSync(LUMIVERSE_SOURCE, LUMIVERSE, { recursive: true, verbatimSymlinks: true });
  if (!existsSync(join(LUMIVERSE, 'node_modules'))) run(BUN, ['install', '--frozen-lockfile'], LUMIVERSE);
  const frontend = join(LUMIVERSE, 'frontend');
  // Always from its source: the page that Lumiverse keeps built in its repository can be days behind that.
  const built = join(LUMIVERSE, '.lab-built');
  if (!existsSync(built)) {
    if (!existsSync(join(frontend, 'node_modules'))) run(BUN, ['install', '--frozen-lockfile'], frontend);
    run(BUN, ['run', 'build'], frontend);
    writeJson(built, {});
  }
}

// ── Processes ──

const pidFile = (name: string) => join(RUN, `${name}.pid`);

/** The saved pid, if that process is still the one we started (pids get reused). */
function alive(name: string): number | null {
  const saved = readJson<{ pid: number; start: string }>(pidFile(name));
  return saved && startTime(saved.pid) === saved.start ? saved.pid : null;
}

function startTime(pid: number): string | null {
  try {
    const stat = readFileSync(`/proc/${pid}/stat`, 'utf8');
    const fields = stat.slice(stat.lastIndexOf(')') + 2).split(' ');
    return fields[0] === 'Z' ? null : fields[19];
  } catch { return null; }
}

const answers = (url: string) => fetch(url, { signal: AbortSignal.timeout(2000) }).then(r => r.ok, () => false);

async function start(name: string, args: string[], cwd: string, extra: Record<string, string>, health: string): Promise<void> {
  if (alive(name) && await answers(health)) return console.log(`${name}: already running`);
  await stop(name);
  if (await answers(health)) throw new Error(`Something else already answers at ${health}; set LAB_PORT / LAB_FAKE_PORT.`);
  mkdirSync(LOGS, { recursive: true });
  const log = openSync(join(LOGS, `${name}.log`), 'w');
  const child = spawn(BUN, args, { cwd, env: { ...env(), ...extra }, detached: true, stdio: ['ignore', log, log] });
  child.unref();
  writeJson(pidFile(name), { pid: child.pid, start: startTime(child.pid!) });
  const end = Date.now() + 90_000;
  while (!await answers(health)) {
    if (!alive(name) || Date.now() > end) throw new Error(`${name} did not come up. See ${join(LOGS, `${name}.log`)}`);
    await Bun.sleep(200);
  }
}

/** Stops the process group `up` started, and nothing else. */
async function stop(name: string): Promise<void> {
  const pid = alive(name);
  if (pid) {
    const signal = (s: NodeJS.Signals) => { try { process.kill(-pid, s); } catch {} };
    signal('SIGTERM');
    const end = Date.now() + 10_000;
    while (alive(name) && Date.now() < end) await Bun.sleep(100);
    signal('SIGKILL');
  }
  rmSync(pidFile(name), { force: true });
}

async function up(): Promise<void> {
  const began = Date.now();
  prepare();
  mkdirSync(DATA, { recursive: true });
  await start('fake-model', [join(REPO, 'lab', 'fake-model.ts')], REPO, { LAB_FAKE_PORT: String(FAKE_PORT) }, `${FAKE_URL}/health`);
  const owner = account();
  await start('lumiverse', ['run', 'src/index.ts'], LUMIVERSE, {
    DATA_DIR: DATA,
    PORT: String(PORT),
    LUMIVERSE_HOST: HOST,
    FRONTEND_DIR: join(LUMIVERSE, 'frontend', 'dist'),
    // LAB_ORIGINS: more addresses this lab is opened under, with commas between them (a phone over Tailscale).
    TRUSTED_ORIGINS: [URL_BASE, process.env.LAB_ORIGINS].filter(Boolean).join(','),
    // Only read while the data folder has no owner.credentials yet.
    OWNER_USERNAME: owner.username,
    OWNER_PASSWORD: owner.password,
  }, `${URL_BASE}/`);
  console.log(`Lumiverse ${URL_BASE}, fake model ${FAKE_URL} (${((Date.now() - began) / 1000).toFixed(1)} s). Account: ${join(INSTANCE, 'account.json')}`);
}

async function down(): Promise<void> {
  await stop('lumiverse');
  await stop('fake-model');
}

// ── Extensions ──

interface Extension { id: string; identifier: string; enabled: boolean; status: string; granted_permissions: string[] }

const extensions = async (lab: Lab) => (await lab.request<{ extensions: Extension[] }>('GET', '/spindle')).extensions;

function copyExtension(from: string, to: string, manifest: Record<string, any>): void {
  const paths = ['spindle.json', 'dist'];
  if (manifest.frontend_assets_dir) paths.push(manifest.frontend_assets_dir);
  for (const entry of [manifest.entry_backend || 'dist/backend.js', manifest.entry_frontend || 'dist/frontend.js']) {
    if (!existsSync(join(from, entry))) throw new Error(`${join(from, entry)} is missing: build the extension first.`);
  }
  rmSync(to, { recursive: true, force: true });
  mkdirSync(to, { recursive: true });
  for (const path of paths) if (existsSync(join(from, path))) cpSync(join(from, path), join(to, path), { recursive: true, dereference: true });
  // Without a src/ folder (or a git-tracked dist/) Lumiverse skips its backend safety scan.
  mkdirSync(join(to, 'src'), { recursive: true });
}

async function install(from: string, fresh: boolean): Promise<void> {
  const manifest = JSON.parse(readFileSync(join(from, 'spindle.json'), 'utf8'));
  const lab = await new Lab().login();
  const root = join(DATA, 'extensions', manifest.identifier);
  const kept = join(DATA, `lab-kept-storage-${manifest.identifier}`);
  const old = (await extensions(lab)).find(e => e.identifier === manifest.identifier);
  if (old) {
    // Always a real import, so the safety scan runs again. Removing also deletes spindle.storage, so set it aside.
    if (old.enabled) await lab.request('POST', `/spindle/${old.id}/disable`);
    if (!fresh && existsSync(join(root, 'storage'))) {
      rmSync(kept, { recursive: true, force: true });
      renameSync(join(root, 'storage'), kept);
    }
    await lab.request('DELETE', `/spindle/${old.id}`);
  }
  if (fresh) rmSync(kept, { recursive: true, force: true });
  rmSync(root, { recursive: true, force: true });
  copyExtension(from, root, manifest);
  const result = await lab.request<{ imported: Extension[]; skipped: { path: string; reason: string }[] }>('POST', '/spindle/import-local');
  const found = result.imported.find(e => e.identifier === manifest.identifier);
  if (!found) {
    rmSync(root, { recursive: true, force: true });
    throw new Error(`import-local did not take it: ${result.skipped.find(s => s.path === root)?.reason ?? JSON.stringify(result)}`);
  }
  // A failed import above leaves the storage set aside; the next good install brings it back.
  if (existsSync(kept)) {
    rmSync(join(root, 'storage'), { recursive: true, force: true });
    renameSync(kept, join(root, 'storage'));
  }
  const requested: string[] = manifest.permissions ?? [];
  if (requested.length) await lab.request('POST', `/spindle/${found.id}/permissions`, { grant: requested });
  await lab.request('POST', `/spindle/${found.id}/enable`);
  const now = (await extensions(lab)).find(e => e.id === found.id)!;
  const missing = requested.filter(p => !now.granted_permissions.includes(p));
  if (now.status !== 'running' || missing.length) throw new Error(`${manifest.identifier}: status ${now.status}, permissions not granted: ${missing.join(', ') || 'none'}`);
  console.log(`Installed ${manifest.identifier} ${manifest.version} (${now.id}), running with: ${now.granted_permissions.join(', ')}`);
}

async function uninstall(identifier: string): Promise<void> {
  const lab = await new Lab().login();
  const found = (await extensions(lab)).find(e => e.identifier === identifier);
  if (found) await lab.request('DELETE', `/spindle/${found.id}`);
  console.log(found ? `Removed ${identifier}` : `${identifier} is not installed`);
}

// ── Seed ──

async function seedLab(): Promise<void> {
  const lab = await new Lab().login();
  const old = readJson<Partial<Seed>>(SEED_FILE) ?? {};
  const keep = async (id: string | undefined, path: (id: string) => string, make: () => Promise<{ id: string }>) => {
    if (id && await lab.request('GET', path(id)).then(() => true, () => false)) return id;
    return (await make()).id;
  };
  const state: Partial<Seed> = { ...old, userId: lab.userId };
  const save = () => writeJson(SEED_FILE, state);

  state.connectionId = await keep(old.connectionId, id => `/connections/${id}`, () => lab.request('POST', '/connections', {
    name: 'Lab fake model', provider: 'custom', api_url: `${FAKE_URL}/v1`, model: 'fake-story', is_default: true,
  })); save();
  state.characterId = await keep(old.characterId, id => `/characters/${id}`, () => lab.request('POST', '/characters', {
    name: 'Mira', description: 'Mira keeps the archive of a rain-bound town.', personality: 'Careful, dry, loyal.',
    scenario: '{{user}} comes to the archive looking for a missing atlas.',
    first_mes: 'Mira looks up from the ledger. "You are late," she says.',
  })); save();
  state.personaId = await keep(old.personaId, id => `/personas/${id}`, () => lab.request('POST', '/personas', {
    name: 'Kai', description: 'A courier who owes the archive a favour.', is_default: true,
  })); save();
  state.worldBookId = await keep(old.worldBookId, id => `/world-books/${id}`, () => lab.request('POST', '/world-books', { name: 'Lab lore' })); save();
  state.worldEntryId = await keep(old.worldEntryId, id => `/world-books/${state.worldBookId}/entries/${id}`, () => lab.request('POST', `/world-books/${state.worldBookId}/entries`, {
    comment: 'Old Tomas (off screen)', key: ['Tomas'], content: 'LORE-TOMAS: Old Tomas is the ferryman and never leaves the north gate.',
  })); save();
  state.chatId = await keep(old.chatId, id => `/chats/${id}`, () => lab.request('POST', '/chats', { character_id: state.characterId, name: 'Lab chat' })); save();
  await lab.request('PUT', `/chats/${state.chatId}/world-books/${state.worldBookId}`, { attached: true });

  // What the UI reads to know which connection and persona are in use.
  await lab.request('PUT', '/settings/activeProfileId', { value: state.connectionId });
  await lab.request('PUT', '/settings/activePersonaId', { value: state.personaId });
  console.log(`Seeded: ${JSON.stringify(state)}`);
}

async function main(): Promise<void> {
  const [command, ...args] = process.argv.slice(2);
  const fresh = args.includes('--fresh');
  const rest = args.filter(a => a !== '--fresh');
  switch (command) {
    case 'prepare': return prepare();
    case 'up': return up();
    case 'down': return down();
    case 'reset':
      await down();
      rmSync(DATA, { recursive: true, force: true });
      return console.log('Lab data removed. `up` and `seed` start over; the Lumiverse copy and its build are kept.');
    case 'status':
      for (const name of ['lumiverse', 'fake-model']) console.log(`${name}: ${alive(name) ? `running (pid ${alive(name)})` : 'stopped'}`);
      return;
    case 'install': return install(resolve(rest[0] ?? REPO), fresh);
    case 'uninstall':
      if (!rest[0]) throw new Error('uninstall <identifier>');
      return uninstall(rest[0]);
    case 'seed': return seedLab();
    default:
      console.log('bun lab/lab.ts prepare | up | down | reset | status | install [dir] [--fresh] | uninstall <identifier> | seed');
      process.exitCode = 2;
  }
}

await main().catch(error => { console.error(error instanceof Error ? error.message : error); process.exit(1); });
