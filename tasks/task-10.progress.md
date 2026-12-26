# Task 10 progress (OS-1, design tasks/bugs/W5.md)
## Plan
1. src/backend/memory-script.ts (FIND, keepMemoryScript)
2. user-session.ts: guardMemory, startAgain, read, settingsPatch ignores memoryScript; backend.ts intercept
3. spindle.json + drawer.ts words
4. move repro to tests/engine/memory.test.ts, add cases
5. lab check (task10, 7894/7895), check.sh, check-scope, commit, report
## Done
1-4 built; tests/engine/memory.test.ts pass; lab check passed (one row, memory only, off stays off after restart)
## Next
full check.sh, check-scope, commit, report
