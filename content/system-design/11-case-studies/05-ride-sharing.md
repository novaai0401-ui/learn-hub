---
title: "Case study: ride sharing (Uber-style)"
description: Real-time driver locations, geospatial indexing with geohash/H3, matching, trip state machines and surge, with consistency where it matters.
minutes: 17
objectives:
  - Ingest high-rate location updates and index them geospatially
  - Match riders to drivers with nearby search and offer/accept flow
  - Model the trip lifecycle as a state machine with strong consistency on assignment
---

## Explain it like I'm 10

This case study designs a ride-sharing app like Uber: tracking millions of drivers on a map, finding the nearest ones to a rider, making sure only one driver gets each trip, and following the trip from start to finish.

Think of a town map divided into numbered squares. Every few seconds each driver says "I'm in square 42". To find drivers near you, look in your square and its neighbours, because someone just across the line may be closer than someone at the far side of your own square. When a driver says yes to a trip, it is like grabbing the last chair: only the first grab counts.

Tiny example: two matchers try to give driver Dan to trip 1 and trip 2 at the same moment. The rule "assign only if Dan has no trip yet" lets trip 1 win and trip 2 fails, so it picks another driver.

Words to know:
- **Geospatial index**: a structure for quickly finding things near a location.
- **Geohash**: a short code for a map square; nearby places usually share a prefix.
- **Quadtree / H3**: other ways of cutting a map into cells (squares, hexagons).
- **Haversine distance**: the formula for distance between two points on a globe.
- **Matching**: choosing which driver gets an offer for a ride.
- **State machine**: a set of allowed states (requested, accepted, on trip, done) and moves between them.
- **Compare-and-set**: an update that only succeeds if the value is still what you expected.
- **Surge**: raising prices when demand is much higher than supply in an area.

## Requirements

Rider requests a ride, sees ETA and price; nearby drivers get offers; one accepts; live tracking; payment at the end. 5M active drivers sending location every 4 s ≈ 1.25M updates/s; match in < 1 s p99; a driver must never be assigned two trips.

## Architecture

```text
driver app --(location every 4s, UDP-ish/WebSocket)--> location ingest -> in-memory geo index (sharded by cell)
                                                                   \-> Kafka (history, ETA models)
rider app -> trip service (state machine, SQL) -> matching service -> geo index: drivers in cells near pickup
                                                  -> offer to best driver (timeout 10s) -> accept -> assign (conditional write)
pricing/surge: demand/supply per cell per minute (stream processing)
```

## Geospatial indexing

- **Geohash:** interleave lat/lon bits into a base32 string; nearby points share prefixes (mostly; edges need neighbour cells).
- **Quadtree:** adaptive subdivision; dense cities get small cells.
- **H3** (Uber's open-source hexagonal grid): uniform neighbour distances, good for surge and supply/demand.
- Redis `GEOADD`/`GEOSEARCH` use geohash-encoded sorted sets; fine for moderate scale.

Location updates are ephemeral: keep the latest in memory (driver → cell, cell → drivers), with TTL so stale drivers disappear. Persist history asynchronously.

```js run
// Geohash encoding (standard base32), and why neighbours matter.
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
console.log("London Eye      ", geohash(51.5033, -0.1196, 7));
console.log("Westminster Br. ", geohash(51.5008, -0.1218, 7));
console.log("Greenwich (0.0) ", geohash(51.4779, -0.0015, 6), "vs just east", geohash(51.4779, 0.0015, 6));
```

The last line shows two points ~200 m apart with different prefixes at the prime meridian: always search the cell **and its neighbours**.

## Trip state machine and consistency

```text
REQUESTED -> MATCHING -> DRIVER_ASSIGNED -> ARRIVED -> IN_PROGRESS -> COMPLETED -> PAID
      \-> CANCELLED (from several states, with rules and fees)
```

Assignment must be atomic: `UPDATE drivers SET trip_id = :t WHERE id = :d AND trip_id IS NULL` (or a conditional write / lease in the geo index). Locations can be eventually consistent; assignment and payment cannot.

## Exercise: nearest drivers

Implement `nearest(pickup, drivers, k)` using the haversine distance (Earth radius 6371 km), returning the `k` closest available drivers with distances in km (2 decimals).

```js exercise id=sd-nearest
const drivers = [
  { id: "d1", lat: 51.5033, lon: -0.1196, available: true },
  { id: "d2", lat: 51.5136, lon: -0.0890, available: true },
  { id: "d3", lat: 51.5010, lon: -0.1420, available: false },
  { id: "d4", lat: 51.4975, lon: -0.1357, available: true },
];
function haversine(a, b) {
  // TODO
  return 0;
}
function nearest(p, ds, k) {
  // TODO
  return [];
}
console.log(nearest({ lat: 51.5007, lon: -0.1246 }, drivers, 2));
```

```text expect id=sd-nearest
[
  {
    "id": "d1",
    "km": 0.45
  },
  {
    "id": "d4",
    "km": 0.85
  }
]
```

```js solution id=sd-nearest
const drivers = [
  { id: "d1", lat: 51.5033, lon: -0.1196, available: true },
  { id: "d2", lat: 51.5136, lon: -0.0890, available: true },
  { id: "d3", lat: 51.5010, lon: -0.1420, available: false },
  { id: "d4", lat: 51.4975, lon: -0.1357, available: true },
];
function haversine(a, b) {
  const rad = x => x * Math.PI / 180;
  const dLat = rad(b.lat - a.lat), dLon = rad(b.lon - a.lon);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLon / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(h));
}
function nearest(p, ds, k) {
  return ds.filter(d => d.available)
    .map(d => ({ id: d.id, km: Number(haversine(p, d).toFixed(2)) }))
    .sort((a, b) => a.km - b.km).slice(0, k);
}
console.log(nearest({ lat: 51.5007, lon: -0.1246 }, drivers, 2));
```

## Exercise: atomic assignment

Two matchers try to assign the same driver concurrently. Implement `assign(driverId, tripId)` as a compare-and-set that succeeds only if the driver has no trip. Print both results and the final owner.

```js exercise id=sd-assign-cas
const drivers = { d1: { trip: null } };
function assign(driverId, tripId) {
  // TODO
  drivers[driverId].trip = tripId; return true;
}
console.log(assign("d1", "t1"), assign("d1", "t2"), drivers.d1.trip);
```

```text expect id=sd-assign-cas
true false t1
```

```js solution id=sd-assign-cas
const drivers = { d1: { trip: null } };
function assign(driverId, tripId) {
  if (drivers[driverId].trip !== null) return false;
  drivers[driverId].trip = tripId; return true;
}
console.log(assign("d1", "t1"), assign("d1", "t2"), drivers.d1.trip);
```

## Interview check

**Q: How do you store 1M+ location updates per second?**
> Do not write them to a database synchronously: keep the latest position in sharded in-memory geo indexes (by cell), with TTL, and stream the raw updates to Kafka for history and analytics.

**Q: Geohash vs quadtree vs H3?**
> Geohash is simple (string prefixes, works in KV stores) but has edge effects and varying cell shapes. Quadtrees adapt to density. H3 hexagons have uniform neighbour distance, ideal for aggregations like surge and supply.

**Q: How do you avoid double-assigning a driver?**
> An atomic conditional write (compare-and-set) or a short lease on the driver in the matching service; the offer/accept flow uses timeouts and only the CAS winner proceeds.

**Q: Which parts need strong consistency?**
> Driver assignment, trip state transitions, pricing quotes accepted by the rider and payments. Locations, ETAs and surge maps are eventually consistent.

**Q: How would you compute surge pricing?**
> Stream processing of requests (demand) and available drivers (supply) per H3 cell per minute, smoothed and capped, published to the pricing service; quotes are locked with an expiry when shown.
