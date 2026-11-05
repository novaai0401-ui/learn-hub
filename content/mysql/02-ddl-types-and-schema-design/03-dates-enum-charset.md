---
title: DATETIME vs TIMESTAMP, ENUM, charset and collation
description: Temporal types and time zones, the ENUM trap, utf8 vs utf8mb4, and how collation changes comparisons.
minutes: 12
objectives:
  - Choose between DATETIME and TIMESTAMP and explain the time-zone difference
  - Argue for and against ENUM
  - Explain utf8mb4, collation suffixes and case-insensitive comparison
---

## Explain it like I'm 10

MySQL has several types for dates and times; some store the clock time as written, others convert it based on time zones. ENUM restricts a column to a fixed list of words but has traps when the list changes. Character sets decide which characters can be stored, and collation decides how text is compared and sorted, for example whether "a" equals "A".

Think of writing a party time on an invitation. DATETIME is writing "3 pm" on the card. TIMESTAMP is writing "3 pm London time" and having it shown as local time for each guest.

Example: with a case-insensitive collation, WHERE name = 'ana' finds "Ana". Old utf8 cannot store emoji; utf8mb4 can.

**Words to know**
- **DATETIME**: a date and time stored as written, without time zone conversion.
- **TIMESTAMP**: stored in UTC and converted using the session time zone; limited range.
- **ENUM**: a column limited to listed string values, stored as numbers.
- **Character set**: which characters can be stored, like utf8mb4.
- **Collation**: rules for comparing and sorting text.
- **Case-insensitive (_ci)**: collation where "a" and "A" compare equal.

## Temporal types

| Type | Bytes | Range | Time zone |
|---|---|---|---|
| `DATE` | 3 | 1000-01-01 .. 9999-12-31 | none |
| `DATETIME` | 5 (+fractional) | 1000 .. 9999 | **stored as written**, no conversion |
| `TIMESTAMP` | 4 (+fractional) | 1970-01-01 .. **2038-01-19** UTC | converted to UTC on write, back to session `time_zone` on read |
| `TIME` | 3 | -838:59:59 .. 838:59:59 | none |
| `YEAR` | 1 | 1901..2155 | none |

Key points:
- `TIMESTAMP` is the only type that respects `@@session.time_zone`. Two clients in different
  zones see the *same instant* differently. `DATETIME` is a wall-clock value and never moves.
- The **2038 problem**: `TIMESTAMP` is a 32-bit epoch. Future-dated data (30-year mortgages,
  long expiries) must use `DATETIME`.
- Both support fractional seconds `DATETIME(6)`; the default is seconds-only, which truncates
  (not rounds) in strict mode on some versions, a classic source of off-by-one-second bugs.
- `DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP` gives automatic `updated_at`
  columns; MySQL 8 allows it on `DATETIME` too.

```sql
CREATE TABLE events (
  id         BIGINT AUTO_INCREMENT PRIMARY KEY,
  happens_at DATETIME(3) NOT NULL,                 -- wall clock, far future OK
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
);
SELECT DATE_FORMAT(happens_at, '%Y-%m'), DATE_ADD(happens_at, INTERVAL 7 DAY),
       TIMESTAMPDIFF(DAY, created_at, happens_at), NOW(), UTC_TIMESTAMP()
FROM events;
```

> **MySQL dialect note.** SQLite has no dedicated date types: dates are `TEXT` in ISO-8601,
> and the functions are `date()`, `datetime()`, `strftime()`, `julianday()`. Below is the
> portable-in-spirit SQLite version of the same operations. The common recommendation for
> both: store **UTC**, convert at the edge.

```sql setup
CREATE TABLE events (
  id INTEGER PRIMARY KEY,
  title TEXT NOT NULL,
  happens_at TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('draft', 'live', 'done'))
);
INSERT INTO events VALUES
  (1, 'Launch',  '2024-03-15 09:00:00', 'done'),
  (2, 'Retro',   '2024-03-22 16:30:00', 'live'),
  (3, 'Offsite', '2024-05-02 08:00:00', 'draft');
```

```sql run
SELECT title,
       strftime('%Y-%m', happens_at)                       AS month,       -- DATE_FORMAT(x, '%Y-%m')
       date(happens_at, '+7 days')                         AS plus_week,   -- DATE_ADD(x, INTERVAL 7 DAY)
       CAST(julianday(happens_at) - julianday('2024-03-01') AS INTEGER) AS days_since_mar1 -- TIMESTAMPDIFF(DAY, ...)
FROM events
ORDER BY id;
```

## ENUM

`ENUM('draft','live','done')` stores a 1-2 byte index and validates input. Interviewers want
the trade-offs:

- **Pro**: compact, self-documenting, invalid values rejected (in strict mode).
- **Con**: adding a value is an `ALTER TABLE` (fast if appended, a rebuild if reordered);
  sorting is by **index position**, not alphabetically; comparing to a number is confusing
  (`WHERE status = 1` matches the first label); and it is MySQL-only.
- Alternatives: a `CHECK` constraint on a `VARCHAR` (portable, shown in the setup above) or a
  lookup table with a foreign key (when values carry metadata).

```sql
ALTER TABLE events MODIFY status ENUM('draft','live','done','cancelled') NOT NULL;
```

## Character sets and collation

- A **charset** defines how characters are encoded; a **collation** defines how they compare and sort.
- MySQL's `utf8` is an **alias for `utf8mb3`**: at most 3 bytes per character, so it cannot
  store emoji or many CJK characters (4-byte code points). Always use **`utf8mb4`**, the 8.0 default.
- Collation names: `utf8mb4_0900_ai_ci` (8.0 default) = Unicode 9.0, **a**ccent-**i**nsensitive,
  **c**ase-**i**nsensitive. `_bin` compares raw bytes; `_cs` is case-sensitive.
- Because the default collation is case-insensitive, `WHERE email = 'Bob@X.io'` matches
  `bob@x.io` in MySQL. In SQLite the default comparison is **case-sensitive** (`BINARY`) unless
  you declare `COLLATE NOCASE`.
- Joining two columns with different collations forces a conversion and **defeats indexes**.
  Keep one charset/collation per database.

```sql run
SELECT title,
       title = 'launch'                   AS exact_match,     -- SQLite: case-sensitive (MySQL ci collation: 1)
       title = 'launch' COLLATE NOCASE    AS nocase_match,    -- like MySQL's utf8mb4_0900_ai_ci
       LOWER(title) = 'launch'            AS portable_match
FROM events
ORDER BY id;
```

## Exercise: events by month

List the number of events per `YYYY-MM` month using `strftime`, aliased `month` and `events`,
ordered by month.

```sql exercise id=per-month
-- TODO: group by the month derived from happens_at
SELECT title FROM events ORDER BY id;
```

```text expect id=per-month
month	events
2024-03	2
2024-05	1
```

```sql solution id=per-month
SELECT strftime('%Y-%m', happens_at) AS month, COUNT(*) AS events
FROM events
GROUP BY strftime('%Y-%m', happens_at)
ORDER BY month;
```

## Interview check

- **DATETIME vs TIMESTAMP?**
  > `TIMESTAMP` is converted to/from UTC using the session time zone and is limited to 1970-2038 (4 bytes). `DATETIME` stores the literal wall-clock value, no conversion, range to 9999. Use `TIMESTAMP` for "when did this happen" audit columns, `DATETIME` for future scheduling or when zone conversion is undesirable; many teams store everything in UTC `DATETIME`.
- **What is wrong with `utf8` in MySQL?**
  > It is `utf8mb3`, max 3 bytes per character, so 4-byte characters (emoji) fail with "Incorrect string value". Use `utf8mb4`.
- **What does `_ai_ci` mean in a collation name?**
  > Accent-insensitive, case-insensitive. Comparisons and `UNIQUE` constraints treat `e`/`E`/`é` as equal.
- **When would you avoid ENUM?**
  > When the value set changes often (ALTER needed), when portability matters, when you need metadata per value (use a lookup table), or when alphabetical sorting is expected.
- **A query comparing columns from two tables ignores the index. One possible cause?**
  > A collation or charset mismatch between the columns forces a per-row conversion, so the index cannot be used.
