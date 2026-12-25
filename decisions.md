# Decisions

2026-12-25  D-1: move the port to the original 0.6.3 (`e3a7e4d`) and stay there, even if a newer version appears (user)
2026-12-25  D-2: no backups and no tests of migrating real stories: nothing is saved with this port yet (user)
2026-12-25  D-3: bugs the original has too are only noted for a bug report, with a way to reproduce them; no tests (user)
2026-12-25  D-4: cover the untested items of docs/NEXT.md: groups, two accounts, Firefox, WebKit; the user tries a real phone (user)
2026-12-25  D-5: after the update, review the port for bugs it brought in, needless complexity, and differences that could follow the original more closely, listed in CHANGES.md or not. The user picks what is fixed (user)
2026-12-25  D-6: work is committed straight to `main`, without asking each time; nothing is pushed (user)
2026-12-25  D-7: Dev mode, `[[tags]]` presets, Megumin's reply cards and importing SillyTavern stories stay out (no objection)
2026-12-25  D-8: Radiant Rays V3.4 ships, Holo Alpha 1 stays the default; the port becomes 0.2.0 (no objection)
2026-12-25  D-9: the drawer tab that does not open at the first click is Lumiverse's bug; the test stays as a known failure (user)
2026-12-25  D-10: prompts, saved fields and presets were pinned again at 0.6.3; what changed there is the original's own (follows D-1)
2026-12-25  D-11: optional fields `rw:generating.writing` and `Snapshot.running`, so that a page knows which message is being written (orchestrator, an addition; contract v2)
2026-12-25  D-12: optional field `ChatContext.presetBound`, so that a page can say that a bound preset goes first (orchestrator, an addition; contract v3)
