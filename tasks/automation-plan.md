# Updating the port by itself: plan (26 December 2026)

Nothing here is set up yet. Facts about the cloud are from Claude Code's documentation of 22 and 23 December 2026
(code.claude.com/docs/en/routines, /cloud-environments); what is marked *to try* is not known until the first run.

## What it would do
Once a week a cloud session starts, clones the repo and runs `scripts/upstream.sh`.
- Nothing newer: it ends at once. That costs next to nothing.
- Something newer: it follows `docs/UPDATING.md`, has the result reviewed by a second agent, pushes a branch `claude/upstream-<version>`
  and opens a pull request with the short report. **It never merges.** You read the summary, and merge or ask for changes.
- A choice for the owner (step 5): it finishes the rest and puts the question at the top of the pull request.

## What is ready
- The procedure, tried twice (0.6.4 by its author, 0.6.6 by an agent that knew nothing else), and its scripts.
- The cloud machine has Chrome where our tests look for it, 4 cores, 16 GB memory, 30 GB disk (the laptop's WSL has 8 GB).

## What has to be done first
1. **Push `main`.** The cloud sees only what is on GitHub. (Your word is needed; it also gives everyone 0.4.0.)
2. **`.claude/settings.json` in the repo** with `attribution.sessionUrl: false`, so that no commit gets a session link.
3. **The reviewer's definition in the repo** (`.claude/agents/verifier.md`, a copy of yours), as the cloud has none of your own files.
4. **An environment** at claude.ai/code: network "Limited" with package managers, plus the domains Playwright loads Firefox and WebKit from
   (`cdn.playwright.dev` and its fallbacks; *to try*), and `scripts/setup.sh` as setup script. A setup is kept only when it takes less
   than about five minutes; it loads some 900 MB (*to try*). If it is too slow: Chrome only there, Firefox and WebKit here.
5. **Protect `main` on GitHub**, so that no run can push to it, whatever it thinks.

## Steps
1. The five points above.
2. One run by hand on a branch, with a task whose answer we know: take a copy of the repo at 0.3.0 to 0.6.6 again and compare with what we
   have. It shows whether the checks pass on 4 cores (some tests hold the code to a time limit; *to try*) and what a run costs.
3. If good: the weekly task. Then look at it after its first real update.

## Costs and risks
- Runs count against your subscription like any session. Judged by 0.6.6: about 350,000 tokens for building and review. The weekly look
  without news is tiny.
- The original's code is run by the session. It is a stranger's code, as it is when you do it here. The cloud machine is thrown away afterwards
  and holds none of your files; it can only reach the domains allowed and this repo.
- Instructions hidden in the original's files could try to steer the agent. Hence: no merge, `main` protected, and you read the summary.
- Cloud scheduled tasks are a research preview and may change.

## The other way: here, without the cloud
A new session here with "Follow docs/UPDATING.md" does the same, with everything installed, and no push is needed. You only have to
start it. A middle way: the weekly cloud task only looks and tells you that there is a new version; you start the work here.
