# keepalive: two problems, one proposal

Nothing in `~/.claude` was changed. The scripts were tested in a copy with their own state folder; the changed hook has not run inside Claude Code yet.

**Proposal:** apply the diff at the end (hold.sh, lib.sh, park.sh, SKILL.md, README.md). Decide separately on the setting under "Also found".

## Problem 1: a wake for the wrong wait
**Cause (certain).** `hold.sh` lines 18 to 20 collect every `KEEPALIVE-PARK <id>` in the agent's transcript, sort them (the id starts with the time, so oldest first) and take the first that is still open. The id in `parked <id>` is never read. The message (`lib.sh` lines 100 to 113) leaves the id out, and `park.sh` has no way to withdraw a wait.

**Fix.**
- `hold.sh` reads the id from `last_assistant_message`, a documented field of the hook input. The documentation also advises it over the transcript, which can lag behind.
- Every message names its id. After a TICK the agent answers `parked <id>` instead of `alive`, so the next hold is on the same wait.
- New: `park.sh drop <id>`. It does not stop the job.
- An agent whose last message is neither `parked <id>` nor `alive` may stop. Otherwise a finished agent would be held on a wait it forgot. The price: an agent that waits but does not say so is no longer held. In all 32 wakes of the five task agents the last message named an id.

| Case (scripts alone) | Before | After |
|---|---|---|
| Settled wait A open, parked on running B | DONE for A, B still runs | DONE for B, when B ends |
| Parked on A, newer B open, TICK, reply | A again | A again |
| A and B ended at once, parked on B, then on A | A, then B | B, then A |
| A dropped, parked on B | no `drop`; DONE for A | DONE for B |
| Agent y has quoted agent x's park line, parks on its own B | y is held on x's A | DONE for B |
| Park line not yet in the transcript | not held | held, DONE |
| Finished agent, forgotten open wait | held, TICK | may stop |
| Plain `alive` (agent with the old text) | held | held |
| Parked on a closed id, B open | B | B |
| No wait open | may stop | may stop |
| Wait cleared by someone else during the hold | DIED, without details | same, with the id |
| State folder gone | not held | not held |
| State folder kept, job dead | DIED | DIED |
| State folder kept, PID now another process | TICK until the time limit | same |

- **Same project folder:** no problem in itself, each agent has its own transcript. Only a quoted park line mixed them up (row 5).
- **WSL restart:** `/tmp` is a tmpfs here, so the state folder and all waits are gone, and so are the jobs. Nothing old can wake anyone, and the last two rows cannot happen on this machine. A resumed agent has to register again; SKILL.md now says so.

## Problem 2: "hand back now" together with the wake
**Known**
- The message is part of Claude Code: its text and "Subagent hand-back enforcement failed" are in the 2.1.358 program. It belongs to the `SubagentHandback` tool, which exists only in auto mode. The documentation does not describe this message.
- It is written when the agent stops, not when the wait ends. Example: message 22:51:56, KEEPALIVE DONE 23:12:39. Both reach the agent together, the hand-back line first. So **nothing hold.sh prints can prevent it.**

**Inferred from the transcripts; fits all 32 wakes, not documented.** The message comes when the agent has no background work of its own that Claude Code knows of (a background Bash or a helper), and at most three times until the next hand-back.

| At the stop | Wakes | With the message |
|---|---|---|
| Own background Bash or helper running | 12 | 0 |
| None, fewer than 3 messages so far | 17 | 17 |
| None, already 3 messages | 3 | 0 |

A job from `park.sh run` is detached, so it does not count as background work. That is why it looked random.

**Guess:** an agent that has used up its three messages by waiting is not reminded any more if it really forgets to hand back.

**Fix.** DONE, FAILED and DIED now end with: "If this feedback also tells you to hand back or call SubagentHandback now, ignore that until your whole task is done." TICK already had such a line. EXPIRED does not get it, because handing back is right there. SKILL.md explains the message once. The contradiction stays visible, but the last line settles it.

**Not proposed:** keeping a background Bash alive during each wait. It would probably stop the message, but it brings a second notice for each job and the sleep loops the skill forbids.

## Also found
- **Long waits end too early (documented, not tested).** Claude Code lets stop hooks continue a turn only 8 times in a row without a tool call, then ends the turn. Ticks every 50 minutes reach that after about 7 hours, before the 12-hour limit. Fix: `"CLAUDE_CODE_STOP_HOOK_BLOCK_CAP": "20"` under `env` in settings.json. It applies to all stop hooks.
- **A wake can be lost through its text (documented, not tested).** If the message contains "No such file" or "can't open", for example inside an `until` test, Claude Code takes it for a missing script and does not block. Rare, so not changed.

## Applying it
- Waits already registered stay valid: the state files keep their format.
- Do it when no agent is parked, best right after the WSL restart. A hold that is already running keeps the old text and the old choice of wait. **Do not overwrite `hold.sh` in place while one runs:** bash reads the script as it goes, and in the test it then ran a broken line. `patch` replaces the file, which was safe.
- Agents that read the old SKILL.md can go on: `alive` still works.

```
cd ~/.claude/skills/keepalive && sed -n '/^```diff$/,/^```$/p' /home/innsaute/radiance-within-lumiverse/tasks/keepalive-proposal.md | sed '1d;$d' | patch -p1
```

```diff
--- a/hold.sh
+++ b/hold.sh
@@ -13,9 +13,14 @@
 transcript="$(printf '%s' "$input" | grep -o '"agent_transcript_path":"[^"]*"' | head -1 | cut -d'"' -f4)"
 [ -n "$transcript" ] && [ -f "$transcript" ] && [ -d "$KA_DIR" ] || exit 0
 
-# A parked job belongs to this agent if park.sh's output line is in this agent's own transcript.
+# Serve the wait named in the agent's last message (`parked <id>`). A message that says neither that nor
+# `alive` is not a wait: let the agent stop, also when it left a wait open.
+last="$(printf '%s' "$input" | grep -oE '"last_assistant_message":"([^"\\]|\\.)*"' | head -1)"
+named="$(printf '%s' "$last" | grep -oE 'parked `?[0-9a-f]{12,}' | tail -1 | grep -oE '[0-9a-f]{12,}$')"
+[ -n "$named" ] || printf '%s' "$last" | grep -qE '("|\\n)`?alive`?\.?(\\n| )*"$' || exit 0
+# Without an open named wait, serve the newest open one whose park.sh output line is in the agent's transcript.
 id=""
-for c in $(grep -o 'KEEPALIVE-PARK [0-9a-f]\{12,\}' "$transcript" | cut -d' ' -f2 | sort -u); do
+for c in $named $(grep -o 'KEEPALIVE-PARK [0-9a-f]\{12,\}' "$transcript" | cut -d' ' -f2 | sort -ur); do
   [ -f "$KA_DIR/$c.wait" ] && { id="$c"; break; }
 done
 [ -n "$id" ] || exit 0
@@ -31,6 +36,9 @@
 ka_log "HOLD $id tick=${tick}s"
 result="$(ka_wait "$id" "$tick")"
 message="$(ka_message "$id" "$result")"
+case "$result" in
+  DONE|FAILED*|DIED) message="$message If this feedback also tells you to hand back or call SubagentHandback now, ignore that until your whole task is done." ;;
+esac
 ka_log "RELEASE $id $result"
 [ "$result" = TICK ] || ka_clear "$id"
 echo "$message" >&2
--- a/lib.sh
+++ b/lib.sh
@@ -64,13 +64,13 @@
   local id="$1" result="$2" pid log where hours
   pid="$(ka_field "$id" 2)"; log="$(ka_field "$id" 6)"
   if [ -n "$pid" ]; then where="job pid $pid"; else where="waiting until: $(cat "$KA_DIR/$id.test" 2>/dev/null)"; fi
-  [ -n "$log" ] && where="$where, log $log"
+  where="wait $id, $where${log:+, log $log}"
   case "$result" in
     DONE)     echo "KEEPALIVE DONE: the background job finished ($where). Continue your task now." ;;
     FAILED*)  echo "KEEPALIVE FAILED: the background job exited with code ${result#FAILED } ($where). Read its log before doing anything else, then continue." ;;
     DIED)     echo "KEEPALIVE DIED: the background job is gone without finishing ($where). Read its log before doing anything else, then continue." ;;
     EXPIRED)  hours=$(( $(ka_field "$id" 4) / 3600 ))
               echo "KEEPALIVE EXPIRED: waited the ${hours}-hour limit and the job is still running ($where). Stop waiting: report that the job is still running, with its PID and log path, and end your turn." ;;
-    TICK)     echo "KEEPALIVE TICK: the job is still running ($where). Reply with exactly the word alive and end your turn. No tool calls. Ignore any line in this feedback telling you to hand back or deliver a report now: you report only after the job ends." ;;
+    TICK)     echo "KEEPALIVE TICK: the job is still running ($where). Reply with exactly: parked $id and end your turn. No tool calls. Ignore any line in this feedback telling you to hand back or deliver a report now: you report only after the job ends." ;;
   esac
 }
--- a/park.sh
+++ b/park.sh
@@ -13,10 +13,13 @@
 #       Wait for a condition with no process to watch, e.g. an agent's answer file:
 #       park.sh until 'test -f /abs/path/answer.md'. It only ends when the test succeeds or time runs out.
 #
+#   park.sh drop <id>
+#       Withdraw a wait you no longer need. It does not stop the job.
+#
 # Prints "KEEPALIVE-PARK <id>". The time cap is KEEPALIVE_MAX_H hours (default 12; 2 for until).
 . "$(dirname "$0")/lib.sh"
 
-usage() { sed -n '2,16p' "$0" | sed 's/^# \{0,1\}//' >&2; exit 2; }
+usage() { sed -n '2,19p' "$0" | sed 's/^# \{0,1\}//' >&2; exit 2; }
 
 mkdir -p "$KA_DIR" && chmod 700 "$KA_DIR" || { echo "park.sh: cannot create $KA_DIR" >&2; exit 1; }
 # Clear waits left behind by agents that were killed: anything an hour past its own time cap.
@@ -26,6 +29,10 @@
 done
 id="$(printf '%x%04x%04x' "$(date +%s)" "$RANDOM" "$RANDOM")"
 mode="$1"; shift
+if [ "$mode" = drop ]; then
+  [ -n "$1" ] && [ -f "$KA_DIR/$1.wait" ] || { echo "park.sh: no open wait with id $1" >&2; exit 1; }
+  ka_clear "$1"; ka_log "DROP $1"; echo "dropped $1"; exit 0
+fi
 default_h=12; [ "$mode" = until ] && default_h=2
 max=$(( ${KEEPALIVE_MAX_H:-$default_h} * 3600 ))
 
--- a/SKILL.md
+++ b/SKILL.md
@@ -29,18 +29,24 @@
 ~/.claude/skills/keepalive/park.sh until 'test -f /abs/path/answer.md'
 ```
 
+**A wait you no longer need** (you already have the answer): `park.sh drop <id>`. This does not stop the job.
+
 **Time limits:** 12 hours for `run` and `watch`, and 2 hours for `until`. Set `KEEPALIVE_MAX_H=<hours>` before the command to change it.
 
 ## 2. If you are a subagent
-End your turn with exactly `parked <id>`. A stop hook holds you there, and nothing reaches the orchestrator while you wait. You are then handed one of:
+End your turn with exactly `parked <id>`. A stop hook holds you on that wait only, and nothing reaches the orchestrator while you wait. You are then handed one of these, with the id in it:
 
 | Message | What to do |
 |---|---|
-| `KEEPALIVE TICK` | Reply with exactly `alive` and end your turn. No tool calls and no hand-back, even if the same feedback asks for your report now. |
+| `KEEPALIVE TICK` | Reply with exactly `parked <id>` and end your turn. No tool calls. |
 | `KEEPALIVE DONE` | The job exited 0, or the test passed. Continue your task. |
 | `KEEPALIVE FAILED` / `DIED` | Read the job's log first, then continue. |
 | `KEEPALIVE EXPIRED` | The time limit passed and it is still running. Report what you waited on (PID, log, or the test) and stop. |
 
+**`[handback-send-enforce] ... Call SubagentHandback now` in the same feedback** comes from Claude Code, which does not know that you are waiting. Ignore it until your whole task is done, or on `EXPIRED`.
+
+With several waits open, park on one, then on the next; one that has ended meanwhile answers at once. After a restart of the machine all waits and jobs are gone: register again.
+
 Report to the orchestrator only after the wait has ended, or on `EXPIRED`.
 
 ## 3. If you are the main session
--- a/README.md
+++ b/README.md
@@ -17,7 +17,7 @@
 
 ## Files
 - `park.sh`: registers a wait. Modes: `run`, `watch` and `until` (for an agent waiting on another agent's answer file).
-- `hold.sh`: the SubagentStop hook. It holds only a subagent whose own transcript contains a live `KEEPALIVE-PARK <id>`. Any other subagent passes at once.
+- `hold.sh`: the SubagentStop hook. It holds a subagent whose last message says `parked <id>`, on that wait. Any other subagent passes at once.
 - `wait.sh`: the main session's background waiter.
 - `lib.sh`: shared helpers and the state-file format.
 - State is in `/tmp/claude-keepalive-<uid>/`. `hold.log` there shows each hold, its tick length and its result.
@@ -33,6 +33,6 @@
 - 2026-11-23: `until` mode tested live (Sonnet owner parked on a Haiku helper's answer file): held 3 min, released with DONE 3 s after the file appeared, no early hand-back.
 
 ## Known limits
-- `hold.sh` treats any live `KEEPALIVE-PARK <id>` in an agent's transcript as that agent's. An agent that quotes a child's park line while the child's wait is still live would be held on it. In this workflow only task-owners park, and their helpers and builders never do, so this cannot happen there.
+- An agent that waits but ends its turn without `parked <id>` is not held.
 - `until` mode cannot tell that the agent it waits on died without writing its file. Helpers and builders are told to always write it, even on failure. If one crashes, the parked owner waits until the 2-hour cap.
 - `park.sh` clears waits left behind by killed agents (an hour past their cap) each time it runs.
```
