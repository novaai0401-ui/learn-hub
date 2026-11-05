---
title: "Case study: web crawler"
description: A polite, distributed crawler end to end - the URL frontier with per-host politeness and priority, URL normalisation and dedupe, content dedupe with SimHash, traps, recrawl scheduling and storage.
minutes: 20
objectives:
  - Estimate crawl throughput, bandwidth and storage for a billion-page crawl
  - Design a URL frontier that separates priority from per-host politeness
  - Deduplicate URLs and near-duplicate content, and defend against crawler traps
---

## Explain it like I'm 10

A web crawler is a program that visits web pages, saves them, finds the links on them, and visits those too, over and over, so a search engine has something to search. It must be polite to websites and not get stuck in endless loops.

Think of a librarian collecting every leaflet in a city. She keeps a to-do list of addresses, visits each, copies the leaflet, and adds any new addresses she sees. She does not knock on the same shop door every second (politeness), she checks the "no leaflets please" sign on the door (robots.txt), and she skips leaflets she has already copied. Some shops have a calendar with an endless "next month" button; she stops after a sensible number of pages.

Tiny example: host a.com has a 2 second delay. After fetching a.com/1 at time 0, the next a.com page waits until time 2, while b.com pages can be fetched in between.

Words to know:
- **Crawler**: a program that fetches pages and follows links automatically.
- **URL frontier**: the prioritised to-do list of URLs to fetch.
- **Politeness**: limiting how often you hit any one website.
- **robots.txt**: a file where a site says which pages crawlers may visit.
- **URL normalisation**: rewriting URLs into one standard form so duplicates match.
- **Bloom filter**: a compact "definitely not seen / maybe seen" check.
- **Near-duplicate detection**: spotting pages that are almost the same.
- **Crawler trap**: a site area that generates endless URLs.

## 1. Requirements

**Functional.** Start from seed URLs, fetch pages, extract links, follow them, store raw HTML and extracted text for an indexer, recrawl pages as they change.

**Non-functional.**

- Scale: 1 billion pages per month, growing.
- **Politeness:** honour `robots.txt` (including `Crawl-delay` where given), at most one connection per host at a time, back off on 429/503.
- Robustness: malformed HTML, slow servers, infinite URL spaces (traps), redirects loops.
- Freshness: news sites hourly, most pages weekly or monthly.
- Extensibility: new content types (PDF, images) and new processing steps.

## 2. Estimates

```text
1e9 pages / 30 days / 86,400 s   ~ 386 pages/s average, plan ~1,000/s peak
average page 100 KB (HTML only)  ~ 39 MB/s average download  (~0.3 Gbit/s)
storage: 1e9 x 100 KB = 100 TB/month raw; compressed ~4x -> ~25 TB/month
URL frontier: ~10 links/page -> 10e9 discovered URLs/month, most already seen
seen-URL set: 10e9 URLs x ~100 B = 1 TB exact; a bloom filter at 10 bits/URL = 12.5 GB
```

Fetching is I/O bound: one fetcher process with async I/O handles hundreds of concurrent connections, so the fleet is dozens of machines, not thousands. The hard parts are scheduling and dedupe, not raw compute.

## 3. API (internal)

```text
Frontier:   enqueue(url, priority, discoveredFrom)        dequeue(workerId) -> {url, host, notBefore}
Fetcher:    fetch(url) -> {status, headers, body, finalUrl, fetchedAt}
Store:      putPage(urlHash, fetchedAt, contentHash, blobRef)   getLatest(urlHash)
Control:    POST /crawls {seeds[], scope rules, maxDepth}   GET /crawls/{id}/stats
```

## 4. Data model

```text
url_state   (url_hash PK, url, host, last_fetch, last_status, content_hash, change_rate, next_fetch, depth)
host_state  (host PK, robots_txt, robots_fetched_at, crawl_delay, next_allowed_at, error_streak)
pages       blob store: s3://crawl/{yyyy-mm-dd}/{url_hash}.warc.gz   (WARC is the archival standard format)
content_idx (simhash -> url_hash)   for near-duplicate detection
```

`url_state` is a large key-value table (Bigtable/Cassandra/DynamoDB) keyed by URL hash; `host_state` is small and hot, kept in memory on the worker that owns the host.

## 5. High-level design

```text
seeds -> [URL frontier]
            front queues  (by priority: P0 news, P1 popular, P2 long tail)
                 | biased selector (higher priority picked more often)
            back queues   (one FIFO per host, each with next_allowed_at)  <- politeness
                 | min-heap of hosts by next_allowed_at
            fetchers (async HTTP, DNS cache, robots cache) ----> raw pages -> blob store (WARC)
                 |
            parser/extractor -> links -> normalise -> seen-URL filter (bloom + KV) -> enqueue
                             -> text -> content dedupe (SimHash) -> indexer stream
hosts are assigned to crawler nodes by consistent hashing on the host name,
so each host's politeness state lives on exactly one node.
```

This is the classic Mercator design (Heydon and Najork): **front queues implement priority, back queues implement politeness**, and keeping them separate is what lets you be both fast and polite.

## 6. Deep dive: the URL frontier and politeness

- Each host gets its own FIFO back queue and a `next_allowed_at` timestamp. A min-heap keyed by `next_allowed_at` tells a fetcher which host may be contacted next; after a fetch, `next_allowed_at = now + delay`.
- The delay is `Crawl-delay` from `robots.txt` if present, else a default (1 s), multiplied by an adaptive factor: if the host is slow (say 2 s response time), wait a multiple of that so you never use more than a small share of its capacity. 429/503 → exponential backoff with `Retry-After` honoured.
- `robots.txt` is fetched once per host, cached for ~24 h (RFC 9309 says crawlers should not use a cached copy for more than 24 hours), and checked before every enqueue and fetch.
- Because hosts are partitioned to nodes by consistent hashing, politeness needs no global coordination: only one node ever talks to `example.com`.
- DNS is a hidden bottleneck: run a local caching resolver per node; many sites share an IP, so some crawlers also rate limit per IP.

## 7. Deep dive: URL and content dedupe

**URL normalisation** before dedupe: lowercase scheme and host, drop default ports, remove `#fragment`, strip tracking parameters (`utm_*`, session ids), sort query parameters, resolve relative links against the base URL, and follow `<link rel="canonical">` when present.

**Seen-URL test**: a bloom filter in memory answers "definitely new" for most URLs; a "maybe seen" goes to the exact `url_state` store. A false positive only means one URL is skipped, which is acceptable for a crawler.

**Content dedupe**: about a third of the web is duplicate or near-duplicate (mirrors, printer-friendly pages, boilerplate). An exact hash catches identical bytes; **SimHash** (Charikar; used by Google for near-duplicate detection, Manku et al. 2007) maps a document to a 64-bit fingerprint where similar documents differ in few bits, so "Hamming distance ≤ 3" means near-duplicate.

```js run
// SimHash over word shingles (32-bit for the demo). Similar texts -> small Hamming distance.
function fnv(s) { let h = 0x811c9dc5; for (const ch of s) { h ^= ch.charCodeAt(0); h = Math.imul(h, 0x01000193) >>> 0; } return h >>> 0; }
function simhash(text) {
  const words = text.toLowerCase().split(/\W+/).filter(Boolean);
  const v = new Array(32).fill(0);
  for (let i = 0; i + 1 < words.length; i++) {           // 2-word shingles
    const h = fnv(words[i] + " " + words[i + 1]);
    for (let b = 0; b < 32; b++) v[b] += (h >>> b) & 1 ? 1 : -1;
  }
  let out = 0; for (let b = 0; b < 32; b++) if (v[b] > 0) out |= 1 << b;
  return out >>> 0;
}
const hamming = (a, b) => { let x = (a ^ b) >>> 0, n = 0; while (x) { n += x & 1; x >>>= 1; } return n; };
const page = "The quick brown fox jumps over the lazy dog near the river bank on a sunny day in June";
const nearDup = "The quick brown fox jumps over the lazy dog near the river bank on a sunny day in July";
const other = "Kubernetes schedules pods onto nodes using resource requests, taints, tolerations and affinity";
console.log("near-duplicate distance:", hamming(simhash(page), simhash(nearDup)), "of 32 bits");
console.log("unrelated distance:     ", hamming(simhash(page), simhash(other)), "of 32 bits");
```

> Simplified: real SimHash uses 64 bits, weighted features (TF-IDF), and a table-permutation index so that "all fingerprints within distance 3" is a few exact lookups rather than a scan.

## 8. Deep dive: traps, freshness and failure

- **Traps**: infinite calendars (`/calendar?month=...` forever), session ids in URLs, symlink loops. Cap depth per site, cap URLs per host per crawl, detect repeating path segments, and limit query-parameter permutations.
- **Recrawl scheduling**: estimate each page's change rate from history (did the content hash change between fetches?) and schedule `next_fetch` accordingly; use conditional requests (`If-Modified-Since`, `If-None-Match`) so unchanged pages cost a `304`. Sitemaps (`lastmod`) give hints.
- **Fetcher crashes**: a dequeued URL is leased, not removed; if the lease expires without an ack, it returns to the queue (at-least-once fetch is harmless).
- **Spam and malicious content**: run parsers in a sandbox, cap response size and time, never execute JavaScript by default (a separate, much more expensive headless rendering tier handles JS-heavy sites).

## 9. Bottlenecks and trade-offs

| Decision | Gain | Cost |
|---|---|---|
| Host-partitioned crawler nodes | politeness without coordination | a huge host is pinned to one node; rebalancing moves its queue |
| Bloom filter for seen URLs | 12.5 GB instead of 1 TB in RAM | ~1% of new URLs wrongly skipped |
| Static HTML only by default | cheap, fast | misses content rendered by JavaScript; needs a separate render tier |
| BFS with priority | important pages first | needs a page-importance signal (links in, PageRank-like scores) |
| WARC in object storage | cheap, replayable for re-parsing | indexer must read from blobs, not a database |

## Exercise: URL frontier politeness

Each host has a FIFO of URLs and a crawl delay in seconds. Repeatedly pick the non-empty host with the smallest `nextAllowed` (ties broken by host name), set `now = max(now, nextAllowed)`, fetch its next URL (fetches take no time), and set that host's `nextAllowed = now + delay`. All hosts start with `nextAllowed = 0`. Print `<time> <url>` for every fetch.

```js exercise id=sd-crawl-politeness
const delay = { "a.com": 2, "b.com": 1, "c.com": 5 };
const queues = {
  "a.com": ["a.com/1", "a.com/2", "a.com/3"],
  "b.com": ["b.com/1", "b.com/2"],
  "c.com": ["c.com/1", "c.com/2"],
};
const nextAllowed = { "a.com": 0, "b.com": 0, "c.com": 0 };
let now = 0;
// TODO loop until every queue is empty
console.log("done");
```

```text expect id=sd-crawl-politeness
0 a.com/1
0 b.com/1
0 c.com/1
1 b.com/2
2 a.com/2
4 a.com/3
5 c.com/2
done
```

```js solution id=sd-crawl-politeness
const delay = { "a.com": 2, "b.com": 1, "c.com": 5 };
const queues = {
  "a.com": ["a.com/1", "a.com/2", "a.com/3"],
  "b.com": ["b.com/1", "b.com/2"],
  "c.com": ["c.com/1", "c.com/2"],
};
const nextAllowed = { "a.com": 0, "b.com": 0, "c.com": 0 };
let now = 0;
while (true) {
  const ready = Object.keys(queues).filter(h => queues[h].length)
    .sort((x, y) => nextAllowed[x] - nextAllowed[y] || x.localeCompare(y));
  if (!ready.length) break;
  const host = ready[0];
  now = Math.max(now, nextAllowed[host]);
  console.log(now, queues[host].shift());
  nextAllowed[host] = now + delay[host];
}
console.log("done");
```

## Exercise: normalise and dedupe URLs

Normalise each URL: lowercase scheme and host and drop default ports (the `URL` class does both), remove the fragment, drop `utm_*` query parameters, sort the remaining parameters by name, and rebuild as `protocol//host + pathname + (?query if any)`. Print `new <url>` or `dup <url>` for each, then the number of unique URLs.

```js exercise id=sd-crawl-normalise
const urls = [
  "HTTP://Example.com:80/a?b=2&a=1#top",
  "http://example.com/a?a=1&b=2&utm_source=mail",
  "https://example.com/a?a=1&b=2",
  "https://EXAMPLE.com:443/a/?a=1",
];
const seen = new Set();
function normalise(raw) {
  // TODO
  return raw;
}
for (const u of urls) {
  const n = normalise(u);
  console.log(seen.has(n) ? "dup" : "new", n);
  seen.add(n);
}
console.log("unique", seen.size);
```

```text expect id=sd-crawl-normalise
new http://example.com/a?a=1&b=2
dup http://example.com/a?a=1&b=2
new https://example.com/a?a=1&b=2
new https://example.com/a/?a=1
unique 3
```

```js solution id=sd-crawl-normalise
const urls = [
  "HTTP://Example.com:80/a?b=2&a=1#top",
  "http://example.com/a?a=1&b=2&utm_source=mail",
  "https://example.com/a?a=1&b=2",
  "https://EXAMPLE.com:443/a/?a=1",
];
const seen = new Set();
function normalise(raw) {
  const u = new URL(raw);
  const q = [...u.searchParams.entries()]
    .filter(([k]) => !k.startsWith("utm_"))
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([k, v]) => `${k}=${v}`).join("&");
  return `${u.protocol}//${u.host}${u.pathname}${q ? "?" + q : ""}`;
}
for (const u of urls) {
  const n = normalise(u);
  console.log(seen.has(n) ? "dup" : "new", n);
  seen.add(n);
}
console.log("unique", seen.size);
```

> Note `/a` and `/a/` stay distinct: many servers treat them as different resources, so only collapse them if the site's canonical link says so.

## Interview check

**Q: How does the frontier stay polite without a global lock?**
> Partition hosts across crawler nodes by consistent hashing on the host name, so one node owns each host's queue and `next_allowed_at`. A per-node min-heap by `next_allowed_at` decides which host may be fetched next. Delays come from `robots.txt` `Crawl-delay`, a default, and adaptive backoff on slow responses and 429/503.

**Q: Why separate front (priority) queues from back (per-host) queues?**
> Priority decides *what* is worth fetching; politeness decides *when* a host may be contacted. Mixing them means one slow, important host blocks a priority queue. Mercator's split lets the selector pick high-priority URLs while back queues enforce per-host spacing.

**Q: How do you avoid crawling the same page twice?**
> Normalise URLs (case, default ports, fragments, tracking params, parameter order, canonical links), test a bloom filter, and confirm "maybe seen" against an exact store. For different URLs with the same content, compare exact content hashes and SimHash fingerprints with a small Hamming distance threshold.

**Q: What is a crawler trap and how do you defend against it?**
> A site that generates unbounded URLs (calendars, session ids, recursive paths). Cap depth and URLs per host, detect repeating path segments and parameter explosions, and prioritise by importance so a trap never dominates the budget.

**Q: How do you decide when to recrawl a page?**
> Estimate its change rate from history (content hash changes between fetches), boost by importance and sitemap `lastmod`, and use conditional GETs so unchanged pages return `304`. News and home pages get hours, the long tail weeks.
