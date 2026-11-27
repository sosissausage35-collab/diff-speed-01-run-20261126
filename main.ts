// main.ts — the program the harness runs.
//
// It reads every case from /input/cases.json, answers each one alone with
// run() from solve.js, and writes /output/answers.json: one answer per case,
// in the cases' order. Outside a container MAKEFUN_INPUT_DIR and
// MAKEFUN_OUTPUT_DIR stand in for /input and /output. Runs on Node 22.18 or
// later, which runs TypeScript as it is (the grader runs Node 22.23.4).

import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { setFlagsFromString } from 'node:v8';

// V8's incremental marking off, set before solve.js is imported so all of its
// work runs under it (the rules allow an entry to tune V8's flags this way).
setFlagsFromString('--no-incremental-marking');

/** solve.js, imported by its URL and typed by its contract. */
const { run } = (await import(new URL('./solve.js', import.meta.url).href)) as {
  run: (input: unknown) => unknown;
};

/** The cases file: a JSON array of { id, input }, in order. */
function readCases(dir: string): { id: string; input: unknown }[] {
  return JSON.parse(readFileSync(join(dir, 'cases.json'), 'utf8')) as {
    id: string;
    input: unknown;
  }[];
}

/** Write the answers file: a JSON array, one answer per case, in order. */
function writeAnswers(dir: string, answers: unknown[]): void {
  writeFileSync(join(dir, 'answers.json'), JSON.stringify(answers));
}

const INPUT_DIR = process.env.MAKEFUN_INPUT_DIR ?? '/input';
const OUTPUT_DIR = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

const cases = readCases(INPUT_DIR);
const answers = new Array<unknown>(cases.length);
let at = 0;
for (const c of cases) answers[at++] = run(c.input);
writeAnswers(OUTPUT_DIR, answers);
