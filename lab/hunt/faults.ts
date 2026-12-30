// Proof that the hunt's tools can see. Each fault below is laid over a source file while it is loaded; no file is changed.
//   scripts/bun.sh lab/hunt/faults.ts [--only name,name] [--rounds 40] [more flags for twin.ts]   which of them twin.ts catches
//   FAULT=<name> scripts/bun.sh --preload ./lab/hunt/faults.ts lab/hunt/twin.ts --seed 1           one of them, told in full
import { plugin } from 'bun';

const session = 'src/backend/chat-session.ts', user = 'src/backend/user-session.ts', messages = 'src/compat/messages.ts', context = 'src/compat/context.ts', core = 'src/core/core.ts', view = 'src/core/view-core.ts', lore = 'src/backend/lore.ts';
/**
 * name: file, what stands there (exactly once), what the fault puts there. Left out, as they change nothing that can be seen here:
 * another target for Regenerate (Lumiverse always means the last message, but for an extension or the API), and a branch that takes
 * its parent's records only when it is first shown (it is shown at once). And two versions with the very same words and another date:
 * there the port is right and the original goes on with the older date until the page is loaded again.
 */
export const FAULTS: Record<string, [file: string, from: string, to: string]> = {
  'swipe event dropped': [session, `else if (action !== 'updated') this.tell('MESSAGE_SWIPED', index);`, `else if (action !== 'updated') {}`],
  'swipe not taken in': [session, `onSwiped(message: LumiMessage, action: string, shown = false): void {`, `onSwiped(message: LumiMessage, action: string, shown = false): void { if (action === 'navigated') return;`],
  'deleted swipe not told': [session, `if (action === 'deleted') { this.tell('MESSAGE_SWIPE_DELETED', index); if (shown && before) this.tell('MESSAGE_SWIPED', index); }`, `if (action === 'deleted') {}`],
  'deleted swipe not swiped on': [session, `if (shown && before) this.tell('MESSAGE_SWIPED', index); }`, `}`],
  'hiding told as an edit': [session, `this.mirror.chat[this.mirror.indexOf(message.id)]?.mes;`, `{ const now = this.mirror.chat[this.mirror.indexOf(message.id)]; return now && now.is_system + ' ' + now.mes; };`],
  'group told of the sent message': [session, `const unseen = type === 'normal' && last?.is_user`, `const unseen = type === 'normal' && compat.host.groupId === null && last?.is_user`],
  'edit not told': [session, `this.tell('MESSAGE_EDITED', this.mirror.indexOf(message.id));`, ``],
  'edit not taken in': [session, `onEdited(message: LumiMessage): void {`, `onEdited(message: LumiMessage): void { if (!this.user.runningIn(this.chatId)) return;`],
  'delete not told': [session, `if (shown) this.tell('MESSAGE_DELETED', this.mirror.chat.length);`, ``],
  'sent message not hidden': [session, `last.lumiId === this.justSent ? last : null`, `false ? last : null`],
  'sent message hidden too long': [session, `if (story && this.justSent === info.answers) this.justSent = null;`, ``],
  'regenerate without the reply before': [session, `type === 'normal' ? at : at + 1;`, `type === 'normal' ? at : at;`],
  'continue cut short': [session, `const length = type === 'continue' ? this.mirror.chat.length : at < 0`, `const length = type === 'continue' && at >= 0 ? at : at < 0`],
  'first reply keeps nothing': [session, `this.core.keepPlayed();`, ``],
  'reply not told': [session, `await this.core.compat.emit('MESSAGE_RECEIVED', index, info.type);`, ``],
  'stop not told': [session, `if (outcome === 'stopped') { this.request = null; await this.core.compat.emit('GENERATION_STOPPED'); }`, ``],
  'branch without other swipes': [session, `const swipes = !!context.branchedFrom && !this.user.hasWorkspace(context);`, `const swipes = false;`],
  'persona change not seen': [session, `if (moved) this.core.changedOwner(); else this.core.refresh();\n    if (moved) void this.core.compat.emit('PERSONA_CHANGED');`, `this.core.refresh();`],
  'dates of the first swipe': [messages, `message.swipe_dates?.[swipe] ?? message.send_date`, `message.swipe_dates?.[0] ?? message.send_date`],
  'hidden messages count as shown': [messages, `is_system: message.hidden === true || extra.hidden === true || note`, `is_system: note`],
  'no speaker': [messages, `if (typeof speaker === 'string' && speaker) result.original_avatar = speaker;`, ``],
  'branch forgets its parent': [context, `return branchedFrom ? { main_chat: branchedFrom } : {};`, `return {};`],
  'group of one': [context, `get groupId() { return context().groupId; }`, `get groupId() { return null; }`],
  'shared settings saved in the chat': [core, `kept = keepOwnSettings(value, settingsOf(storage.getItem(key) ?? freshState(key)));`, `kept = value;`],
  'sharing off keeps nothing': [core, `else if (!isHome(key) && storage.getItem(key) !== null) storage.setItem(key, text!);`, ``],
  'sharing on takes nothing': [core, `if (on) { const prefs = preferencesOf(text); if (prefs) storage.setItem(own, prefs); }`, `if (on) {}`],
  'every save reaches new chats': [core, `if (prefs && own && !same) try`, `if (prefs && own && scopeParts(key)?.[0] === '') try`],
  'fresh text kept after a save': [user, `if (scopeParts(key)?.[3] === chat.chatId) chat.core.changedOwner(); else chat.core.refresh();`, `chat.core.refresh();`],
  'fresh text lost by any save': [user, `if (scopeParts(key)?.[3] === chat.chatId) chat.core.changedOwner(); else chat.core.refresh();`, `chat.core.changedOwner();`],
  'fresh text kept when a chat opens': [user, `chat.core.changedOwner();\n    if (chat.core.freshText() === before) return;`, `return;`],
  'sharing leaves old fresh texts': [user, `if (switched) chat.core.changedOwner(); else chat.core.refresh();`, `chat.core.refresh();`],
  'receipts not read': [user, `await Promise.all([this.load([scope]), receipts]);`, `await this.load([scope]);`],
  'persona without its text': [user, `...(persona?.description ? { personaText: persona.description.slice(0, PERSONA_TEXT) } : {})`, `...{}`],
  'lorebooks read once': [session, `this.tell('WORLDINFO_UPDATED', id);`, ``],
  'page ignores what the backend runs on': [view, `core.changedOwner(first.fresh);`, `core.changedOwner();`],
  'page keeps old messages': [view, `return updateMessage(before, message);`, `return before ?? message;`],
  'page misses a store entry': [view, `if (adopt(message.entries)) { core.refresh(); tell('store'); } return true;`, `return true;`],
};

/** What a fault needs to meet: only these actions. Without them a rare one takes thousands of stories. */
const NEEDS: Record<string, string> = {
  'deleted swipe not swiped on': 'request,swipe,dropSwipe,say', 'hiding told as an edit': 'request,hide,say',
  'deleted swipe not told': 'fact,swipe,dropSwipe,say', 'delete not told': 'request,say,delete', 'sent message hidden too long': 'say,again,delete', 'stop not told': 'request,stop,say', 'branch without other swipes': 'say,swipe,page,branch,swipeTo',
  'persona change not seen': 'persona,page,newChat,open,request,again', 'sharing off keeps nothing': 'sharing,page,say', 'fresh text kept after a save': 'page,newChat,open,look', 'fresh text lost by any save': 'page,newChat,open,look',
  'fresh text kept when a chat opens': 'page,newChat,open,look', 'sharing leaves old fresh texts': 'page,newChat,open,sharing,look', 'receipts not read': 'report,restart,look', 'page ignores what the backend runs on': 'say,page,branch,damage',
};
const wanted = process.env.FAULT;
if (wanted && !import.meta.main) {
  const fault = FAULTS[wanted];
  if (!fault) throw new Error(`no fault "${wanted}"`);
  const [file, from, to] = fault, path = `${import.meta.dir.replace(/\/lab\/hunt$/, '')}/${file}`;
  plugin({ name: 'fault', setup(build) {
    build.onLoad({ filter: new RegExp(`${file.replace(/[./]/g, '\\$&')}$`) }, async args => {
      const text = await Bun.file(args.path).text();
      if (args.path !== path) return { contents: text, loader: 'ts' };
      if (text.split(from).length !== 2) throw new Error(`the fault "${wanted}" fits ${text.split(from).length - 1} times`);
      return { contents: text.replace(from, () => to), loader: 'ts' };
    });
  } });
}

if (import.meta.main) {
  const flags = process.argv.slice(2), take = (name: string) => { const at = flags.indexOf(`--${name}`); return at < 0 ? undefined : flags.splice(at, 2)[1]; };
  const only = take('only')?.split(','), rounds = take('rounds') ?? '150', names = Object.keys(FAULTS).filter(name => !only || only.includes(name.replaceAll(',', ';')));
  let missed = 0;
  // Three at a time: the machine is shared.
  await Promise.all([0, 1, 2].map(async () => {
    for (let name; (name = names.shift());) {
      const run = Bun.spawn([process.execPath, '--preload', `${import.meta.dir}/faults.ts`, `${import.meta.dir}/twin.ts`, '--quick', '--rounds', rounds, ...(NEEDS[name] && !flags.includes('--do') ? ['--do', NEEDS[name]] : []), ...flags], { env: { ...process.env, FAULT: name }, stdout: 'pipe', stderr: 'pipe' });
      const [out, err] = await Promise.all([new Response(run.stdout).text(), new Response(run.stderr).text()]), code = await run.exited;
      const line = out.split('\n').find(text => text.startsWith('=='))?.slice(3) ?? err.trim().split('\n').at(-1) ?? '';
      if (code === 0) missed++;
      console.log(`${code === 0 ? 'MISSED' : code === 1 && out.includes('==') ? 'caught' : 'BROKEN'}  ${name}  ${code ? line.slice(0, 150) : ''}`);
    }
  }));
  console.log(`${missed} missed`);
}
