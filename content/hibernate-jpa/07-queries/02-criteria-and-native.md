---
title: Criteria API, Specifications and native queries
description: Building dynamic filters type-safely, and when native SQL (window functions, CTEs, upserts) is the right call.
minutes: 13
objectives:
  - Build a dynamic query with CriteriaBuilder or Spring Data Specifications
  - Map native query results to entities or DTOs
  - Know what native queries do to flushing and portability
---

## Explain it like I'm 10

Sometimes a query depends on what the user chose to filter, so you build it piece by piece in code. The Criteria API does this safely. Other times you need database features JPQL does not have, so you write plain SQL as a native query.

Think of building a sandwich order on a screen. Only add "no onions" if they ticked the box, only add "extra cheese" if they asked. Criteria is building the order from ticked boxes. A native query is going into the kitchen and making something not on the menu, using the kitchen's own tools.

Tiny example: if the user set minYear 2010, add published >= 2010; if they also set maxPrice 4500, add price_cents <= 4500. With nothing filled in, no conditions at all. A native query uses a window function to rank each author's books by price.

**Words to know**
- **Criteria API**: Java code that builds queries object by object.
- **CriteriaBuilder / Predicate**: the builder, and a single condition.
- **Dynamic filter**: conditions added only when needed.
- **Type-safe**: mistakes are caught by the compiler.
- **Native query**: a plain SQL query run through JPA.
- **Window function / CTE / upsert**: SQL features such as ranking, WITH steps, and insert-or-update.
- **Specification**: Spring Data's reusable wrapper around Criteria predicates.

## Criteria for dynamic filters

When predicates depend on user input, concatenating JPQL strings is error-prone. Criteria builds the query as objects:

```java
CriteriaBuilder cb = em.getCriteriaBuilder();
CriteriaQuery<Book> q = cb.createQuery(Book.class);
Root<Book> b = q.from(Book.class);
List<Predicate> ps = new ArrayList<>();
if (minYear != null) ps.add(cb.ge(b.get(Book_.published), minYear));     // metamodel: compile-time safety
if (maxPrice != null) ps.add(cb.le(b.get(Book_.priceCents), maxPrice));
q.where(ps.toArray(Predicate[]::new)).orderBy(cb.asc(b.get(Book_.id)));
```

Spring Data wraps this in `Specification<T>`; compose with `where(a).and(b)` and call `repo.findAll(spec, pageable)`.
Querydsl and jOOQ are popular alternatives.

```sql setup
CREATE TABLE book (id BIGINT PRIMARY KEY, title VARCHAR(200) NOT NULL, price_cents INT NOT NULL, published INT NOT NULL, author_id BIGINT NOT NULL);
INSERT INTO book VALUES
  (10, 'Clean Code', 3500, 2008, 1),
  (11, 'Clean Architecture', 3200, 2017, 1),
  (12, 'Effective Java', 4500, 2018, 2),
  (13, 'DDD', 5500, 2003, 3),
  (14, 'Refactoring', 4800, 2018, 4),
  (15, 'PoEAA', 5200, 2002, 4);
```

```sql run
-- minYear = 2010, maxPrice = null -> only one predicate is added
SELECT b.id, b.title FROM book b WHERE b.published >= 2010 ORDER BY b.id;
```

### Exercise: compose Specifications

A `Specification` returns `null` when its filter is absent, and `and` skips nulls. The plain-Java model below builds the
WHERE clause the same way. Complete `and` so null specs are skipped, then print the clause for `minYear=2010, maxPrice=null`
and for both filters set.

```java exercise id=spec-compose
import java.util.*;
import java.util.function.*;

public class SpecCompose {
    interface Spec { String toPredicate(); }
    static Spec minYear(Integer y) { return y == null ? null : () -> "b.published >= " + y; }
    static Spec maxPrice(Integer p) { return p == null ? null : () -> "b.price <= " + p; }

    static String and(Spec... specs) {
        List<String> parts = new ArrayList<>();
        for (Spec s : specs) {
            // TODO: skip null specs
            parts.add(s == null ? "null" : s.toPredicate());
        }
        return parts.isEmpty() ? "(no where)" : "where " + String.join(" and ", parts);
    }
    public static void main(String[] args) {
        System.out.println(and(minYear(2010), maxPrice(null)));
        System.out.println(and(minYear(2010), maxPrice(40)));
    }
}
```

```text expect id=spec-compose
where b.published >= 2010
where b.published >= 2010 and b.price <= 40
```

```java solution id=spec-compose
import java.util.*;
import java.util.function.*;

public class SpecCompose {
    interface Spec { String toPredicate(); }
    static Spec minYear(Integer y) { return y == null ? null : () -> "b.published >= " + y; }
    static Spec maxPrice(Integer p) { return p == null ? null : () -> "b.price <= " + p; }

    static String and(Spec... specs) {
        List<String> parts = new ArrayList<>();
        for (Spec s : specs) {
            if (s != null) parts.add(s.toPredicate());
        }
        return parts.isEmpty() ? "(no where)" : "where " + String.join(" and ", parts);
    }
    public static void main(String[] args) {
        System.out.println(and(minYear(2010), maxPrice(null)));
        System.out.println(and(minYear(2010), maxPrice(40)));
    }
}
```

In Spring Data: `repo.findAll(Specification.where(minYear(y)).and(maxPrice(p)), pageable)`, where each factory returns
`(root, q, cb) -> cb.greaterThanOrEqualTo(root.get("published"), y)` or `null`.

## Native queries

Use SQL directly for things JPQL cannot express well: window functions, CTEs, `ON CONFLICT`, full-text search, JSON operators.

```java
@Query(value = """
    select id, title, rank() over (partition by author_id order by price_cents desc) as rnk
    from book order by author_id, rnk""", nativeQuery = true)
List<BookRank> ranks();      // interface projection
```

```sql run
SELECT author_id, title, rank() OVER (PARTITION BY author_id ORDER BY price_cents DESC) AS rnk
FROM book
ORDER BY author_id, rnk;
```

Costs: not portable; result mapping is manual (`@SqlResultSetMapping`, interface projections, or `addEntity`); and Hibernate
cannot tell which tables a native query touches, so in AUTO mode it flushes the whole persistence context first
(unless you declare `addSynchronizedEntityClass`).

## Exercise: dynamic filter with both inputs

For `minYear = 2005` and `maxPrice = 4500`, write the SQL the Criteria query generates, returning `id`, `title`, ordered by id.

```sql exercise id=criteria-both
-- TODO
SELECT 1;
```

```text expect id=criteria-both
id	title
10	Clean Code
11	Clean Architecture
12	Effective Java
```

```sql solution id=criteria-both
SELECT b.id, b.title FROM book b WHERE b.published >= 2005 AND b.price_cents <= 4500 ORDER BY b.id;
```

## Exercise: most expensive book per author (native)

Using a window function, return `author_id`, `title` for the top-priced book of each author, ordered by author_id.

```sql exercise id=native-top
-- TODO: row_number() over (...) in a subquery
SELECT 1;
```

```text expect id=native-top
author_id	title
1	Clean Code
2	Effective Java
3	DDD
4	PoEAA
```

```sql solution id=native-top
SELECT author_id, title FROM (
  SELECT author_id, title, row_number() OVER (PARTITION BY author_id ORDER BY price_cents DESC) AS rn
  FROM book
) t
WHERE rn = 1
ORDER BY author_id;
```

## Interview check

**Q: When would you use Criteria over JPQL?**
> For dynamic queries whose predicates depend on input; with the static metamodel it is type-safe and refactor-friendly.

**Q: When use a native query?**
> For database-specific features (window functions, CTEs, upserts, JSON/full-text) or tuned SQL; accept the loss of portability.

**Q: Side effect of running a native query in a transaction with pending changes?**
> Hibernate flushes the entire persistence context first because it cannot know the affected tables.

**Q: How do you map native results without an entity?**
> Interface or record projections in Spring Data, `@SqlResultSetMapping` with `@ConstructorResult`, or Hibernate's `TupleTransformer`.

**Q: How do Spring Data Specifications relate to the Criteria API?**
> A `Specification<T>` is a lambda `(root, query, cb) -> Predicate`. `JpaSpecificationExecutor.findAll(spec)` builds one `CriteriaQuery` and ANDs/ORs specs together, so optional filters compose without string concatenation.
