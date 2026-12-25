import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const cacheEntries = new Map();
const pendingTasks = [];
const upstreamUrls = [];

globalThis.caches = {
  default: {
    async match(request) {
      const response = cacheEntries.get(request.url);
      return response ? response.clone() : undefined;
    },
    async put(request, response) {
      cacheEntries.set(request.url, response.clone());
    },
  },
};

globalThis.fetch = async (url) => {
  upstreamUrls.push(String(url));
  return new Response(JSON.stringify([{
    "odpt:trainNumber": "1001A",
    "odpt:operator": "odpt.Operator:Keikyu",
    "odpt:trainTypeTitle": { en: "keikyu-secret", unexpected: "private" },
    "acl:consumerKey": "keikyu-secret",
  }]), {
    status: 200,
    headers: {
      "Content-Type": "application/json",
      "Set-Cookie": "must-not-be-forwarded=1",
    },
  });
};

const source = await readFile(new URL("../proxy/cloudflare-worker.js", import.meta.url), "utf8");
const encodedSource = Buffer.from(source, "utf8").toString("base64");
const workerModule = await import(`data:text/javascript;base64,${encodedSource}`);
const handler = workerModule.default;
const ctx = {
  waitUntil(task) {
    pendingTasks.push(task);
  },
};
const env = {
  ODPT_TOEI_CONSUMER_KEY: "toei-secret",
  ODPT_KEIKYU_CONSUMER_KEY: "keikyu-secret",
  PUBLIC_SITE_ORIGIN: "https://kmkj90cont151.github.io",
};
const requestOptions = {
  headers: { Origin: env.PUBLIC_SITE_ORIGIN },
};

const keikyuUrl = "https://example.workers.dev/api/odpt/keikyu/trains";
const first = await handler.fetch(new Request(keikyuUrl, requestOptions), env, ctx);
assert.equal(first.status, 200);
assert.equal(first.headers.get("X-Proxy-Cache"), "MISS");
assert.equal(first.headers.get("Access-Control-Allow-Origin"), env.PUBLIC_SITE_ORIGIN);
assert.equal(first.headers.get("Set-Cookie"), null);
assert.equal(first.headers.get("Cache-Control"), "no-store");
const snapshot = await first.json();
assert.equal(snapshot.status, "ok");
assert.ok(Number.isFinite(Date.parse(snapshot.fetchedAt)));
assert.doesNotMatch(JSON.stringify(snapshot), /keikyu-secret|consumerKey|unexpected/);
assert.match(upstreamUrls[0], /^https:\/\/api-challenge\.odpt\.org\/api\/v4\/odpt:Train\?/);
assert.match(upstreamUrls[0], /odpt%3Aoperator=odpt\.Operator%3AKeikyu/);
assert.match(upstreamUrls[0], /acl%3AconsumerKey=keikyu-secret/);
await Promise.all(pendingTasks.splice(0));

const second = await handler.fetch(new Request(keikyuUrl, requestOptions), env, ctx);
assert.equal(second.status, 200);
assert.equal(second.headers.get("X-Proxy-Cache"), "HIT");
assert.equal((await second.json()).fetchedAt, snapshot.fetchedAt);
assert.equal([...cacheEntries.values()][0].headers.get("Cache-Control"), "public, max-age=60");
assert.equal(upstreamUrls.length, 1);

const toeiUrl = "https://example.workers.dev/api/odpt/toei/trains";
const toei = await handler.fetch(new Request(toeiUrl, requestOptions), env, ctx);
assert.equal(toei.status, 200);
assert.match(upstreamUrls[1], /^https:\/\/api\.odpt\.org\/api\/v4\/odpt:Train\?/);
assert.match(upstreamUrls[1], /odpt%3Arailway=odpt\.Railway%3AToei\.Asakusa/);
assert.match(upstreamUrls[1], /acl%3AconsumerKey=toei-secret/);

const missingSecret = await handler.fetch(new Request(keikyuUrl), {}, ctx);
assert.equal(missingSecret.status, 503);

const oldKeikyuTarget = encodeURIComponent("https://app-kq.net/api/train");
const forbidden = await handler.fetch(
  new Request(`https://example.workers.dev/?url=${oldKeikyuTarget}`),
  env,
  ctx,
);
assert.equal(forbidden.status, 400);
assert.equal(upstreamUrls.length, 2);

const disallowedOrigin = await handler.fetch(new Request(keikyuUrl, {
  headers: { Origin: "https://other.example" },
}), env, ctx);
assert.equal(disallowedOrigin.headers.get("Access-Control-Allow-Origin"), null);

await Promise.all(pendingTasks.splice(0));
cacheEntries.clear();
globalThis.fetch = async () => new Response("keikyu-secret", { status: 403 });
const failure = await handler.fetch(new Request(keikyuUrl, requestOptions), env, ctx);
assert.equal(failure.status, 502);
const body = await failure.json();
assert.equal(body.httpStatus, 403);
assert.doesNotMatch(JSON.stringify(body), /keikyu-secret/);
assert.equal(pendingTasks.length, 0);

console.log("worker ODPT routing and cache verification passed");
