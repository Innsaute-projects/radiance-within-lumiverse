# Upstream snapshot

`upstream/` is a verbatim copy of [RadianceWithin](https://github.com/stalinjozef346-cmyk/RadianceWithin)
at commit `cccee15c0c8caecc2778da291bdedeffba1ca7c3` (version 0.6.20, 2026-12-28), without its `.gitattributes` and `.gitignore`.

Never edit a file in there. Where the port needs different behaviour it either supplies a different host object
(`src/compat`), replaces the module with one of its own, or patches the text at build time (`scripts/patches.ts`),
where each patch must match exactly once or the build fails. To update: replace the folder with a newer copy,
change the commit above, run `scripts/check.sh`, and look at any patch that stopped matching.
