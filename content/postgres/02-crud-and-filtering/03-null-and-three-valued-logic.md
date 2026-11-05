---
title: NULL and three-valued logic
description: NULL is not a value; it is "unknown". Every SQL bug involving NULL comes from forgetting that.
minutes: 14
objectives:
  - Evaluate expressions under three-valued logic (true / false / unknown)
  - Use IS NULL, IS DISTINCT FROM, COALESCE and NULLIF
  - Explain how NULL affects WHERE, aggregates, UNIQUE and NOT IN
---

## Explain it like I'm 10

NULL means "we do not know". It is not zero and not an empty word. Because it is unknown, comparing anything with NULL gives "unknown" too, not yes or no. Many SQL bugs come from forgetting this.

Imagine a quiz where one student's score is missing. Is the missing score equal to 7? You cannot say yes, and you cannot say no. You can only say "I don't know". Postgres answers the same way, and WHERE only keeps rows whose answer is a clear yes.

Tiny example: three pets have weights 4, 6 and NULL. "Weight not equal to 4" returns only the 6, because the unknown one might be 4. The average is 5, since the unknown is skipped, yet counting all rows still says 3.

**Words to know**
- **NULL**: a marker for a missing or unknown value.
- **Three-valued logic**: answers can be true, false or unknown.
- **IS NULL**: the correct way to test for a missing value.
- **NOT IN trap**: if the list contains a NULL, NOT IN returns nothing at all.
- **Aggregate**: a function like sum or average that combines many rows.
- **COALESCE**: returns the first value that is not missing.
- **NULLIF**: turns a chosen value into NULL, often to avoid dividing by zero.

## NULL compared to anything is NULL

```sql setup
CREATE TABLE contacts (
  id int PRIMARY KEY, name text NOT NULL, phone text, email text, score int
);
INSERT INTO contacts VALUES
  (1, 'Ann',  '555-1',  'ann@x.io',  10),
  (2, 'Bob',  NULL,     'bob@x.io',  NULL),
  (3, 'Cid',  '555-3',  NULL,        7),
  (4, 'Dee',  NULL,     NULL,        0);
```

```sql run
SELECT NULL = NULL      AS eq,
       NULL <> NULL     AS neq,
       NULL = 1         AS eq_one,
       NULL IS NULL     AS is_null,
       1 + NULL         AS plus,
       'a' || NULL      AS concat,
       NULL IS DISTINCT FROM NULL AS distinct_from;
```

Every comparison with NULL yields NULL (unknown), which is why `WHERE phone = NULL` returns nothing.
Use `IS NULL` / `IS NOT NULL`, or `IS [NOT] DISTINCT FROM`, which treats two NULLs as equal.

## Truth tables

| a | b | a AND b | a OR b | NOT a |
|---|---|---|---|---|
| true | NULL | **NULL** | true | false |
| false | NULL | false | **NULL** | true |
| NULL | NULL | NULL | NULL | NULL |

`WHERE` keeps a row only when the predicate is **true**. Unknown rows are dropped, which makes
`NOT` dangerous:

```sql run
SELECT name, phone FROM contacts WHERE phone = '555-1'  ORDER BY id;     -- Ann
SELECT name, phone FROM contacts WHERE phone <> '555-1' ORDER BY id;     -- Cid only: Bob and Dee are UNKNOWN, not "not equal"
SELECT name, phone FROM contacts WHERE phone IS DISTINCT FROM '555-1' ORDER BY id;  -- Bob, Cid, Dee
```

## The NOT IN trap

```sql run
SELECT name FROM contacts WHERE score NOT IN (10, 7) ORDER BY id;          -- Dee (Bob's NULL score is dropped)
SELECT name FROM contacts WHERE score NOT IN (SELECT score FROM contacts WHERE id <> 4) ORDER BY id;
-- The subquery contains a NULL (Bob), so x NOT IN (10, NULL, 7) is never true: ZERO rows
```

`x NOT IN (a, b, NULL)` expands to `x <> a AND x <> b AND x <> NULL`; the last term is unknown, so the
whole thing is never true. Use `NOT EXISTS` instead (joins module).

## Aggregates skip NULL, count(*) does not

```sql run
SELECT count(*)      AS rows_total,
       count(score)  AS rows_with_score,
       sum(score)    AS total_score,
       avg(score)    AS avg_ignoring_null,     -- 17 / 3
       avg(coalesce(score, 0)) AS avg_treating_null_as_zero   -- 17 / 4
FROM contacts;
```

## COALESCE and NULLIF

`COALESCE(a, b, c)` returns the first non-NULL argument. `NULLIF(a, b)` returns NULL when `a = b`
(the idiom for avoiding division by zero).

```sql run
SELECT name,
       coalesce(phone, email, 'no contact') AS reach,
       score / nullif(score, 0)             AS safe_ratio      -- NULL instead of division-by-zero error
FROM contacts
ORDER BY id;
```

## Exercise: fill the gaps

Return `id, name, contact` where `contact` is the email if present, otherwise the phone, otherwise
the literal `'-'`. Order by id.

```sql exercise id=coalesce
SELECT id, name,
       name AS contact -- TODO
FROM contacts
ORDER BY id;
```

```text expect id=coalesce
id	name	contact
1	Ann	ann@x.io
2	Bob	bob@x.io
3	Cid	555-3
4	Dee	-
```

```sql solution id=coalesce
SELECT id, name,
       coalesce(email, phone, '-') AS contact
FROM contacts
ORDER BY id;
```

## Exercise: not-equal that keeps NULLs

Return the names of all contacts whose `score` is not 10, **including** those with an unknown score,
ordered by id. Use `IS DISTINCT FROM`.

```sql exercise id=distinctfrom
SELECT name FROM contacts
-- TODO
;
```

```text expect id=distinctfrom
name
Bob
Cid
Dee
```

```sql solution id=distinctfrom
SELECT name FROM contacts
WHERE score IS DISTINCT FROM 10
ORDER BY id;
```

## Interview check

- **Why does `WHERE col <> 'x'` not return rows where col is NULL?**
  > `NULL <> 'x'` evaluates to unknown, and WHERE only keeps rows where the predicate is true.
  > Use `col IS DISTINCT FROM 'x'` or `col <> 'x' OR col IS NULL`.
- **What does `SELECT count(*), count(col), count(DISTINCT col)` tell you about NULL?**
  > `count(*)` counts rows; `count(col)` counts non-NULL values; `count(DISTINCT col)` counts distinct
  > non-NULL values. All other aggregates (sum, avg, max) ignore NULL too.
- **Explain the `NOT IN` null trap.**
  > If the list or subquery yields any NULL, `x NOT IN (...)` can never be true (it is false or
  > unknown), so the query returns zero rows silently. `NOT EXISTS` has no such problem.
- **What is `NULLIF` typically used for?**
  > Guarding division: `total / NULLIF(count, 0)` returns NULL instead of raising division by zero.
- **Does a UNIQUE constraint consider two NULLs duplicates?**
  > No (by default): NULLs are distinct. `UNIQUE NULLS NOT DISTINCT` (PG15) changes that.
