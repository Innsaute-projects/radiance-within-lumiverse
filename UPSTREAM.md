# Upstream snapshot

`upstream/` is a verbatim copy of [RadianceWithin](https://github.com/stalinjozef346-cmyk/RadianceWithin)
at commit `1807898766edfaf05d34211cee479179078472c9` (version 0.7.1, 2026-12-31), without its `.gitattributes` and `.gitignore`.

Never edit a file in there. Where the port needs different behaviour it either supplies a different host object
(`src/compat`), replaces the module with one of its own, or patches the text at build time (`scripts/patches.ts`),
where each patch must match exactly once or the build fails. To update: replace the folder with a newer copy,
change the commit above, run `scripts/check.sh`, and look at any patch that stopped matching.
