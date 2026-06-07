import { test } from "node:test";
import assert from "node:assert/strict";
import { localMediaFallbackAllowed } from "../lib/mediaUpload.js";

test("media upload: локальное превью допустимо в разработке", () => {
  assert.equal(localMediaFallbackAllowed(false), true);
});

test("media upload: временный blob запрещён в боевой сборке", () => {
  assert.equal(localMediaFallbackAllowed(true), false);
});
