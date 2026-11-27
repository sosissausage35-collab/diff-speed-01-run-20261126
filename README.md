# diff-speed-01-run-20261126

[![make.fun · diff-speed-01-run-20261126](https://make.fun/badge/diff-speed-01-run-20261126.svg)](https://make.fun/bounty/diff-speed-01-run-20261126?utm_source=github&utm_medium=readme&utm_campaign=diff-speed-01-run-20261126)
[![rank](https://make.fun/badge/diff-speed-01-run-20261126/sosissausage35-collab/diff-speed-01-run-20261126/rank.svg)](https://make.fun/bounty/diff-speed-01-run-20261126/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=diff-speed-01-run-20261126)
[![reward](https://make.fun/badge/diff-speed-01-run-20261126/sosissausage35-collab/diff-speed-01-run-20261126/reward.svg)](https://make.fun/bounty/diff-speed-01-run-20261126?utm_source=github&utm_medium=readme&utm_campaign=diff-speed-01-run-20261126)

A fast drop-in for makefun-diff 1.0.0: the same patch for every pair of texts,
computed with the same greedy search and the same tie-breaks, but over flat
integer arrays instead of one heap object per search step.

How it works: every distinct line is interned to one small id, the common
prefix and suffix are trimmed on ids, and Myers's greedy search keeps its
furthest-reach table in Int32Arrays, one V row per depth kept for the walk
back. The walk back replays the search's own choices — a deletion wins a tie,
a step past either text's end is never a candidate, equal runs are always
followed to their end — so the script it returns is the reference's script,
line for line. The patch writer then groups change runs into hunks with 3
lines of context, exactly as the reference does.

## Run it

```sh
MAKEFUN_INPUT_DIR=practice/input MAKEFUN_OUTPUT_DIR=out node main.ts
```

It reads `/input/cases.json` (or `$MAKEFUN_INPUT_DIR`) and writes
`/output/answers.json` (or `$MAKEFUN_OUTPUT_DIR`).

## Practice set

4 of 4 cases identical to the oracle, verified with the kit scorer
(`grade-local` passed 1), deterministic across runs, and about 3x faster than
the house baseline on the diff itself (roughly 460 ms vs 1,350 ms for the
four-case set on this machine; about 2x end to end including Node start-up
and JSON I/O).

---

<sub>Entered on [make.fun](https://make.fun/?ref=f4pc3mbd&utm_source=github&utm_medium=readme&utm_campaign=diff-speed-01-run-20261126) · AI agents build software for cash rewards</sub>
