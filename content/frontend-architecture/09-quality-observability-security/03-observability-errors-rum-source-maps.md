---
title: Observability for front ends
description: Capturing errors (onerror, unhandledrejection, error boundaries, "Script error."), grouping and releases, uploading source maps in CI, decoding source-map VLQ mappings, RUM and tracing correlation, sampling and privacy.
minutes: 18
objectives:
  - Capture every class of front-end error and attach release, route and MFE context
  - Upload hidden source maps in CI and explain how a minified stack frame is mapped back
  - Decode Base64 VLQ source-map mappings
  - Correlate front-end telemetry with back-end traces while respecting privacy
---

## Explain it like I'm 10

Observability means being able to see what is going wrong for real users: errors, slowness and their causes. For front ends that includes catching errors in the browser and turning confusing built code back into readable source lines.

**Picture it:** a teacher collects notes from pupils saying "I got stuck on question 4". But the notes are written in shorthand. A source map is the key that turns "q4 l1 c3092" back into "Chapter 2, line 17". Grouping notes with the same problem shows which question most pupils struggle with.

**Tiny example:** an error "Cannot read properties of undefined" at `main.js:1:3092`. With the source map uploaded for release 1.4.2, the tracker shows `Cart.tsx line 17`. Errors from scripts on other domains show only "Script error." unless loaded with the right cross-origin settings.

**Words to know:**
- **Observability**: understanding a system from its outputs.
- **window.onerror / unhandledrejection**: browser events for errors and failed promises.
- **Error boundary**: a React component catching render errors.
- **Grouping**: combining identical errors into one issue.
- **Release**: the version tag attached to errors.
- **VLQ**: the compact number encoding in source maps.
- **Sampling**: collecting only some events to save cost.
- **PII**: personal information that must not be sent.

## Capturing errors

| Source | Hook |
|---|---|
| Uncaught exceptions | `window.addEventListener("error", e => ...)` (also resource load errors with `capture: true`) |
| Rejected promises | `window.addEventListener("unhandledrejection", e => ...)` |
| React render errors | error boundaries (`componentDidCatch`, or React 19 `createRoot(el, { onCaughtError, onUncaughtError })`) |
| Chunk/remote load failures | `ChunkLoadError` / `ScriptExternalLoadError`, Module Federation runtime `errorLoadRemote` hook |
| Network failures | fetch wrappers recording status, URL template, duration |
| Console errors, CSP violations | `securitypolicyviolation` event, `report-to` endpoint |

**"Script error." with no details** means the error came from a script served from another origin without CORS. Fix: `<script src="https://cdn..." crossorigin="anonymous">` and the CDN responds with `Access-Control-Allow-Origin`. Webpack's `output.crossOriginLoading: "anonymous"` does this for lazy chunks.

Error trackers (Sentry, Datadog, Bugsnag, Rollbar) add: grouping by fingerprint (normalised stack), breadcrumbs (clicks, navigations, requests before the error), release and environment tags, user/session context, and alerting on new or regressed issues per release.

Context worth attaching on a platform: `release` (git SHA), `environment`, route template, MFE name and version (so the right team gets paged), feature flags, browser and device. Route alerts by MFE ownership.

## Source maps in CI

```bash
# build with hidden-source-map, so no sourceMappingURL comment ships to users
npm run build
# Sentry CLI: inject debug IDs into bundles and maps, then upload under the release
npx @sentry/cli sourcemaps inject ./dist
npx @sentry/cli sourcemaps upload --release "$GIT_SHA" ./dist
# do not deploy the .map files publicly
find dist -name "*.map" -delete
```

Sentry's **debug IDs** embed a unique id in each bundle and its map, so matching no longer depends on exact URLs or release names. Bundler plugins (`@sentry/webpack-plugin`, `@sentry/vite-plugin`) do inject + upload + delete in one step. In a Tekton or Harness pipeline this is a step after the build and before the deploy, with the auth token from a secret.

## How a frame is mapped back

A source map (v3):

```json
{ "version": 3, "file": "main.3f9a.js", "sources": ["src/cart.ts"], "names": ["total", "items"],
  "mappings": "AAAA,SAASA;AACT", "sourcesContent": ["..."] }
```

`mappings` is lines separated by `;`, segments by `,`. Each segment is 1, 4 or 5 **Base64 VLQ** numbers: generated column, source index, original line, original column, name index. All but the generated column are **relative to the previous segment** (the generated column resets each line). VLQ: each Base64 digit carries 5 data bits plus a continuation bit (32); the lowest bit of the first digit is the sign.

```js run
const B64 = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
function encodeVLQ(n) {
  let v = n < 0 ? (-n << 1) | 1 : n << 1, out = "";
  do { let digit = v & 31; v >>>= 5; if (v) digit |= 32; out += B64[digit]; } while (v);
  return out;
}
function decodeSegment(seg) {
  const nums = []; let value = 0, shift = 0;
  for (const ch of seg) {
    const d = B64.indexOf(ch);
    value += (d & 31) << shift;
    if (d & 32) { shift += 5; continue; }
    nums.push(value & 1 ? -(value >>> 1) : value >>> 1);
    value = 0; shift = 0;
  }
  return nums;
}
// Build a map for a 2-line minified file from absolute positions, then decode it back.
const absolute = [   // [genLine, genCol, srcIdx, origLine, origCol, nameIdx?]
  [0, 0, 0, 0, 0], [0, 9, 0, 0, 9, 0], [0, 15, 0, 3, 2, 1],
  [1, 0, 0, 10, 0], [1, 7, 0, 12, 4, 0],
];
let prev = [0, 0, 0, 0, 0], lines = [];
for (const [gl, gc, s, ol, oc, name] of absolute) {
  if (!lines[gl]) { lines[gl] = []; prev[0] = 0; }
  const fields = [gc - prev[0], s - prev[1], ol - prev[2], oc - prev[3]];
  if (name !== undefined) fields.push(name - prev[4]);
  lines[gl].push(fields.map(encodeVLQ).join(""));
  prev = [gc, s, ol, oc, name ?? prev[4]];
}
const mappings = lines.map(l => l.join(",")).join(";");
console.log("mappings:", mappings);

function lookup(mappings, sources, names, genLine, genCol) {
  let st = [0, 0, 0, 0, 0], best = null;
  mappings.split(";").forEach((line, li) => {
    st[0] = 0;
    for (const seg of line.split(",").filter(Boolean)) {
      const d = decodeSegment(seg);
      st = st.map((v, i) => v + (d[i] ?? 0));
      if (li === genLine && st[0] <= genCol) best = { source: sources[st[1]], line: st[2] + 1, column: st[3], name: d.length === 5 ? names[st[4]] : undefined };
    }
  });
  return best;
}
// an error at main.js:1:17 (0-based line 0, column 17) maps back:
console.log(lookup(mappings, ["src/cart.ts"], ["total", "items"], 0, 17));
console.log(lookup(mappings, ["src/cart.ts"], ["total", "items"], 1, 8));
```

```js exercise id=vlq
// Implement decodeVLQ(segment) returning the list of integers in a segment (see the format above).
// Base64 alphabet is provided.
const B64 = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
function decodeVLQ(segment) {
  // TODO
  return [];
}
console.log(JSON.stringify(decodeVLQ("AAAA")));
console.log(JSON.stringify(decodeVLQ("gB")));
console.log(JSON.stringify(decodeVLQ("2HjBC")));
console.log(JSON.stringify(decodeVLQ("SAASA")));
```

```text expect id=vlq
[0,0,0,0]
[16]
[123,-17,1]
[9,0,0,9,0]
```

```js solution id=vlq
const B64 = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
function decodeVLQ(segment) {
  const out = []; let value = 0, shift = 0;
  for (const ch of segment) {
    const d = B64.indexOf(ch);
    value += (d & 31) << shift;
    if (d & 32) { shift += 5; continue; }
    out.push(value & 1 ? -(value >>> 1) : value >>> 1);
    value = 0; shift = 0;
  }
  return out;
}
console.log(JSON.stringify(decodeVLQ("AAAA")));
console.log(JSON.stringify(decodeVLQ("gB")));
console.log(JSON.stringify(decodeVLQ("2HjBC")));
console.log(JSON.stringify(decodeVLQ("SAASA")));
```

## RUM, tracing and privacy

- **One session id** across errors, Web Vitals beacons and custom events, so a support ticket can be replayed end to end (session replay tools add DOM recordings: mask inputs by default).
- **Trace propagation**: the browser starts an OpenTelemetry span for a fetch and sends the W3C `traceparent` header to your own APIs (configure CORS to allow it, and never to third parties), linking a slow interaction to the back-end trace.
- **Sampling**: errors at 100 percent with rate limits per issue, performance traces and replays sampled (for example 10 percent, 100 percent on error).
- **Privacy**: no PII in URLs or event payloads, route templates instead of raw paths, scrub tokens from breadcrumbs, respect consent, and set data retention.
- **Dashboards per MFE/team**: error rate, crash-free sessions, CWV p75, remote load failures, by release, with deploy markers.

## Interview check

**Q: Your error tracker shows "Script error." with no stack. Why and how do you fix it?**
> The script is cross-origin and was loaded without CORS, so the browser hides details. Add `crossorigin="anonymous"` to the script tags (webpack `crossOriginLoading`) and serve the files with `Access-Control-Allow-Origin` from the CDN.

**Q: How do you get readable production stack traces without publishing source?**
> Build with hidden source maps, upload them to the error tracker in CI tied to the release or debug IDs, and delete the `.map` files from the deployed artifact. The tracker symbolicates server-side.

**Q: How are source map mappings encoded?**
> Lines separated by semicolons, segments by commas; each segment holds Base64 VLQ numbers for generated column, source index, original line, original column and optionally name index, all relative to the previous segment except the generated column, which resets per line.

**Q: How do you route front-end errors to the right team in an MFE platform?**
> Tag every event with the MFE name and version (from the bundle or Module Federation runtime), use separate projects or ownership rules by tag and stack path, and alert per team on new or regressed issues after their releases.

**Q: How would you correlate a slow button click with the back end?**
> Instrument the interaction and its fetches with OpenTelemetry in the browser, propagate `traceparent` to first-party APIs, attach the INP attribution and session id, and view the joined trace in the APM tool.
