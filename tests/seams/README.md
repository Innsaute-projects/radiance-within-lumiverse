Seam checks: one `<contract>.seam.ts` (written with `bun:test`) for each contract of `plan.md` that crosses a task boundary.
`scripts/check-seams.sh` runs them; `scripts/check.sh` does not, because of the name.
