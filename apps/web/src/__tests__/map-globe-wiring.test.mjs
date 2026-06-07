import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const mapScreen = readFileSync(
  new URL("../components/screens/MapScreen.jsx", import.meta.url),
  "utf8",
);
const packageJson = JSON.parse(
  readFileSync(new URL("../../package.json", import.meta.url), "utf8"),
);

test("map uses the current MapLibre globe-capable release", () => {
  assert.match(packageJson.dependencies["maplibre-gl"], /^(\^|~)?5\./);
});

test("map exposes a real globe/mercator switch", () => {
  assert.match(mapScreen, /setProjection\(\{\s*type:\s*projectionType/);
  assert.match(mapScreen, /aria-label=\{isGlobe \? "Карта города" : "3D мир"\}/);
});

test("map topic filters expose their selected state", () => {
  assert.match(mapScreen, /aria-pressed=\{on\}/);
});
