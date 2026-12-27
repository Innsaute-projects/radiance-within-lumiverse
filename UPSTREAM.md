# Upstream snapshot

`upstream/` is a verbatim copy of [RadianceWithin](https://github.com/stalinjozef346-cmyk/RadianceWithin)
at commit `976a8d9fb1f40eb1de7464aec5efadc0bfc5fd53` (version 0.6.17, 2026-12-27), without its `.gitattributes` and `.gitignore`.

Never edit a file in there. Where the port needs different behaviour it either supplies a different host object
(`src/compat`), replaces the module with one of its own, or patches the text at build time (`scripts/patches.ts`),
where each patch must match exactly once or the build fails. To update: replace the folder with a newer copy,
change the commit above, run `scripts/check.sh`, and look at any patch that stopped matching.
