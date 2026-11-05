---
title: "Case study: proximity service (Yelp-style nearby search)"
description: Find businesses near a location - read-heavy geospatial search with geohash, quadtrees, S2/H3 cells or PostGIS, choosing cell precision for a radius, neighbour cells, ranking, caching and keeping the index fresh.
minutes: 19
objectives:
  - Estimate a read-heavy geospatial workload and separate the business store from the geo index
  - Search a radius with grid cells and their neighbours, choosing the cell size from the radius
  - Compare geohash, quadtree, S2/H3 and PostGIS indexes and their operational trade-offs
---

## Explain it like I'm 10

A proximity service answers "what is near me?", like cafes within 1 kilometre. Because shops do not move around, the map index can be built ahead of time and copied to many servers for fast reading.

Think of a town map cut into a grid of squares. To find ice cream shops within a short walk, you look at your own square and the eight squares around it, because a shop just over the line may be closer than one in the far corner of your square. Then you sort what you found by distance and by how good each shop is.

Tiny example: you stand at (2.3, 4.8) in 1 km squares, so you are in square (2, 4). You check squares (1 to 3, 3 to 5), measure each shop's real distance, and keep those within 1 km.

Words to know:
- **Geospatial search**: finding things by location.
- **Grid cell**: one square of a map divided into a grid.
- **Geohash**: a text code for a cell; longer codes mean smaller cells.
- **Quadtree**: a map split into four, and split again where it is crowded.
- **S2 / H3**: other world-wide cell systems (S2 uses squares on a sphere, H3 uses hexagons).
- **Neighbour cells**: the cells touching yours.
- **Replicated index**: the same full index copied to many servers.
- **Ranking**: ordering results by a mix of distance, rating and other signals.

## 1. Requirements

**Functional.** Given a location and radius (0.5, 1, 2, 5, 20 km) and optional filters (category, open now, rating), return nearby businesses ranked by distance and relevance, with paging. Business owners add and edit listings; reviews and photos exist but are separate services.

**Non-functional.**

- 200M businesses worldwide, 100M DAU, 5 searches per user per day.
- Search p99 < 200 ms; listing edits visible in search within minutes (not seconds).
- Read-heavy, with strong locality (cities) and very uneven density (Manhattan vs the Sahara).

This differs from ride sharing: businesses **do not move**, so the index can be built offline and cached aggressively; drivers move every few seconds, so their index lives in memory with TTLs.

## 2. Estimates

```text
search QPS:  100M x 5 / 86,400 ~ 5.8k avg, ~15k peak
business data: 200M x 1 KB = 200 GB  (business store, sharded or a large replicated DB)
geo index:   200M x (8 B id + 8 B cell id + coordinates 16 B) ~ 6.4 GB -> fits in memory on every search node
writes:      edits ~ a few hundred/s -> negligible; rebuild or incrementally update the index
```

The geo index fits in RAM, so the design is: **replicate the whole index** to many stateless search nodes rather than shard it.

## 3. API

```text
GET /v1/search/nearby?lat=51.5&lon=-0.12&radius=1000&category=coffee&openNow=true&cursor=
    -> {businesses:[{id, name, lat, lon, distanceM, rating}], nextCursor}
GET /v1/businesses/{id}      POST /v1/businesses      PATCH /v1/businesses/{id}
```

## 4. Data model

```sql
businesses (business_id PK, name, category, lat, lon, address, hours, rating, updated_at)   -- source of truth
geo_index  (cell_id, business_id)   PRIMARY KEY (cell_id, business_id)   -- cell at several precisions
-- or with PostGIS: CREATE INDEX ON businesses USING GIST (geography(ST_MakePoint(lon, lat)));
--   SELECT ... WHERE ST_DWithin(geog, ST_MakePoint(:lon,:lat)::geography, 1000) ORDER BY geog <-> :point LIMIT 20;
```

## 5. High-level design

```text
client -> CDN/edge (cache popular areas by rounded location + filters, short TTL)
       -> search service (stateless, in-memory geo index replica, refreshed every few minutes)
            1 choose cell precision from the radius; compute the cell and its 8 neighbours
            2 collect candidate ids from those cells; filter by exact distance and filters
            3 rank (distance, rating, popularity, open now), page with a cursor
            4 hydrate details from the business cache
owner edits -> business service (DB) -> CDC/outbox -> index builder -> new index snapshot -> search nodes
```

## 6. Deep dive: grid search, precision and neighbours

Any cell scheme works the same way: map the point to a cell, **search the cell and its neighbours** (a point near a cell edge has close neighbours across the border), then filter candidates by exact distance (haversine) because cells are squares and the query is a circle.

Geohash cell sizes (approximate, at the equator):

| Length | Cell width × height |
|---|---|
| 4 | 39.1 km × 19.5 km |
| 5 | 4.9 km × 4.9 km |
| 6 | 1.2 km × 0.61 km |
| 7 | 153 m × 153 m |

Choose the **longest** geohash whose cell is at least as large as the radius (so cell + 8 neighbours covers the circle), and widen the search (shorter prefix) when too few results come back in sparse areas.

```js run
// Geohash grouping: nearby points share a prefix, so a prefix scan finds candidates.
const B32 = "0123456789bcdefghjkmnpqrstuvwxyz";
function geohash(lat, lon, precision) {
  let latR = [-90, 90], lonR = [-180, 180], bits = 0, bit = 0, even = true, out = "";
  while (out.length < precision) {
    const r = even ? lonR : latR, v = even ? lon : lat, mid = (r[0] + r[1]) / 2;
    if (v >= mid) { bits = bits * 2 + 1; r[0] = mid; } else { bits = bits * 2; r[1] = mid; }
    even = !even;
    if (++bit === 5) { out += B32[bits]; bits = 0; bit = 0; }
  }
  return out;
}
const places = { "cafe A": [51.5074, -0.1278], "cafe B": [51.5079, -0.1281], "deli C": [51.5155, -0.0922], "pub D": [48.8566, 2.3522] };
const byCell = {};
for (const [name, [lat, lon]] of Object.entries(places)) (byCell[geohash(lat, lon, 5)] ||= []).push(name);
console.log(byCell);
```

## 7. Deep dive: which spatial index

| Index | How | Strengths | Weaknesses |
|---|---|---|---|
| Geohash | interleaved lat/lon bits as base32 prefix | trivial in any KV store or B-tree (`LIKE 'gcpvj%'`) | uneven cell sizes by latitude; neighbour edge cases |
| Quadtree | recursively split a cell into 4 until each leaf has ≤ K points | adapts to density (small cells in cities) | in-memory structure, rebuilt on change |
| Google S2 | Hilbert curve over cube faces, 64-bit cell ids | good locality, region covering with few cells | more complex library |
| Uber H3 | hexagons at 16 resolutions | uniform neighbour distance, great for aggregates | hexagons do not nest perfectly |
| PostGIS (R-tree over GiST) | spatial index in the database | exact queries, `ST_DWithin`, KNN `<->` ordering | DB becomes the read bottleneck; replicate it |

For 200M static businesses: an in-memory quadtree or S2-cell index replicated to search nodes, or Elasticsearch/OpenSearch `geo_point` queries if you also need text search and filters in one engine. PostGIS with read replicas is a perfectly good answer at smaller scale.

## 8. Deep dive: ranking, caching, freshness

- Rank is not just distance: blend distance with rating, review count, popularity and "open now"; a 4.8-star cafe 600 m away usually beats a 3.1-star one at 200 m.
- **Caching**: round the user's location to a cell and cache results per `(cell, radius, filters)` for a few minutes; dense cities have heavy reuse.
- **Freshness**: owner edits flow through CDC into the index builder; index snapshots roll out every few minutes (blue/green swap on each node). Minutes of staleness are acceptable here.
- **Paging**: cursor carries the last (score, id) so results are stable while the user scrolls.

## 9. Bottlenecks and trade-offs

| Decision | Gain | Cost |
|---|---|---|
| Replicate a small in-memory index | no sharding, any node answers | rebuild/distribution pipeline; minutes of staleness |
| Cell + neighbours then exact filter | simple, correct at edges | over-fetch candidates in dense cells |
| Quadtree / S2 instead of fixed geohash | density-adaptive | custom code, harder to store in a plain KV |
| Edge caching by rounded location | huge read savings | results slightly off-centre for the user |
| Search engine with geo + text | one query for "sushi near me" | heavier operational footprint |

## Exercise: grid radius search

Businesses are on a flat plane in km. The grid has 1 km cells (`cell = floor(x), floor(y)`). For a query point and radius, visit every cell overlapping the bounding box `[x - r, x + r] × [y - r, y + r]`, collect the businesses in those cells as candidates, then keep those within the exact Euclidean radius. Print the number of cells visited and candidates examined, then the results sorted by distance (ties by id) with 2 decimals.

```js exercise id=sd-proximity-grid
const businesses = {
  b1: [2.9, 2.4], b2: [3.6, 2.5], b3: [1.2, 2.5], b4: [2.5, 3.6], b5: [5.0, 5.0], b6: [1.6, 1.8],
};
const grid = {};   // "cx,cy" -> [ids]
for (const [id, [x, y]] of Object.entries(businesses)) (grid[`${Math.floor(x)},${Math.floor(y)}`] ||= []).push(id);
function nearby(x, y, r) {
  // TODO return { cells, examined, results: ["b1 0.41", ...] }
  return { cells: 0, examined: 0, results: [] };
}
const out = nearby(2.5, 2.5, 1.2);
console.log("cells", out.cells, "examined", out.examined);
console.log(out.results.join(" | "));
```

```text expect id=sd-proximity-grid
cells 9 examined 5
b1 0.41 | b2 1.10 | b4 1.10 | b6 1.14
```

```js solution id=sd-proximity-grid
const businesses = {
  b1: [2.9, 2.4], b2: [3.6, 2.5], b3: [1.2, 2.5], b4: [2.5, 3.6], b5: [5.0, 5.0], b6: [1.6, 1.8],
};
const grid = {};
for (const [id, [x, y]] of Object.entries(businesses)) (grid[`${Math.floor(x)},${Math.floor(y)}`] ||= []).push(id);
function nearby(x, y, r) {
  let cells = 0; const candidates = [];
  for (let cx = Math.floor(x - r); cx <= Math.floor(x + r); cx++) {
    for (let cy = Math.floor(y - r); cy <= Math.floor(y + r); cy++) {
      cells++;
      candidates.push(...(grid[`${cx},${cy}`] || []));
    }
  }
  const results = candidates
    .map(id => [id, Math.hypot(businesses[id][0] - x, businesses[id][1] - y)])
    .filter(([, d]) => d <= r)
    .sort((a, b) => a[1] - b[1] || a[0].localeCompare(b[0]))
    .map(([id, d]) => `${id} ${d.toFixed(2)}`);
  return { cells, examined: candidates.length, results };
}
const out = nearby(2.5, 2.5, 1.2);
console.log("cells", out.cells, "examined", out.examined);
console.log(out.results.join(" | "));
```

> b3 is a candidate (its cell overlaps the box) but 1.30 km away, outside the 1.2 km circle: the exact filter matters. b2 and b4 are both 1.10 km away, so the id breaks the tie.

## Exercise: pick a geohash precision

Using the cell-size table, choose the **longest** geohash length whose smaller cell dimension is at least the search radius (fall back to 4 for anything larger than its cell). Print the length for each radius.

```js exercise id=sd-geohash-precision
const cells = [ // length -> [width km, height km]
  [4, 39.1, 19.5], [5, 4.9, 4.9], [6, 1.2, 0.61], [7, 0.153, 0.153],
];
function precisionFor(radiusKm) {
  // TODO
  return 4;
}
for (const r of [0.1, 0.5, 2, 10, 50]) console.log(r, "km ->", precisionFor(r));
```

```text expect id=sd-geohash-precision
0.1 km -> 7
0.5 km -> 6
2 km -> 5
10 km -> 4
50 km -> 4
```

```js solution id=sd-geohash-precision
const cells = [
  [4, 39.1, 19.5], [5, 4.9, 4.9], [6, 1.2, 0.61], [7, 0.153, 0.153],
];
function precisionFor(radiusKm) {
  const fits = cells.filter(([, w, h]) => Math.min(w, h) >= radiusKm);
  return fits.length ? fits[fits.length - 1][0] : 4;
}
for (const r of [0.1, 0.5, 2, 10, 50]) console.log(r, "km ->", precisionFor(r));
```

> 50 km exceeds even a length-4 cell, so the search would need more than the 8 neighbours (or a coarser length 3); real services cap the radius instead.

## Interview check

**Q: Why not just `WHERE lat BETWEEN ... AND lon BETWEEN ...`?**
> Two separate range conditions cannot both use one B-tree efficiently: the index narrows on latitude and scans a whole longitude band. A spatial key (geohash/S2 cell id) or a spatial index (R-tree/GiST) turns "near" into a few index ranges.

**Q: Why search neighbouring cells?**
> A point near the edge of its cell can be closer to points just across the border than to points in its own cell, and adjacent cells can have completely different geohash prefixes. Search the cell plus its 8 neighbours, then filter by exact distance.

**Q: Shard the geo index or replicate it?**
> 200M businesses make an index of a few GB, so replicate it in memory to every search node and scale reads horizontally. Shard by region only when the index or update rate outgrows a node.

**Q: Geohash, quadtree, S2 or H3?**
> Geohash for simplicity in any store; quadtree when density varies wildly and you can keep it in memory; S2 for precise region coverings with good locality; H3 for uniform hex aggregates (surge, heatmaps). PostGIS or a search engine's geo queries are fine when they meet the scale.

**Q: How do business edits reach search?**
> Edits go to the business database (source of truth); CDC or an outbox feeds an index builder that publishes new snapshots or incremental updates every few minutes; nodes swap atomically. Minutes of staleness are acceptable for this product.
