import { spawnSync } from 'node:child_process';
import { readdirSync, statSync } from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const roots = ['__tests__', path.join('src', '__tests__')];

function collectTests(dir) {
  const abs = path.join(root, dir);
  const out = [];

  for (const entry of readdirSync(abs)) {
    const full = path.join(abs, entry);
    const rel = path.relative(root, full);
    const stat = statSync(full);
    if (stat.isDirectory()) out.push(...collectTests(rel));
    if (stat.isFile() && /\.test\.mjs$/.test(entry)) out.push(rel);
  }

  return out;
}

const tests = roots.flatMap(collectTests).sort();
let failed = 0;

for (const file of tests) {
  console.log(`\n--- ${file} ---`);
  const result = spawnSync(process.execPath, [file], {
    cwd: root,
    env: { ...process.env, NODE_ENV: 'test' },
    stdio: 'inherit',
  });

  if (result.status !== 0) failed += 1;
}

console.log(`\n==== TEST FILES: ${tests.length - failed} passed, ${failed} failed ====\n`);
process.exit(failed === 0 ? 0 : 1);
