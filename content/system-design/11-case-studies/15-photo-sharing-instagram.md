---
title: "Case study: photo sharing (Instagram-style)"
description: Upload, process, store and serve billions of photos - pre-signed direct uploads, an async media pipeline with variants, object storage and CDN delivery, sharded metadata with embedded shard ids, likes and counters, and the feed hook-up.
minutes: 20
objectives:
  - Design a direct-to-object-storage upload flow and an asynchronous media processing pipeline
  - Estimate storage and CDN egress and choose image variants and formats
  - Shard photo metadata with IDs that embed their shard, and keep counters such as likes cheap
---

## Explain it like I'm 10

This case study designs a photo sharing app like Instagram: uploading photos from shaky phone networks, making smaller versions, storing them forever, and showing them quickly anywhere in the world.

Think of a photo shop. Instead of handing your film to the front desk, you get a one-time locker code and drop it straight into the back room (a pre-signed upload). The darkroom then makes small, medium and large prints. The prints get copied to little kiosks in every town, so friends pick them up nearby. Each print has a permanent label; a new edit gets a new label rather than changing the old print.

Tiny example: one 3 MB original plus its smaller versions (about 1 MB more) is roughly 4 MB per upload. 100 million uploads a day times 4 MB is about 400 TB of new storage every day.

Words to know:
- **Object storage**: cheap, durable storage for big files, like S3.
- **Pre-signed URL**: a short-lived link that lets the phone upload straight to storage.
- **Media pipeline**: background workers that process uploads into variants.
- **Variant**: one resized or reformatted version of a photo.
- **CDN**: servers worldwide caching the photos close to viewers.
- **EXIF**: hidden photo data such as camera and location.
- **Denormalised counter**: a stored like count updated separately from the like rows.
- **Shard id in the id**: an id that also tells you which database holds the record.

## 1. Requirements

**Functional.** Upload a photo with caption, view a photo, view a user's profile grid, follow users, home feed (the news-feed case study covers fan-out), like and comment.

**Non-functional.**

- 500M DAU, 100M uploads/day, 10B photo views/day.
- Uploads must survive flaky mobile networks; a posted photo appears to followers within seconds.
- Photo views: p99 < 200 ms for the first image bytes, globally.
- Photos are durable forever (11 nines object storage); metadata highly available; likes can be eventually consistent.

## 2. Estimates

```text
uploads:   100M/day / 86,400       ~ 1.2k uploads/s avg, ~3.5k peak
storage:   original 3 MB + variants (1080, 640, 320, thumbnail as AVIF/WebP/JPEG) ~ 1 MB
           100M x 4 MB = 400 TB/day  ~ 146 PB/year  -> object storage with lifecycle tiers
views:     10B/day x 200 KB (a 1080px AVIF/WebP) = 2 PB/day egress, almost all from the CDN
metadata:  100M rows/day x 500 B = 50 GB/day  ~ 18 TB/year -> sharded
```

## 3. API

```text
POST /v1/uploads {contentType, sizeBytes, sha256}        -> 201 {uploadId, url (pre-signed PUT), expiresAt}
PUT  <pre-signed url>  (client -> object storage directly, multipart/resumable for large files)
POST /v1/posts {uploadId, caption, location?}  Idempotency-Key -> 202 {postId, status:"processing"}
GET  /v1/posts/{postId}  -> {postId, author, caption, media:{w1080, w640, w320, thumb}, likeCount}
GET  /v1/users/{id}/posts?cursor -> grid page
POST /v1/posts/{postId}/likes   DELETE /v1/posts/{postId}/likes
```

Bytes never pass through the API servers: they would be the most expensive, least scalable component in the path.

## 4. Data model

```sql
-- metadata in sharded Postgres (Instagram ran sharded PostgreSQL), shard = user_id % 2000 logical shards
posts   (post_id bigint PK, user_id, caption, media_key, width, height, created_at, status)
user_posts index: (user_id, post_id DESC)      -- profile grid, same shard as the user
likes   (post_id, user_id, created_at, PRIMARY KEY (post_id, user_id))   -- one like per user per post
like_counts (post_id PK, count)                -- denormalised, updated asynchronously
```

Object keys: `media/{post_id}/{variant}.{format}`, immutable. A new edit or filter is a new object, never an overwrite, so CDN caches can be set to `max-age=31536000, immutable`.

## 5. High-level design

```text
client --POST /uploads--> API --> pre-signed URL
client --PUT bytes------> object storage (raw bucket)  --event--> media pipeline queue
media workers: validate (type, size, malware), strip EXIF GPS, resize into variants, encode AVIF/WebP/JPEG,
               perceptual hash (dedupe, abuse matching), moderation model -> processed bucket
client --POST /posts----> post service --> metadata shard (status=processing -> ready) --outbox--> "PostCreated"
               -> feed fan-out, notifications, search indexing
viewer -> CDN (edge, then origin shield) -> processed bucket;  API returns variant URLs, client picks by size/DPR
```

## 6. Deep dive: the upload and processing pipeline

- **Pre-signed URLs** let the client upload straight to object storage with a short-lived, scoped credential; multipart or resumable protocols (S3 multipart, tus) let a phone resume after losing signal.
- The storage event (or a client `complete` call) triggers processing. The post is created immediately with `status=processing`; the author sees a local preview (optimistic UI), followers see it once `ready`.
- Processing is **idempotent per upload id**: workers can crash and retry; outputs are deterministic keys, so a retry overwrites identical objects.
- **Privacy**: strip GPS EXIF before publishing; keep originals private (only processed variants are public via the CDN).
- **Variants and formats**: generate a few fixed widths and serve modern formats (AVIF, WebP) with JPEG fallback; the client picks via `srcset`/`sizes` or the API returns the right one for the device. On-the-fly resizing at the edge (image CDN) is an alternative that trades storage for compute and cache misses.

```js run
// Client-side variant choice: smallest width that covers the rendered CSS width x device pixel ratio.
const variants = [320, 640, 1080];
function pick(cssWidth, dpr) {
  const need = cssWidth * dpr;
  return variants.find(w => w >= need) ?? variants[variants.length - 1];
}
const cases = [[375, 2], [375, 3], [150, 2], [600, 1], [1200, 2]];
for (const [w, d] of cases) console.log(`css ${w}px @${d}x -> ${pick(w, d)}w`);
// Bytes saved vs always sending 1080 (approximate sizes in KB for one photo).
const kb = { 320: 25, 640: 80, 1080: 200 };
const served = cases.map(([w, d]) => kb[pick(w, d)]).reduce((a, b) => a + b, 0);
console.log("served KB", served, "vs always-1080 KB", cases.length * kb[1080]);
```

## 7. Deep dive: IDs that carry their shard

Instagram's published scheme (Instagram Engineering, 2012) generates 64-bit IDs **inside Postgres** with a PL/pgSQL function: 41 bits of milliseconds since a custom epoch, 13 bits of logical shard id, 10 bits of a per-shard sequence. Benefits: IDs sort by time (newest-first pagination by id), need no central service, and **the shard is recoverable from the id**, so `GET /posts/{id}` routes without a lookup. Thousands of **logical shards** are mapped onto a few physical servers, so scaling out moves whole logical shards (module 05).

## 8. Deep dive: likes, counters and hot posts

- A like is a row with a uniqueness constraint `(post_id, user_id)`: idempotent by design.
- The count is **denormalised** and updated asynchronously (consume like events, batch `count = count + n` per post every second). A celebrity post receiving 50k likes per second would otherwise make one row the hottest in the cluster.
- For extreme posts, shard the counter (N sub-counters summed on read) and cache the displayed count ("1.2M" does not need exact freshness).
- Deletion and privacy: deleting a post removes metadata, purges CDN URLs (or relies on unguessable keys plus short-lived signed URLs for private accounts) and deletes the objects asynchronously.

## 9. Bottlenecks and trade-offs

| Decision | Gain | Cost |
|---|---|---|
| Direct-to-storage uploads | API servers never handle bytes | upload state lives in two places; need a completion handshake |
| Precomputed variants | cheap, cacheable, predictable | storage x ~1.3; new sizes require backfills |
| Image CDN on-the-fly resize | any size, no backfill | compute at the edge, more cache-key variety |
| Logical shards with ids that embed them | routing without lookups, easy moves | cross-user queries need scatter-gather or other stores |
| Async like counts | no hot-row writes | count lags by seconds |

## Exercise: IDs with an embedded shard

Build an Instagram-style 64-bit id with BigInt: `(msSinceEpoch << 23) | (shardId << 10) | (sequence % 1024)`. Print the id for ms 1000, shard 5, sequence 3; decode the shard and sequence from it; then route users to one of 4 physical servers where 2,000 logical shards (`userId % 2000`) are split into contiguous ranges of 500.

```js exercise id=sd-insta-id
function makeId(ms, shard, seq) {
  // TODO
  return 0n;
}
const id = makeId(1000n, 5n, 3n);
console.log("id", String(id));
console.log("shard", String(0n), "seq", String(0n)); // TODO decode
function server(userId) {
  // TODO logical shard -> physical server
  return 0;
}
for (const u of [7, 123456, 999, 501]) console.log("user", u, "logical", u % 2000, "server", server(u));
```

```text expect id=sd-insta-id
id 8388613123
shard 5 seq 3
user 7 logical 7 server 0
user 123456 logical 1456 server 2
user 999 logical 999 server 1
user 501 logical 501 server 1
```

```js solution id=sd-insta-id
function makeId(ms, shard, seq) {
  return (ms << 23n) | (shard << 10n) | (seq % 1024n);
}
const id = makeId(1000n, 5n, 3n);
console.log("id", String(id));
console.log("shard", String((id >> 10n) & 8191n), "seq", String(id & 1023n));
function server(userId) {
  return Math.floor((userId % 2000) / 500);
}
for (const u of [7, 123456, 999, 501]) console.log("user", u, "logical", u % 2000, "server", server(u));
```

## Exercise: storage and CDN egress

Using the estimates above, print storage added per day in TB, per year in PB (1 decimal), total CDN egress per day in PB, and origin egress per day in TB at a 95% CDN hit ratio. Use decimal units.

```js exercise id=sd-insta-egress
const uploadsPerDay = 100e6, mbPerUpload = 4;
const viewsPerDay = 10e9, kbPerView = 200, cdnHit = 0.95;
// TODO
console.log("storage/day TB", 0);
console.log("storage/year PB", "0.0");
console.log("egress/day PB", 0);
console.log("origin/day TB", 0);
```

```text expect id=sd-insta-egress
storage/day TB 400
storage/year PB 146.0
egress/day PB 2
origin/day TB 100
```

```js solution id=sd-insta-egress
const uploadsPerDay = 100e6, mbPerUpload = 4;
const viewsPerDay = 10e9, kbPerView = 200, cdnHit = 0.95;
const storageDayBytes = uploadsPerDay * mbPerUpload * 1e6;
const egressDayBytes = viewsPerDay * kbPerView * 1e3;
console.log("storage/day TB", Math.round(storageDayBytes / 1e12));
console.log("storage/year PB", (storageDayBytes * 365 / 1e15).toFixed(1));
console.log("egress/day PB", Math.round(egressDayBytes / 1e15));
console.log("origin/day TB", Math.round(egressDayBytes * (1 - cdnHit) / 1e12));
```

> 100 TB/day still leaving the origin is why an origin shield and storage lifecycle tiers (rarely viewed old photos to cheaper classes) are standard for photo platforms.

## Interview check

**Q: Why upload directly to object storage instead of through your API?**
> Bytes through the API tie up expensive application servers, add a hop and limit throughput. Pre-signed URLs give the client a short-lived, scoped credential to the bucket; the API only issues URLs and records completion, and resumable multipart uploads survive flaky networks.

**Q: How do you serve the right image size to each device?**
> Precompute a few widths in modern formats (AVIF/WebP plus JPEG fallback) and let the client pick with `srcset`/`sizes` by rendered width and device pixel ratio, or use an image CDN that resizes on the fly. Content-addressed, immutable URLs make them cacheable for a year.

**Q: How would you shard photo metadata?**
> By user id into thousands of logical shards mapped to fewer physical databases, so a user's posts and profile grid live together. Embed the logical shard in the post id (time | shard | sequence) so lookups by post id route without an index service.

**Q: How do you handle a post getting 50k likes per second?**
> Likes are idempotent rows keyed by (post, user); the displayed count is updated asynchronously in batches, sharded into sub-counters if necessary and cached. The count may lag by seconds, which users accept.

**Q: What happens between "upload finished" and "followers see the post"?**
> The pipeline validates, strips location metadata, creates variants, hashes and moderates; the post flips from processing to ready and an outbox event triggers feed fan-out, notifications and indexing. The author sees an optimistic local preview immediately.
