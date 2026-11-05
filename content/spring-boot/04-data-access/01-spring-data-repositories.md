---
title: Spring Data repositories and derived queries
description: How an interface with no implementation becomes a working repository, how method names are parsed into queries, and when to reach for @Query, projections and paging.
minutes: 12
objectives:
  - Explain how Spring Data creates a repository implementation at runtime
  - Parse a derived query method name into a predicate
  - Choose between derived queries, @Query, projections and Specifications
---

## Explain it like I'm 10

With Spring Data, you write only an interface saying what data methods you want, and Spring creates the working code for you. It even reads method names like "findByAuthor" and turns them into database queries.

Think of a magic librarian. You hand them a card that says "find books by author, sorted by title", and they understand it without you explaining how to search the shelves.

Tiny example: interface BookRepository extends JpaRepository<Book, Long> gives you save, findById and delete for free. Adding findByAuthor(String author) makes Spring build a query that looks for that author, and a typo like findByAuthr stops the app at startup. For something complicated, you write the query yourself with @Query. Paging asks for "page 2, 20 per page".

**Words to know**
- **Repository**: an object that saves and loads data for one type.
- **Spring Data**: generates repository code from interfaces.
- **JpaRepository**: a ready-made interface with common data methods.
- **Derived query**: a query built from a method name.
- **@Query**: lets you write the query by hand.
- **Projection**: returning only some fields instead of the whole object.
- **Paging**: getting results one page at a time.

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

## Exercise 2: Pageable and Page metadata

A controller method `findAll(Pageable pageable)` receives `?page=2&size=3&sort=year,desc`. Spring Data runs one query with
`LIMIT/OFFSET` and, for a `Page`, a second `count` query; the result carries the metadata clients page with. Implement `findAll` with
the real semantics: pages are **zero-based**, `size` is clamped to `spring.data.web.pageable.max-page-size` (default **2000**),
`totalPages = ceil(total / size)`, a page past the end is **empty but keeps the totals**, and `last = !hasNext`. Sort by year
descending and break ties by title so paging is stable (an unstable sort lets rows jump between pages).

```java exercise id=page-request
import java.util.*;

record Book(String title, int year) {}

record Page(List<String> content, int number, int size, long totalElements, int totalPages, boolean first, boolean last, boolean hasNext) {
    public String toString() {
        return "page=" + number + " size=" + size + " " + content + " total=" + totalElements + " pages=" + totalPages
                + " first=" + first + " last=" + last + " hasNext=" + hasNext;
    }
}

public class Main {
    static final int MAX_PAGE_SIZE = 2000;   // spring.data.web.pageable.max-page-size default

    // GET /api/books?page=<page>&size=<size>&sort=year,desc  (title asc breaks ties, so paging is stable)
    static Page findAll(List<Book> table, int page, int size) {
        // TODO: clamp size to MAX_PAGE_SIZE, sort (year desc, title asc), slice [page*size, page*size+size),
        //       compute totalPages, first, hasNext and last = !hasNext
        return new Page(List.of(), page, size, 0, 0, true, true, false);
    }

    public static void main(String[] args) {
        List<Book> table = List.of(new Book("Emma", 1815), new Book("Dune", 1965), new Book("Neuromancer", 1984),
                new Book("Hyperion", 1989), new Book("Snow Crash", 1992), new Book("Contact", 1985), new Book("Ubik", 1969));
        System.out.println(findAll(table, 0, 3));
        System.out.println(findAll(table, 2, 3));
        System.out.println(findAll(table, 5, 3));
        System.out.println(findAll(table, 0, 5000));
    }
}
```

```text expect id=page-request
page=0 size=3 [Snow Crash(1992), Hyperion(1989), Contact(1985)] total=7 pages=3 first=true last=false hasNext=true
page=2 size=3 [Emma(1815)] total=7 pages=3 first=false last=true hasNext=false
page=5 size=3 [] total=7 pages=3 first=false last=true hasNext=false
page=0 size=2000 [Snow Crash(1992), Hyperion(1989), Contact(1985), Neuromancer(1984), Ubik(1969), Dune(1965), Emma(1815)] total=7 pages=1 first=true last=true hasNext=false
```

```java solution id=page-request
import java.util.*;

record Book(String title, int year) {}

record Page(List<String> content, int number, int size, long totalElements, int totalPages, boolean first, boolean last, boolean hasNext) {
    public String toString() {
        return "page=" + number + " size=" + size + " " + content + " total=" + totalElements + " pages=" + totalPages
                + " first=" + first + " last=" + last + " hasNext=" + hasNext;
    }
}

public class Main {
    static final int MAX_PAGE_SIZE = 2000;   // spring.data.web.pageable.max-page-size default

    // GET /api/books?page=<page>&size=<size>&sort=year,desc  (title asc breaks ties, so paging is stable)
    static Page findAll(List<Book> table, int page, int size) {
        int s = Math.min(size, MAX_PAGE_SIZE);
        List<Book> sorted = new ArrayList<>(table);
        sorted.sort(Comparator.comparingInt(Book::year).reversed().thenComparing(Book::title));
        long total = sorted.size();
        int from = (int) Math.min((long) page * s, total);
        int to = (int) Math.min((long) from + s, total);
        List<String> content = new ArrayList<>();
        for (Book b : sorted.subList(from, to)) content.add(b.title() + "(" + b.year() + ")");
        int totalPages = (int) Math.ceil((double) total / s);
        boolean hasNext = page + 1 < totalPages;
        return new Page(content, page, s, total, totalPages, page == 0, !hasNext, hasNext);
    }

    public static void main(String[] args) {
        List<Book> table = List.of(new Book("Emma", 1815), new Book("Dune", 1965), new Book("Neuromancer", 1984),
                new Book("Hyperion", 1989), new Book("Snow Crash", 1992), new Book("Contact", 1985), new Book("Ubik", 1969));
        System.out.println(findAll(table, 0, 3));
        System.out.println(findAll(table, 2, 3));
        System.out.println(findAll(table, 5, 3));
        System.out.println(findAll(table, 0, 5000));
    }
}
```

In a real controller this is `Page<BookDto> list(@PageableDefault(size = 20, sort = "year", direction = DESC) Pageable p)`.
Return a DTO page (or Spring Data's `PagedModel`, which Spring Data 3.3+ produces with `@EnableSpringDataWebSupport(pageSerializationMode = VIA_DTO)`)
rather than the raw `PageImpl`, whose JSON shape is not a stable contract. For "infinite scroll" return a `Slice`: it fetches `size + 1` rows to
know `hasNext` and skips the count query, which is expensive on large tables.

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
