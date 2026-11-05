---
title: NULL logic and WHERE predicates
description: Three-valued logic, IS NULL, COALESCE/IFNULL, NULL-safe equality, LIKE, IN, BETWEEN and operator precedence.
minutes: 12
objectives:
  - Predict how NULL behaves in comparisons, arithmetic, aggregates and ORDER BY
  - Use COALESCE, IFNULL and the NULL-safe operator
  - Write LIKE, IN and BETWEEN correctly and avoid the AND/OR precedence trap
---

## Explain it like I'm 10

NULL means "unknown" in SQL, not zero or empty. Comparing anything with unknown gives unknown, so a normal equals check never matches NULL. You need special checks and functions for it. The lesson also covers pattern matching, lists, ranges, and the order in which AND and OR are applied.

Think of asking "is the mystery box heavier than 5 kg?" when nobody has weighed it. The honest answer is "don't know", not yes or no.

Example: WHERE phone = NULL returns nothing. WHERE phone IS NULL finds pupils with no phone. COALESCE(phone, 'none') shows "none" instead. a OR b AND c means a OR (b AND c).

**Words to know**
- **NULL**: a marker for missing or unknown.
- **Three-valued logic**: true, false and unknown.
- **IS NULL / IS NOT NULL**: tests for missing values.
- **COALESCE / IFNULL**: return the first non-null value.
- **<=>**: MySQL's null-safe equality.
- **LIKE / IN / BETWEEN**: pattern match / list match / inclusive range.
- **Operator precedence**: AND is applied before OR.

## NULL is "unknown", not a value

Any comparison with `NULL` yields `NULL` (unknown), and `WHERE` keeps only rows whose
predicate is **true**. So `WHERE col = NULL` returns nothing, and so does `WHERE col <> NULL`.

```sql setup
CREATE TABLE users (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL,
  email TEXT,
  age INTEGER,
  country TEXT
);
INSERT INTO users VALUES
  (1, 'Ana',  'ana@x.io',  34, 'IN'),
  (2, 'Ben',  NULL,        NULL, 'US'),
  (3, 'Cleo', 'cleo@y.io', 28, NULL),
  (4, 'Dev',  'dev@x.io',  45, 'IN'),
  (5, 'Eva',  NULL,        19, 'DE');
```

```sql run
SELECT COUNT(*) AS total,
       COUNT(email) AS with_email,          -- COUNT(col) skips NULLs
       SUM(age) AS sum_age,                 -- NULL ignored
       AVG(age) AS avg_age,                 -- divides by 4, not 5
       MIN(country) AS min_country
FROM users;

SELECT id, name FROM users WHERE email = NULL ORDER BY id;        -- always empty
SELECT id, name FROM users WHERE email IS NULL ORDER BY id;       -- correct
SELECT id, name FROM users WHERE country <> 'IN' ORDER BY id;     -- Cleo (NULL) is excluded!
```

Three-valued logic table you must know:

| expression | result |
|---|---|
| `NULL = NULL` | NULL |
| `NULL AND FALSE` | FALSE |
| `NULL AND TRUE` | NULL |
| `NULL OR TRUE` | TRUE |
| `NOT NULL` | NULL |
| `NULL + 1`, `CONCAT('a', NULL)` | NULL |

## Replacing NULL

`COALESCE(a, b, c)` returns the first non-NULL argument (standard). `IFNULL(a, b)` is the
two-argument form in both MySQL and SQLite. `NULLIF(a, b)` returns NULL when `a = b`, which
is how you avoid division by zero: `x / NULLIF(y, 0)`.

```sql run
SELECT id, name,
       COALESCE(email, 'no-email') AS email,
       IFNULL(age, 0) AS age,
       COALESCE(country, '??') AS country
FROM users
ORDER BY id;
```

> **MySQL dialect note.** MySQL has a **NULL-safe equality operator** `<=>`: `NULL <=> NULL`
> is `1`. SQLite spells the same thing `IS` (`a IS b`). Standard SQL: `IS NOT DISTINCT FROM`.
> Portable fallback: `(a = b OR (a IS NULL AND b IS NULL))`.

```sql
SELECT * FROM users u JOIN users v ON u.country <=> v.country;   -- MySQL only
```

## NULL and ORDER BY

MySQL sorts NULL **first** in ascending order (NULL is considered lower than any value) and
last in descending. SQLite does the same. PostgreSQL does the opposite by default. To force a
position portably, sort on an `IS NULL` flag first.

```sql run
SELECT name, age FROM users ORDER BY age IS NULL, age DESC;   -- NULL last, then descending
```

## LIKE, IN, BETWEEN

- `LIKE 'a%'` : `%` any run of characters, `_` exactly one. A leading `%` prevents index use.
  MySQL `LIKE` is case-insensitive under `_ci` collations; SQLite's `LIKE` is case-insensitive
  for ASCII by default; `GLOB` and `BINARY`/`LIKE BINARY` are the case-sensitive forms.
- `IN (...)` is sugar for a chain of `OR` with equality and can use an index for each value.
  `x IN (list)` with a `NULL` in the list behaves by three-valued logic (see the anti-join lesson).
- `BETWEEN a AND b` is **inclusive** on both ends. For dates/times prefer
  `col >= '2024-01-01' AND col < '2024-02-01'` so you never miss `23:59:59.5`.

```sql run
SELECT id, name FROM users WHERE name LIKE '_e%' ORDER BY id;          -- second letter e
SELECT id, name FROM users WHERE country IN ('IN', 'DE') ORDER BY id;
SELECT id, name, age FROM users WHERE age BETWEEN 28 AND 34 ORDER BY id;
```

## Precedence: AND binds tighter than OR

`WHERE country = 'IN' OR country = 'US' AND age > 40` means
`country = 'IN' OR (country = 'US' AND age > 40)`. Always parenthesise mixed `AND`/`OR`.

```sql run
SELECT id, name FROM users WHERE (country = 'IN' OR country = 'US') AND age > 40 ORDER BY id;
SELECT id, name FROM users WHERE country = 'IN' OR country = 'US' AND age > 40 ORDER BY id;
```

## Exercise: users outside India, including unknown country

Return `id` and `name` of every user whose country is **not** `'IN'`, treating an unknown
country as "not IN". Order by id.

```sql exercise id=not-india
-- TODO: fix the NULL trap: Cleo (country NULL) must appear
SELECT id, name FROM users WHERE country <> 'IN' ORDER BY id;
```

```text expect id=not-india
id	name
2	Ben
3	Cleo
5	Eva
```

```sql solution id=not-india
SELECT id, name
FROM users
WHERE country <> 'IN' OR country IS NULL
ORDER BY id;
```

## Interview check

- **Why does `WHERE col <> 'x'` drop rows where `col` is NULL?**
  > `NULL <> 'x'` evaluates to NULL (unknown), and WHERE keeps only TRUE. Add `OR col IS NULL` or use COALESCE.
- **`COUNT(*)` vs `COUNT(col)` vs `COUNT(DISTINCT col)`?**
  > `COUNT(*)` counts rows; `COUNT(col)` counts non-NULL values; `COUNT(DISTINCT col)` counts distinct non-NULL values.
- **How does `AVG` treat NULL?**
  > Ignores it in both the sum and the count. If you want NULL counted as zero, average `COALESCE(col, 0)`.
- **What is `<=>` in MySQL?**
  > The NULL-safe equality operator: returns 1 when both sides are NULL, 0 when exactly one is. Equivalent to SQLite `IS` and standard `IS NOT DISTINCT FROM`.
- **Is `BETWEEN` inclusive, and why is it risky for timestamps?**
  > Inclusive on both ends. `BETWEEN '2024-01-01' AND '2024-01-31'` misses anything after midnight on the 31st; use a half-open range `>= start AND < next_start`.
