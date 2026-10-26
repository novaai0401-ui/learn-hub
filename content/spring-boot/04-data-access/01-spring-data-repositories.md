---
title: Spring Data repositories and derived queries
description: How an interface with no implementation becomes a working repository, how method names are parsed into queries, and when to reach for @Query, projections and paging.
minutes: 12
objectives:
  - Explain how Spring Data creates a repository implementation at runtime
  - Parse a derived query method name into a predicate
  - Choose between derived queries, @Query, projections and Specifications
---

## An interface is enough

```java
public interface BookRepository extends JpaRepository<Book, Long> {
    List<Book> findByAuthorAndYearGreaterThanOrderByTitleAsc(String author, int year);

    @Query("select b from Book b where lower(b.title) like lower(concat('%', :q, '%'))")
    Page<Book> search(@Param("q") String q, Pageable pageable);

    List<BookSummary> findTitleSummariesBy();   // interface projection
}
```

At startup `@EnableJpaRepositories` (auto-configured by `spring-boot-starter-data-jpa`) scans for repository interfaces and,
for each one, builds a **JDK dynamic proxy**. Calls go to:

1. `SimpleJpaRepository` for CRUD methods (`save`, `findById`, `deleteAll`…). Note it is annotated `@Transactional(readOnly = true)`
   at class level, with `@Transactional` on write methods.
2. A **query lookup strategy** for your own methods: `@Query` if present, else a named query, else **derive** from the method name.

Derived queries are parsed and validated **at startup** — a typo like `findByAuthr` fails the context, not the first request.

## The name grammar

```
find|read|get|query|count|exists|delete  [Distinct] [Top<N>|First<N>]  By  <Property><Op>  (And|Or <Property><Op>)*  [OrderBy<Property>Asc|Desc]
```

Operators include `Is/Equals` (default), `GreaterThan`, `LessThan`, `Between`, `Like`, `Containing`, `StartingWith`, `In`,
`IsNull`, `True`, `IgnoreCase`. Each operator consumes zero, one or two method parameters, in order.

Here is a tiny model of the parser running against an in-memory list:

```java run
import java.util.*;
import java.util.function.*;

record Book(String title, String author, int year) {}

public class Main {
    static Object prop(Book b, String p) {
        return switch (p) { case "title" -> b.title(); case "author" -> b.author(); case "year" -> b.year();
            default -> throw new IllegalArgumentException("No property '" + p + "' found for type Book"); };
    }

    static Predicate<Book> clause(String c, Iterator<Object> args) {
        String[] ops = {"GreaterThan", "LessThan", "Containing"};
        for (String op : ops) if (c.endsWith(op)) {
            String p = decap(c.substring(0, c.length() - op.length())); Object a = args.next();
            return switch (op) {
                case "GreaterThan" -> b -> (Integer) prop(b, p) > (Integer) a;
                case "LessThan" -> b -> (Integer) prop(b, p) < (Integer) a;
                default -> b -> ((String) prop(b, p)).contains((String) a);
            };
        }
        String p = decap(c); Object a = args.next();
        return b -> prop(b, p).equals(a);
    }

    static String decap(String s) { return Character.toLowerCase(s.charAt(0)) + s.substring(1); }

    static List<Book> derive(String method, List<Book> data, Object... params) {
        String body = method.substring(method.indexOf("By") + 2);
        Iterator<Object> args = Arrays.asList(params).iterator();
        Predicate<Book> where = b -> true;
        for (String c : body.split("And")) where = where.and(clause(c, args));
        List<Book> out = new ArrayList<>();
        for (Book b : data) if (where.test(b)) out.add(b);
        return out;
    }

    public static void main(String[] args) {
        List<Book> data = List.of(new Book("Dune", "Herbert", 1965), new Book("Emma", "Austen", 1815),
                new Book("Children of Dune", "Herbert", 1976));
        System.out.println(derive("findByAuthor", data, "Herbert"));
        System.out.println(derive("findByAuthorAndYearGreaterThan", data, "Herbert", 1970));
        System.out.println(derive("findByTitleContaining", data, "Dune").size());
        try { derive("findByAuthr", data, "x"); }
        catch (IllegalArgumentException e) { System.out.println("startup failure: " + e.getMessage()); }
    }
}
```

## When to stop deriving

| Need | Use |
|---|---|
| 1–2 simple conditions | Derived method |
| Joins, fetch joins, long names, aggregates | `@Query` (JPQL) or `nativeQuery = true` |
| Only some columns | Interface/record projection (selects fewer columns — Lab 03) |
| Optional filters assembled at runtime | `Specification` / Querydsl / Query by Example |
| Large result sets | `Pageable` → `Page` (extra count query) or `Slice` (no count) |
| Bulk update | `@Modifying @Query("update …")` — bypasses the persistence context; clear it |

For the SQL each of these emits, N+1 and fetch strategies, see the **Hibernate & JPA** track.

## Exercise: the OrderBy suffix

Extend a derived-query parser to support `OrderBy<Property>Asc|Desc`. Split the name on `OrderBy` first; the left side
is the filter (keep it as equality on one property), the right side the sort.

```java exercise id=derived-orderby
import java.util.*;

record Book(String title, String author, int year) {}

public class Main {
    static Comparable<?> prop(Book b, String p) {
        return switch (p) { case "title" -> b.title(); case "author" -> b.author(); default -> b.year(); };
    }

    static List<Book> run(String method, List<Book> data, String authorArg) {
        List<Book> out = new ArrayList<>();
        for (Book b : data) if (b.author().equals(authorArg)) out.add(b);
        // TODO: if method contains "OrderBy", read e.g. "YearDesc" / "TitleAsc" and sort `out` accordingly
        return out;
    }

    public static void main(String[] args) {
        List<Book> data = List.of(new Book("Dune", "Herbert", 1965), new Book("Children of Dune", "Herbert", 1976),
                new Book("Dune Messiah", "Herbert", 1969));
        for (Book b : run("findByAuthorOrderByYearDesc", data, "Herbert")) System.out.println(b.year() + " " + b.title());
        for (Book b : run("findByAuthorOrderByTitleAsc", data, "Herbert")) System.out.println(b.title());
    }
}
```

```text expect id=derived-orderby
1976 Children of Dune
1969 Dune Messiah
1965 Dune
Children of Dune
Dune
Dune Messiah
```

```java solution id=derived-orderby
import java.util.*;

record Book(String title, String author, int year) {}

public class Main {
    static Comparable<?> prop(Book b, String p) {
        return switch (p) { case "title" -> b.title(); case "author" -> b.author(); default -> b.year(); };
    }

    @SuppressWarnings({"unchecked", "rawtypes"})
    static List<Book> run(String method, List<Book> data, String authorArg) {
        List<Book> out = new ArrayList<>();
        for (Book b : data) if (b.author().equals(authorArg)) out.add(b);
        int i = method.indexOf("OrderBy");
        if (i >= 0) {
            String sort = method.substring(i + 7);
            boolean desc = sort.endsWith("Desc");
            String p = sort.replaceAll("(Asc|Desc)$", "").toLowerCase();
            Comparator<Book> cmp = (a, b) -> ((Comparable) prop(a, p)).compareTo(prop(b, p));
            out.sort(desc ? cmp.reversed() : cmp);
        }
        return out;
    }

    public static void main(String[] args) {
        List<Book> data = List.of(new Book("Dune", "Herbert", 1965), new Book("Children of Dune", "Herbert", 1976),
                new Book("Dune Messiah", "Herbert", 1969));
        for (Book b : run("findByAuthorOrderByYearDesc", data, "Herbert")) System.out.println(b.year() + " " + b.title());
        for (Book b : run("findByAuthorOrderByTitleAsc", data, "Herbert")) System.out.println(b.title());
    }
}
```

> **Practice in the workbench:** remove `@Disabled` from `Lab03_Projection`, add `findTitleSummaries()` with the `@Query` given in
> the lab's Javadoc, and run `mvn -Dtest=Lab03* test`. Watch the console: the generated `select` lists only two columns.
> Then add `findByTitleContainingIgnoreCase` to `BookRepository` and compare its SQL with the `@Query` version.

## Interview check

**Q: Who implements a Spring Data repository interface?**
> Spring Data, at startup: a JDK dynamic proxy whose target is `SimpleJpaRepository`, plus a query executor per custom method
> (from `@Query`, a named query, or the parsed method name).

**Q: When do invalid derived query names fail?**
> At application startup, when the repository proxy is created — `PropertyReferenceException: No property 'authr' found`.

**Q: `Page` vs `Slice`?**
> `Page` runs an additional `count` query to know the total; `Slice` only fetches `size + 1` rows to know if there is a next page.
> Use `Slice` for infinite scroll over big tables.

**Q: What is the catch with `@Modifying` bulk updates?**
> They go straight to the database and bypass the persistence context, so already-loaded entities are stale. Use
> `@Modifying(clearAutomatically = true, flushAutomatically = true)` and run them inside a transaction.

**Q: Are repository methods transactional?**
> `SimpleJpaRepository` is `@Transactional(readOnly = true)` with write methods overriding to read-write. Your service-layer
> `@Transactional` should define the real unit of work so several repository calls commit or roll back together.
