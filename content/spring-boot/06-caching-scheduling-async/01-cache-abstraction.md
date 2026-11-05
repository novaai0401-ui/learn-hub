---
title: The cache abstraction
description: "@Cacheable, @CachePut and @CacheEvict, default key generation, conditional caching, TTL via the provider, and the stale-data and stampede pitfalls."
minutes: 12
objectives:
  - Predict hits and misses from @Cacheable key rules
  - Keep a cache consistent with @CachePut and @CacheEvict
  - Choose a provider (Caffeine, Redis) and configure TTL
---

## Explain it like I'm 10

Caching remembers the answer to a slow method call so the next identical call is instant. Spring lets you add caching with annotations, and lets you choose where the cache lives.

Think of a maths homework helper who writes every answer they work out on a sticky note. If someone asks "what is 12 times 12?" again, they read the note instead of working it out. If the question changes, the old note must be thrown away, or they will give a wrong answer.

Tiny example: getPrice("pen") is marked @Cacheable. The first call takes 2 seconds and stores 3 coins. The next call returns 3 instantly. When the price changes, a method with @CacheEvict removes the note. Spring builds the cache key from the method's arguments unless you set one.

**Words to know**
- **Cache**: a store of saved results for reuse.
- **@Cacheable**: use a cached result if present, otherwise run the method and store the result.
- **@CachePut**: always run the method and update the cache.
- **@CacheEvict**: remove entries from the cache.
- **Cache key**: the label used to find a saved result.
- **TTL**: how long an entry lives, set by the cache provider.
- **Stale data / stampede**: an out-of-date result, and many callers rebuilding the same entry at once.

## Annotations

```java
@EnableCaching
@Configuration class CacheConfig { }

@Service
class BookService {
    @Cacheable(cacheNames = "books", key = "#id", unless = "#result == null")
    public Book find(long id) { ... }                  // miss -> call + store, hit -> skip method

    @CachePut(cacheNames = "books", key = "#book.id")
    public Book update(Book book) { ... }              // always calls, then overwrites the entry

    @CacheEvict(cacheNames = "books", key = "#id")
    public void delete(long id) { ... }

    @CacheEvict(cacheNames = "books", allEntries = true)
    @Scheduled(fixedRate = 3_600_000)
    public void flush() { }
}
```

Default key (`SimpleKeyGenerator`): no args → `SimpleKey.EMPTY`; one arg → **the arg itself**; several → `SimpleKey(a, b, …)` using
`equals/hashCode`. So a mutable or `equals`-less argument class gives you a cache that never hits.

Boot auto-configures a `CacheManager` from the classpath: Caffeine (`spring.cache.caffeine.spec=maximumSize=10000,expireAfterWrite=10m`),
Redis (`spring.cache.redis.time-to-live=10m`), or a `ConcurrentMapCacheManager` with **no eviction or TTL** as the fallback — fine
for tests, a memory leak in production.

## A model of CacheInterceptor

```java run
import java.util.*;
import java.util.function.*;

public class Main {
    static final Map<String, Map<Object, Object>> caches = new TreeMap<>();
    static int dbCalls;

    static Object cacheable(String cache, Object key, Supplier<Object> method) {
        Map<Object, Object> c = caches.computeIfAbsent(cache, k -> new LinkedHashMap<>());
        if (c.containsKey(key)) { System.out.println("hit  " + cache + "::" + key); return c.get(key); }
        System.out.println("miss " + cache + "::" + key);
        Object v = method.get();
        if (v != null) c.put(key, v);          // unless = "#result == null"
        return v;
    }
    static void evict(String cache, Object key) {
        caches.getOrDefault(cache, Map.of()).remove(key); System.out.println("evict " + cache + "::" + key);
    }

    static final Map<Long, String> db = new HashMap<>(Map.of(1L, "Dune", 2L, "Emma"));
    static Object find(long id) { return cacheable("books", id, () -> { dbCalls++; return db.get(id); }); }

    public static void main(String[] args) {
        find(1); find(1); find(2); find(3); find(3);
        db.put(1L, "Dune (2nd ed.)");
        System.out.println("stale read: " + find(1));
        evict("books", 1L);
        System.out.println("fresh read: " + find(1));
        System.out.println("db calls = " + dbCalls);
    }
}
```

`find(3)` hit the database twice: a `null` result is not cached (`unless`) — good for correctness, bad for a hostile client
hammering missing ids (cache *penetration*). And updating the DB without evicting produced a stale read.

## Pitfalls interviewers probe

* **Self-invocation** — `this.find(id)` skips the cache (module 5).
* **Cache stampede** — a hot key expires and hundreds of threads miss at once. `@Cacheable(sync = true)` lets one thread compute per key
  (local caches); for Redis add jittered TTLs or early refresh.
* **Caching entities** — detached JPA entities with lazy associations throw `LazyInitializationException` later. Cache DTOs.
* **Distributed consistency** — local Caffeine caches on 5 pods diverge after an update on one pod. Use Redis or short TTL + events.
* **Serialization** — Redis caches need serializable values; prefer JSON serializers with explicit types.

## Exercise: SimpleKey semantics

Implement `keyFor(args...)` with Spring's `SimpleKeyGenerator` rules: zero args → `"SimpleKey []"`, one arg → the arg,
more → `"SimpleKey [a,b]"`. Then count how many distinct cache entries the calls create.

```java exercise id=simple-key
import java.util.*;

public class Main {
    static Object keyFor(Object... args) {
        // TODO: implement SimpleKeyGenerator: 0 -> "SimpleKey []", 1 -> args[0], n -> "SimpleKey [" + joined with "," + "]"
        return Arrays.toString(args);
    }

    public static void main(String[] args) {
        Set<Object> entries = new LinkedHashSet<>();
        entries.add(keyFor());
        entries.add(keyFor(42L));
        entries.add(keyFor(42L));
        entries.add(keyFor("en", 42L));
        entries.add(keyFor("en", 42L));
        entries.add(keyFor("fr", 42L));
        entries.forEach(System.out::println);
        System.out.println(entries.size() + " entries");
    }
}
```

```text expect id=simple-key
SimpleKey []
42
SimpleKey [en,42]
SimpleKey [fr,42]
4 entries
```

```java solution id=simple-key
import java.util.*;

public class Main {
    static Object keyFor(Object... args) {
        if (args.length == 0) return "SimpleKey []";
        if (args.length == 1) return args[0];
        StringJoiner j = new StringJoiner(",", "SimpleKey [", "]");
        for (Object a : args) j.add(String.valueOf(a));
        return j.toString();
    }

    public static void main(String[] args) {
        Set<Object> entries = new LinkedHashSet<>();
        entries.add(keyFor());
        entries.add(keyFor(42L));
        entries.add(keyFor(42L));
        entries.add(keyFor("en", 42L));
        entries.add(keyFor("en", 42L));
        entries.add(keyFor("fr", 42L));
        entries.forEach(System.out::println);
        System.out.println(entries.size() + " entries");
    }
}
```

> **Practice in the workbench:** add `spring-boot-starter-cache`, `@EnableCaching`, and `@Cacheable("books")` on `BookService.get`.
> With `spring.jpa.show-sql=true`, call `GET /api/books/1` twice and confirm only one `select` appears. Add `@CacheEvict(cacheNames = "books", key = "#id")` to `updatePrice` and `delete`
> and verify the next read hits the database again.

## Interview check

**Q: `@Cacheable` vs `@CachePut`?**
> `@Cacheable` skips the method on a hit. `@CachePut` always runs the method and stores the result — used on updates to refresh the entry.

**Q: What is the default cache provider in Boot and why is it dangerous?**
> If no provider is on the classpath, `ConcurrentMapCacheManager`: unbounded maps, no TTL, no eviction — a slow memory leak.

**Q: How do you set a TTL?**
> In the provider, not the annotation: Caffeine spec `expireAfterWrite`, `spring.cache.redis.time-to-live`, or a `RedisCacheManagerBuilderCustomizer` per cache.

**Q: How do you avoid a cache stampede?**
> `sync = true` for single-JVM caches, request coalescing, jittered TTLs, probabilistic early refresh, or a background refresher.

**Q: Should you cache JPA entities?**
> Prefer immutable DTOs. Entities are mutable, tied to a persistence context and may have lazy proxies that fail when read later.
