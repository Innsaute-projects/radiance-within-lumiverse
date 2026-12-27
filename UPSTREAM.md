# Upstream snapshot

`upstream/` is a verbatim copy of [RadianceWithin](https://github.com/stalinjozef346-cmyk/RadianceWithin)
at commit `a1555ce7ec15b6f49783b7e2a9d588996413d4df` (version 0.6.16, 2026-12-26), without its `.gitattributes` and `.gitignore`.

Never edit a file in there. Where the port needs different behaviour it either supplies a different host object
(`src/compat`), replaces the module with one of its own, or patches the text at build time (`scripts/patches.ts`),
where each patch must match exactly once or the build fails. To update: replace the folder with a newer copy,
change the commit above, run `scripts/check.sh`, and look at any patch that stopped matching.
