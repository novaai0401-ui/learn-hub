---
title: "Case study: search engine"
description: Full-text search end to end - indexing pipeline, inverted index with compressed postings, document vs term partitioning, BM25 scoring, multi-stage ranking, scatter-gather with top-k merge, freshness and caching.
minutes: 21
objectives:
  - Design the indexing pipeline and the inverted index layout for a billion documents
  - Score documents with BM25 and explain multi-stage ranking
  - Serve queries with sharded scatter-gather, top-k merging, replication and caching
---

## Explain it like I'm 10

A search engine finds the documents that best match the words you type, out of billions, in a fraction of a second. It builds an index ahead of time, splits it over many machines, and scores each match to decide the order.

Think of the index at the back of every book in a giant library. For each word, it lists which books mention it. To answer "kafka monitoring", you look up both words and find books that have both. Rare words count for more than common ones, and saying a word ten times does not make a book ten times better. Because the index is split across many shelves, you ask every shelf for its best few and then merge the answers.

Tiny example: shard 1 returns scores 9 and 7, shard 2 returns 8 and 6, shard 3 returns 5. The global top 3 is 9, 8, 7.

Words to know:
- **Inverted index**: word to list of documents containing it.
- **Postings list**: that list of document ids for one word.
- **Document partitioning**: each shard indexes its own subset of documents.
- **Term partitioning**: each shard owns some words for all documents.
- **BM25**: a standard formula for scoring how well a document matches the query.
- **idf**: inverse document frequency, how rare a word is.
- **Scatter-gather**: sending a query to all shards and merging results.
- **Segment**: an immutable chunk of the index that gets merged over time.

## 1. Requirements

**Functional.** Keyword search over a large document corpus (web pages, products or posts) with relevance ranking, snippets with highlighted terms, filters (language, date), spelling correction and autocomplete (the typeahead case study covers the latter).

**Non-functional.**

- 1 billion documents, 10k queries/s peak, p99 < 300 ms.
- Freshness: new or changed documents searchable within minutes (news) to a day (long tail).
- High availability for reads; indexing can lag without user-visible errors.
- Relevance is the product: it must be measurable (click-through, NDCG on judged queries).

## 2. Estimates

```text
documents:     1e9 x 300 unique terms        -> 3e11 postings
postings:      delta + varint compressed ~1-2 B each -> 300-600 GB; with positions (phrases) ~3x -> ~1.5 TB
shards:        ~1.5 TB / 15 GB per shard     -> ~100 shards, each searched in parallel
replicas:      10k QPS, ~200 QPS per shard replica (each query hits every shard)  -> ~50 replicas per shard
               100 shards x 50 replicas = 5,000 shard copies: query cost, not storage, sizes the fleet
docs store:    1e9 x 10 KB text for snippets  -> 10 TB, separate from the index
```

The surprising result: because every query touches every document-partitioned shard, **query throughput** multiplies the fleet, so caching and early termination matter as much as storage layout.

## 3. API

```text
GET /v1/search?q=kafka+consumer+lag&lang=en&page=1&size=10
  -> {total_estimate, results:[{docId, url, title, snippet, score}], spellSuggestion?, nextCursor}
internal:  index(docId, fields{title, body, url}, version)    delete(docId)
```

## 4. Data model

```text
inverted index:  term -> postings [(docId, tf, positions[])...] sorted by docId, delta-encoded
term dictionary: term -> (df, offset of postings)     (FST or sorted array; in memory)
doc store:       docId -> stored fields for snippets/titles (compressed blocks)
doc values:      docId -> numeric/sort fields (date, popularity) in columnar form for filters and sorting
segments:        immutable index files; new docs go to new segments, merged in background (Lucene model)
```

Lucene (behind Elasticsearch, OpenSearch and Solr) writes **immutable segments**: updates are delete-mark + re-add, a periodic **refresh** (default 1 s in Elasticsearch) makes new segments searchable, and **merges** compact segments and purge deleted docs. That is why search is "near real time" and why it is not a system of record (module 05).

## 5. High-level design

```text
sources (crawler, product DB via CDC) -> ingest queue -> indexing workers
     (parse, language detect, tokenise, normalise: lowercase, stemming, synonyms; compute doc features)
     -> index shards (document-partitioned by hash(docId)), each with replicas
query: client -> CDN/result cache -> query service
     (parse, spell-correct, rewrite, expand synonyms) -> scatter to one replica of every shard
     -> each shard: retrieve candidates (BM25 with WAND/early termination) -> local top-k (say 100)
     -> gather + merge global top-k -> re-rank (learning-to-rank model with features) -> fetch snippets -> respond
offline: click logs -> relevance training, query suggestions, popularity signals
```

## 6. Deep dive: partitioning the index

| | Document-partitioned (each shard = subset of docs, all terms) | Term-partitioned (each shard = subset of terms, all docs) |
|---|---|---|
| Query | scatter to all shards, merge top-k | only shards holding the query terms |
| Load | even | hot terms create hot shards |
| Multi-term queries | intersection is local | postings must be shipped between shards |
| Indexing a doc | one shard | many shards (one per term) |
| Used by | Elasticsearch, Solr, most production engines | rarely, for very specific workloads |

Document partitioning wins almost everywhere: even load, local intersection, simple indexing. The price is fan-out to every shard, mitigated by replicas, result caches and tiering (a small "hot" index of popular documents answers most queries; the full index only when needed).

**Tail latency of fan-out**: a query is as slow as its slowest shard. Use hedged requests (send to a second replica if the first has not answered by p95), per-shard timeouts with partial results, and keep shard sizes even.

## 7. Deep dive: scoring and ranking

**BM25** is the standard lexical score (Robertson and Spärck Jones' probabilistic model; the default similarity in Lucene since version 6). For each query term in a document:

```text
idf(t)   = ln(1 + (N - n_t + 0.5) / (n_t + 0.5))                N docs, n_t docs containing t
tf part  = tf * (k1 + 1) / (tf + k1 * (1 - b + b * dl / avgdl))  k1 ~ 1.2, b = 0.75
score    = sum over query terms of idf(t) * tf part
```

Two ideas matter: rare terms weigh more (idf), and repeating a term has **diminishing returns** (saturation via k1) while long documents are penalised (length normalisation via b). Keyword stuffing therefore gains little.

**Multi-stage ranking**: cheap BM25 (plus static signals like PageRank or popularity) retrieves ~1,000 candidates, a learning-to-rank model (gradient-boosted trees or a neural re-ranker over hundreds of features: term proximity, freshness, click-through, authority) orders the top 100, and business rules adjust the final page. Modern engines add **hybrid retrieval**: a vector (embedding) search for semantic matches merged with BM25 results, covered in the GenAI module.

```js run
// Positional inverted index: phrase queries need positions, not just doc ids.
const docs = { 1: "consumer lag in kafka", 2: "kafka consumer group lag", 3: "lag of the kafka consumer" };
const index = {};
for (const [id, text] of Object.entries(docs)) {
  text.split(" ").forEach((term, pos) => ((index[term] ||= {})[id] ||= []).push(pos));
}
function phrase(q) {
  const terms = q.split(" ");
  const candidates = Object.keys(index[terms[0]] || {}).filter(id => terms.every(t => index[t] && index[t][id]));
  return candidates.filter(id => index[terms[0]][id].some(p => terms.every((t, i) => index[t][id].includes(p + i)))).map(Number);
}
console.log("AND kafka consumer :", Object.keys(index.kafka).filter(id => index.consumer[id]).map(Number));
console.log('phrase "kafka consumer":', phrase("kafka consumer"));
console.log('phrase "consumer lag"  :', phrase("consumer lag"));
```

## 8. Deep dive: freshness, caching and operations

- **Freshness tiers**: a small real-time index (seconds) for new documents, merged at query time with the main index rebuilt or merged on a slower cadence.
- **Caches**: query-result cache (popular queries repeat heavily, Zipf), postings cache for frequent terms, and the OS page cache for segment files. Invalidate result caches with short TTLs; exact consistency is not required.
- **Reindexing**: analyser or mapping changes require a full reindex into a new index, then an alias swap (zero downtime).
- **Relevance evaluation**: a judged query set with NDCG/MRR offline, and A/B tests online (CTR, abandonment); every ranking change is an experiment.

## 9. Bottlenecks and trade-offs

| Decision | Gain | Cost |
|---|---|---|
| Document partitioning | even load, local intersections | every query fans out to every shard |
| Refresh interval 1 s | near real-time search | many small segments, merge I/O; raise it for bulk loads |
| Multi-stage ranking | expensive models only on top candidates | recall limited by stage 1 |
| Hedged requests | lower tail latency | extra load (bounded to a few percent) |
| Result caching | huge QPS savings | stale results for a TTL |

## Exercise: BM25 ranking

Score each document for the query `kafka monitoring` with BM25 (`k1 = 1.2`, `b = 0.75`, the idf formula above, natural log). Print documents with a non-zero score in descending order as `<id> <score to 3 decimals>`.

```js exercise id=sd-bm25
const docs = {
  d1: "kafka consumer lag monitoring",
  d2: "kafka kafka partitions and kafka brokers",
  d3: "monitoring kubernetes pods",
  d4: "consumer groups rebalance",
};
const k1 = 1.2, b = 0.75;
function bm25(query) {
  // TODO return [[id, score], ...]
  return [];
}
for (const [id, s] of bm25("kafka monitoring")) console.log(id, s.toFixed(3));
```

```text expect id=sd-bm25
d1 1.386
d2 0.984
d3 0.772
```

```js solution id=sd-bm25
const docs = {
  d1: "kafka consumer lag monitoring",
  d2: "kafka kafka partitions and kafka brokers",
  d3: "monitoring kubernetes pods",
  d4: "consumer groups rebalance",
};
const k1 = 1.2, b = 0.75;
function bm25(query) {
  const tokens = Object.fromEntries(Object.entries(docs).map(([id, t]) => [id, t.split(" ")]));
  const N = Object.keys(docs).length;
  const avgdl = Object.values(tokens).reduce((s, t) => s + t.length, 0) / N;
  const scores = [];
  for (const [id, toks] of Object.entries(tokens)) {
    let score = 0;
    for (const term of query.split(" ")) {
      const n = Object.values(tokens).filter(t => t.includes(term)).length;
      const tf = toks.filter(t => t === term).length;
      if (!tf) continue;
      const idf = Math.log(1 + (N - n + 0.5) / (n + 0.5));
      score += idf * (tf * (k1 + 1)) / (tf + k1 * (1 - b + b * toks.length / avgdl));
    }
    if (score > 0) scores.push([id, score]);
  }
  return scores.sort((x, y) => y[1] - x[1]);
}
for (const [id, s] of bm25("kafka monitoring")) console.log(id, s.toFixed(3));
```

> Check the shape by hand: both terms appear in 2 of 4 docs, so each has idf = ln 2 ≈ 0.693. d1 has average length (4 = avgdl) and tf 1 for both terms, so each term contributes exactly 0.693: total 1.386. d2 says "kafka" three times but saturation caps it at 0.984, below a document that matches **both** terms.

## Exercise: scatter-gather top-k merge

Three document-partitioned shards each return their local top 3 `[docId, score]` sorted by score. Merge them into the global top 4 (ties by docId ascending) and print them. Then print how many candidates the coordinator had to examine.

```js exercise id=sd-topk-merge
const shardResults = [
  [["a7", 9.1], ["a2", 7.4], ["a9", 3.3]],
  [["b1", 8.8], ["b5", 8.8], ["b3", 2.0]],
  [["c4", 7.4], ["c8", 6.1], ["c2", 5.9]],
];
const k = 4;
// TODO
console.log("top", []);
console.log("examined", 0);
```

```text expect id=sd-topk-merge
top [
  "a7 9.1",
  "b1 8.8",
  "b5 8.8",
  "a2 7.4"
]
examined 9
```

```js solution id=sd-topk-merge
const shardResults = [
  [["a7", 9.1], ["a2", 7.4], ["a9", 3.3]],
  [["b1", 8.8], ["b5", 8.8], ["b3", 2.0]],
  [["c4", 7.4], ["c8", 6.1], ["c2", 5.9]],
];
const k = 4;
const all = shardResults.flat();
const top = all.sort((x, y) => y[1] - x[1] || x[0].localeCompare(y[0])).slice(0, k);
console.log("top", top.map(([id, s]) => `${id} ${s}`));
console.log("examined", all.length);
```

> Each shard must return at least k results for the merge to be exact: if a shard returned only its top 1, a document ranked second on that shard but fourth globally would be lost. Deep pagination (`page=500`) therefore asks every shard for `page × size` results, which is why engines cap it and offer cursors (`search_after`).

## Interview check

**Q: Document-partitioned or term-partitioned index?**
> Document-partitioned: each shard indexes a subset of documents for all terms, so load is even, multi-term intersections are local and indexing touches one shard. The cost is fanning every query out to every shard, handled with replicas, caching, hedged requests and tiered indexes.

**Q: Explain BM25 in one minute.**
> Sum over query terms of idf times a saturating term-frequency factor. Rare terms count more; extra occurrences of a term add less and less (k1); long documents are normalised down (b). It beats raw TF-IDF because it resists keyword stuffing and length bias.

**Q: How do new documents become searchable within seconds?**
> New documents are written into small in-memory segments that are made searchable on a refresh (1 s by default in Elasticsearch) and later merged into larger segments; a real-time tier can be merged with the main index at query time. It is near real time, not immediate.

**Q: Why is deep pagination expensive in a sharded search engine?**
> Page p of size s needs every shard to return its top p × s results so the coordinator can merge exactly; cost grows with p across all shards. Cap the depth and use cursor-style `search_after` for scrolling.

**Q: How do you know a ranking change is better?**
> Offline metrics on a judged query set (NDCG, MRR, recall at k), then an online A/B test on click-through, reformulation and abandonment rates. Ship only with both, and watch latency because better models are usually slower.
