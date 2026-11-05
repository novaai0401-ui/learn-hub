---
title: "Case study: typeahead and video streaming"
description: A trie-based autocomplete with precomputed top-k and an offline aggregation pipeline; a video platform with chunked upload, transcoding ladders, adaptive bitrate and CDN delivery.
minutes: 18
objectives:
  - Design typeahead with a trie holding precomputed top-k suggestions per prefix
  - Build the offline pipeline that updates suggestion data
  - Design video upload, transcoding, adaptive bitrate streaming and delivery costs
---

## Explain it like I'm 10

This case study covers two systems. Typeahead (autocomplete) suggests the most popular completions as you type each letter. Video streaming handles uploading huge video files, converting them into many sizes, and playing them smoothly on any connection.

Typeahead is like a word tree. Start at "c", go to "ca", then "cat"; at each branch a little sign already lists the top 5 popular words below it, so nobody has to search the whole tree. Video streaming is like cutting a long film into short clips at several picture qualities; your player picks the best quality your internet can handle for each next clip.

Tiny example: you type "pi" and instantly see "pizza, pixel, piano, pigeon, pirate", read straight from the sign at the "pi" branch. On a slow train, the next 4-second clip loads at 480p instead of 1080p rather than freezing.

Words to know:
- **Trie**: a tree where each step down adds one letter of a word.
- **Top-k**: the k most popular items, here stored at each tree node.
- **Debounce**: waiting a moment after typing stops before sending a request.
- **Transcoding**: converting a video into other sizes and formats.
- **Bitrate ladder**: the set of quality levels a video is encoded at.
- **Adaptive streaming**: the player switching quality based on network speed.
- **DAG**: a set of tasks with "must happen before" links and no loops.
- **Egress**: data sent out to viewers, usually the biggest cost.

## Typeahead (backend)

**Requirements.** Suggest top 5 completions per prefix by popularity, p99 < 100 ms end to end, 10B queries/day ≈ 115k QPS (more as users type each letter), freshness within an hour for trends, no offensive suggestions.

**Design.**

```text
query logs -> Kafka -> aggregation (hourly/daily Spark/Flink job, decay old counts)
           -> build trie with top-k cached at every node -> snapshot to blob store
suggestion servers load snapshot in memory (sharded by prefix range if large) <- API <- CDN/browser cache
```

- Storing top-k at each node makes lookup O(prefix length) instead of traversing subtrees.
- Shard by prefix (first 1-2 chars), with uneven ranges to balance (more traffic on "s" than "x").
- Cache responses per prefix at the CDN with short TTL; the client also caches and debounces.
- Trending: a fast path (streaming counts over the last hour) merged with the batch result.
- Filtering: blocklist applied at build time and request time.

```js run
class Trie {
  constructor(k) { this.k = k; this.root = { children: {}, top: [] }; }
  insert(word, count) {
    let node = this.root;
    for (const ch of word) {
      node = node.children[ch] ||= { children: {}, top: [] };
      node.top = [...node.top.filter(t => t.w !== word), { w: word, c: count }]
        .sort((a, b) => b.c - a.c || a.w.localeCompare(b.w)).slice(0, this.k);
    }
  }
  suggest(prefix) {
    let node = this.root;
    for (const ch of prefix) { node = node.children[ch]; if (!node) return []; }
    return node.top.map(t => t.w);
  }
}
const t = new Trie(3);
[["system design", 900], ["system of a down", 500], ["systemd", 300], ["syntax", 800], ["sync", 100]].forEach(([w, c]) => t.insert(w, c));
console.log("sy  ->", t.suggest("sy"));
console.log("sys ->", t.suggest("sys"));
```

## Video streaming (YouTube/Netflix-style)

**Requirements.** Upload (up to several GB), process, watch with fast start and no rebuffering on varying networks, global audience. 1M uploads/day, 1B views/day. Egress dominates cost.

```text
upload: client -> resumable chunked upload (pre-signed URLs, tus/S3 multipart) -> raw bucket
       -> "uploaded" event -> transcoding DAG (split into segments, parallel encode per rendition,
          thumbnails, captions, content checks) -> packaged HLS/DASH segments + manifests -> origin bucket
watch:  player -> manifest (.m3u8 / .mpd) via CDN -> segments (2-6 s each) via CDN
        ABR: player picks rendition per segment from measured throughput and buffer level
metadata: video service (SQL) + view counts (streaming aggregation) + search index
```

- **Bitrate ladder:** e.g. 240p/400 kbps up to 1080p/5 Mbps and 4K; per-title encoding tunes the ladder per video. Codecs: H.264 for reach, VP9/AV1 for efficiency.
- **CDN:** popular content cached at the edge; long tail from regional caches/origin; Netflix places Open Connect appliances inside ISPs.
- **Cost:** egress (bytes × views) dwarfs storage; better codecs cut it directly.

```js run
// Egress estimate and adaptive bitrate selection.
const views = 1e9, avgMinutes = 5, avgMbps = 2.5;
const bytes = views * avgMinutes * 60 * avgMbps * 1e6 / 8;
console.log("daily egress PB:", (bytes / 1e15).toFixed(1));
const ladder = [0.4, 0.8, 1.5, 3, 5]; // Mbps
function pick(throughputMbps, bufferSec) {
  const safety = bufferSec < 10 ? 0.5 : 0.8;   // be conservative when the buffer is low
  return ladder.filter(b => b <= throughputMbps * safety).pop() ?? ladder[0];
}
console.log([[6, 30], [6, 5], [1.2, 20], [0.3, 2]].map(([t, b]) => `${t}Mbps/${b}s->${pick(t, b)}`).join(" "));
```

## Exercise: transcoding DAG order

Transcoding is a DAG of tasks. Implement a topological sort (Kahn's algorithm, picking ready tasks in alphabetical order) and print the order.

```js exercise id=sd-transcode-dag
const deps = {
  split: [], "encode-1080": ["split"], "encode-480": ["split"], thumbs: ["split"],
  package: ["encode-1080", "encode-480"], publish: ["package", "thumbs"],
};
function topo(deps) {
  // TODO
  return [];
}
console.log(topo(deps).join(" -> "));
```

```text expect id=sd-transcode-dag
split -> encode-1080 -> encode-480 -> package -> thumbs -> publish
```

```js solution id=sd-transcode-dag
const deps = {
  split: [], "encode-1080": ["split"], "encode-480": ["split"], thumbs: ["split"],
  package: ["encode-1080", "encode-480"], publish: ["package", "thumbs"],
};
function topo(deps) {
  const indeg = Object.fromEntries(Object.keys(deps).map(k => [k, deps[k].length]));
  const out = [];
  let ready = Object.keys(indeg).filter(k => indeg[k] === 0).sort();
  while (ready.length) {
    const n = ready.shift(); out.push(n);
    for (const [k, ds] of Object.entries(deps)) if (ds.includes(n) && --indeg[k] === 0) ready.push(k);
    ready.sort();
  }
  return out;
}
console.log(topo(deps).join(" -> "));
```

## Interview check

**Q: Why store top-k at each trie node?**
> Lookups become O(length of prefix) with no subtree traversal at request time, which is what makes 100 ms p99 at 100k+ QPS feasible. The cost is memory and rebuild work, done offline.

**Q: How do you keep suggestions fresh?**
> Batch rebuild from aggregated logs (hourly/daily with decay) plus a streaming path for trending queries merged at serve time; deploy new snapshots with blue/green swaps.

**Q: How does adaptive bitrate streaming work?**
> Video is encoded at several bitrates and cut into short segments listed in a manifest (HLS/DASH). The player measures throughput and buffer and picks the rendition for each next segment, so quality adapts without stalls.

**Q: How do you handle multi-GB uploads reliably?**
> Chunked, resumable uploads directly to object storage via pre-signed URLs (S3 multipart / tus), with per-chunk checksums; the API only issues URLs and records completion.

**Q: What dominates the cost of a video platform and how do you reduce it?**
> CDN egress. Reduce with efficient codecs (AV1/VP9, per-title encoding), high CDN hit ratios, ISP-embedded caches, and not over-serving resolution beyond the device.
