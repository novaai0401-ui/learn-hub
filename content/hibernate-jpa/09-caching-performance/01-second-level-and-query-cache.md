---
title: Second-level cache and query cache
description: What the L2 cache stores, concurrency strategies, why the query cache is often a trap, and how it differs from the first-level cache.
minutes: 13
objectives:
  - Contrast L1 (per persistence context) and L2 (per EntityManagerFactory) caches
  - Configure @Cacheable entities with a concurrency strategy
  - Explain query-cache invalidation and when it backfires
---

## Explain it like I'm 10

Hibernate has two cache levels. The first is private to one unit of work. The second level is shared across the whole app, so entities loaded once can be reused by everyone. The query cache stores query results, and is often more trouble than help.

Think of a classroom. The first-level cache is a pupil's own desk: only they use it, and it is cleared at the end of the lesson. The second-level cache is the class bookshelf: everyone can grab a book there instead of going to the library. The query cache is a note saying "page 1 answers are books 3, 5, 7", which is wrong the moment any book changes.

Tiny example: two separate requests both find Country "DE". With the second-level cache, only the first runs SQL. Hit and miss counters show how well it works.

Where the picture stops working: Hibernate does not keep a wrong note; any change to the table throws away every cached query on it, which is why busy tables make the query cache useless.

**Words to know**
- **First-level cache**: the persistence context, one per session.
- **Second-level (L2) cache**: a shared cache across sessions.
- **Concurrency strategy**: read-only, read-write, nonstrict or transactional rules for updating cached data.
- **Cache region**: a named area of the cache, often one per entity.
- **Query cache**: caches the ids a query returned.
- **Hit / miss**: found in the cache, or not.
- **Invalidation**: clearing cached data when it changes.

## Two levels

| | First-level | Second-level |
|---|---|---|
| Scope | one EntityManager / transaction | whole EntityManagerFactory (JVM, or a cluster with a distributed provider) |
| On by default | yes, cannot be disabled | no, needs a provider (Ehcache/JCache, Infinispan, Hazelcast) |
| Stores | managed instances | disassembled state ("dehydrated" column values), not objects |
| Hit for | `find`, lazy loads by id | `find`, lazy loads by id, collection caches, cached queries |

```java
@Entity
@Cacheable
@org.hibernate.annotations.Cache(usage = CacheConcurrencyStrategy.READ_WRITE)
public class Country { @Id String code; String name; }
```

```properties
spring.jpa.properties.hibernate.cache.use_second_level_cache=true
spring.jpa.properties.hibernate.cache.region.factory_class=jcache
spring.jpa.properties.jakarta.persistence.sharedCache.mode=ENABLE_SELECTIVE
```

Strategies: `READ_ONLY` (reference data, fastest), `NONSTRICT_READ_WRITE` (rare updates, tolerate brief staleness),
`READ_WRITE` (soft locks, consistent), `TRANSACTIONAL` (JTA providers).

## What hits the database

```java run
import java.util.*;

public class TwoLevelCache {
    static Map<String, String> l2 = new HashMap<>();   // shared across transactions
    static int dbHits = 0;

    static String find(Map<String, String> l1, String code) {
        if (l1.containsKey(code)) return l1.get(code);
        String v = l2.get(code);
        if (v == null) { dbHits++; v = "Country(" + code + ")"; l2.put(code, v); }
        l1.put(code, v);
        return v;
    }

    public static void main(String[] args) {
        Map<String, String> tx1 = new HashMap<>();
        find(tx1, "DE"); find(tx1, "DE"); find(tx1, "FR");
        Map<String, String> tx2 = new HashMap<>();       // new transaction, empty L1
        find(tx2, "DE"); find(tx2, "IT");
        System.out.println("database hits: " + dbHits);   // DE, FR, IT
    }
}
```

## Measuring hits and misses

Turn on `spring.jpa.properties.hibernate.generate_statistics=true` (test or staging; it has a small cost) and read:

```java
Statistics stats = emf.unwrap(SessionFactory.class).getStatistics();
stats.getSecondLevelCacheHitCount();   // served from L2, no SELECT
stats.getSecondLevelCacheMissCount();  // looked in L2, then went to the DB
stats.getSecondLevelCachePutCount();   // loaded rows stored in L2
stats.getCacheRegionStatistics("dev.learnhub.Country").getHitCount();
```

The model counts them for three `find` calls in fresh sessions (`DE`, `DE`, `FR`):

```java run
import java.util.*;

public class CacheStats {
    static Map<String, String> l2 = new HashMap<>();
    static int hits, misses, puts;
    static String find(String code) {
        Map<String, String> l1 = new HashMap<>();       // new session every call
        String v = l2.get(code);
        if (v != null) { hits++; return v; }
        misses++;
        v = "Country(" + code + ")";                    // SELECT
        l2.put(code, v); puts++;
        l1.put(code, v);
        return v;
    }
    public static void main(String[] args) {
        for (String c : List.of("DE", "DE", "FR")) find(c);
        System.out.println("hit=" + hits + " miss=" + misses + " put=" + puts);
        System.out.printf("hit ratio=%.2f%n", hits / (double) (hits + misses));
    }
}
```

A low hit ratio on a cached region means the data is too volatile or too large to be worth caching.

## The query cache

`hibernate.cache.use_query_cache=true` plus `setHint("org.hibernate.cacheable", true)` caches the **ids** a query returned,
keyed by query + parameters. Entities are then resolved through the L2 cache. Pitfalls:

* **Any** insert/update/delete on a table invalidates **every** cached query touching it (timestamps region). Write-heavy tables: useless churn.
* Caching a query whose entities are not L2-cached causes N+1 on each hit.
* Bulk JPQL and native updates invalidate whole regions.

Use it for read-mostly reference queries; for everything else prefer an application cache (`@Cacheable` in Spring) over DTOs.

```sql setup
CREATE TABLE country (code VARCHAR(2) PRIMARY KEY, name VARCHAR(60) NOT NULL);
INSERT INTO country VALUES ('DE', 'Germany'), ('FR', 'France'), ('IT', 'Italy');
```

```sql run
-- transaction 1: find(Country,"DE") misses L1 and L2
SELECT c.code, c.name FROM country c WHERE c.code = 'DE' ORDER BY c.code;
-- transaction 2: find(Country,"DE") -> served from L2, no SQL at all
```

## Exercise: SQL with an L2 cache

With `Country` cached READ_WRITE and an empty cache: tx1 runs `find("DE")`, `find("FR")`; tx2 runs `find("FR")`, `find("IT")`.
Write only the SELECTs that reach the database, in order (`SELECT c.code, c.name FROM country c WHERE c.code = ? ORDER BY c.code;`).

```sql exercise id=l2-hits
-- TODO
SELECT c.code, c.name FROM country c WHERE c.code = 'DE' ORDER BY c.code;
```

```text expect id=l2-hits
code	name
DE	Germany
code	name
FR	France
code	name
IT	Italy
```

```sql solution id=l2-hits
SELECT c.code, c.name FROM country c WHERE c.code = 'DE' ORDER BY c.code;
SELECT c.code, c.name FROM country c WHERE c.code = 'FR' ORDER BY c.code;
SELECT c.code, c.name FROM country c WHERE c.code = 'IT' ORDER BY c.code;
```

## Interview check

**Q: Difference between first- and second-level cache?**
> L1 is the per-EntityManager identity map, always on. L2 is optional, shared across sessions, stores dehydrated entity state and needs a provider.

**Q: Does the L2 cache serve JPQL queries?**
> No. Queries always run SQL unless the query cache is on; L2 serves lookups by id (`find`, lazy loads, cached collections).

**Q: Why is the query cache often harmful?**
> Any write to an involved table invalidates all its cached queries, and cached ids without L2-cached entities cause N+1. It only pays off for read-mostly data.

**Q: What entities are good L2 candidates?**
> Read-mostly reference data (countries, currencies, configuration) with few writes and many id lookups.

**Q: How do you prove the L2 cache is working?**
> Enable `hibernate.generate_statistics` and read `getSecondLevelCacheHitCount/MissCount/PutCount`; a second `find` in a new session should be a hit with no SELECT in the log.
