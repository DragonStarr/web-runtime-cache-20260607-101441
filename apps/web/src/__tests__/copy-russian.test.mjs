import assert from "node:assert";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");

const userFacingFiles = [
  "src/components/screens/Matches.jsx",
  "src/components/screens/Paywall.jsx",
  "src/components/screens/Settings.jsx",
  "src/components/screens/Feed.jsx",
  "src/lib/nudges.js",
];

const forbidden = [
  /Это мэтч/i,
  /Пока нет взаимных лайков/i,
  /Кто меня лайкнул/i,
  /лайкнул\(а\)/i,
  /лайкнули/i,
  /Лайкай/i,
  /лента лайков/i,
];

for (const rel of userFacingFiles) {
  const text = fs.readFileSync(path.join(root, rel), "utf8");
  for (const pattern of forbidden) {
    assert.doesNotMatch(text, pattern, `${rel} contains forbidden user-facing copy ${pattern}`);
  }
}

console.log("copy-russian.test.mjs: visible Russian copy is clean");
