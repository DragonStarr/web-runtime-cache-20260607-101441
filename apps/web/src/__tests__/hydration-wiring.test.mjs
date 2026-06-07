import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const root = readFileSync(new URL("../app/root.tsx", import.meta.url), "utf8");
const page = readFileSync(new URL("../app/page.jsx", import.meta.url), "utf8");
const ryadomApp = readFileSync(
  new URL("../components/RyadomApp.jsx", import.meta.url),
  "utf8",
);
const routerConfig = readFileSync(
  new URL("../../react-router.config.ts", import.meta.url),
  "utf8",
);
const serverEntry = readFileSync(
  new URL("../app/entry.server.tsx", import.meta.url),
  "utf8",
);
const clientEntry = readFileSync(
  new URL("../app/entry.client.tsx", import.meta.url),
  "utf8",
);

test("SPA fallback and client first screen share the same application frame", () => {
  assert.match(routerConfig, /ssr:\s*false/);
  assert.match(root, /import '\.\/global\.css'/);
  assert.doesNotMatch(root, /globalStylesHref/);
  assert.match(root, /<AppFrame>\s*<Splash \/>/);
  assert.match(root, /isMounted \? \(\s*<Outlet \/>/);
  assert.match(page, /export \{ default \} from "\.\.\/components\/RyadomApp"/);
  assert.match(ryadomApp, /return <AppFrame>\{content\}<\/AppFrame>/);
});

test("server entry waits for a Suspense-ready SPA shell stream", () => {
  assert.match(serverEntry, /renderToReadableStream/);
  assert.match(serverEntry, /await stream\.allReady/);
  assert.match(serverEntry, /new Response\(stream/);
  assert.doesNotMatch(serverEntry, /Buffer\.concat/);
  assert.doesNotMatch(serverEntry, /renderToPipeableStream/);
  assert.doesNotMatch(serverEntry, /renderToString/);
});

test("client entry mounts the SPA shell and keeps React Router HMR quiet", () => {
  assert.match(clientEntry, /createRoot/);
  assert.match(clientEntry, /document\.body\.replaceChildren\(root\)/);
  assert.match(clientEntry, /<RyadomApp \/>/);
  assert.match(clientEntry, /__reactRouterDataRouter/);
  assert.match(clientEntry, /createRoutesForHMR/);
  assert.doesNotMatch(clientEntry, /hydrateRoot/);
});
