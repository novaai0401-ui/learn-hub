---
title: "utf8mb4 migration: charsets, collations and index limits"
description: Why utf8 cannot store emoji, how to convert a live schema to utf8mb4 safely, and the index-length, connection-charset and collation-mismatch traps.
minutes: 14
objectives:
  - Explain why utf8 (utf8mb3) cannot store emoji and what changed in MySQL 8
  - Choose between utf8mb4_0900_ai_ci, utf8mb4_unicode_ci and utf8mb4_bin
  - Plan a utf8mb4 migration including index key limits and the connection charset
  - Diagnose mojibake, double-encoding and "Illegal mix of collations"
---

## Explain it like I'm 10

In MySQL, the old "utf8" character set can only store characters up to 3 bytes, so emoji and some rare characters fail. utf8mb4 stores all characters. Moving a live database to utf8mb4 needs care: indexes have size limits, the connection's character set must match, and different collations on joined columns can cause errors or slow queries.

Think of a label printer that only has three letter slots per character. Most letters fit, but an emoji needs four, so it gets cut off.

Example: inserting a smiley into a utf8 column fails with "Incorrect string value", or in non-strict mode the text is silently cut off at the smiley. A VARCHAR(255) index in utf8mb4 needs up to 1,020 bytes, which used to exceed the old 767-byte limit.

**Words to know**
- **utf8 (utf8mb3)**: MySQL's older 3-byte UTF-8 subset.
- **utf8mb4**: full UTF-8, up to 4 bytes per character.
- **Character set vs collation**: which characters / how they compare.
- **Index key length limit**: the maximum bytes an index entry may use.
- **Connection charset**: the character set the client uses to talk to the server.
- **Collation mismatch**: comparing columns with different collations.

## Why `utf8` cannot store emoji

UTF-8 encodes a code point in **1 to 4 bytes**. MySQL's historic `utf8` is really
**`utf8mb3`**: at most **3 bytes per character**, so it only covers the Basic Multilingual
Plane (U+0000..U+FFFF). Emoji (U+1F600 😀), many CJK extension characters and musical symbols
need 4 bytes. Inserting them into a `utf8mb3` column fails in strict mode with
`Incorrect string value: '\xF0\x9F\x98\x80'` or, in non-strict mode, silently truncates the
string at the first 4-byte character.

**`utf8mb4`** is real UTF-8 and has been the server default since MySQL 8.0.

| Character | Code point | UTF-8 bytes | Fits utf8mb3? |
|---|---|---|---|
| `A` | U+0041 | 41 | yes (1 byte) |
| `é` | U+00E9 | C3 A9 | yes (2 bytes) |
| `€` | U+20AC | E2 82 AC | yes (3 bytes) |
| `😀` | U+1F600 | F0 9F 98 80 | **no** (4 bytes) |

You can measure the byte cost in a way that works in both MySQL 8 and SQLite. `HEX()` returns
two hex digits per byte of the UTF-8 encoding, so `LENGTH(HEX(s))` is twice the byte length. (Dividing by 2 is avoided on purpose: `/`
returns a decimal in MySQL and an integer in SQLite.)

```sql setup
CREATE TABLE samples (id INTEGER PRIMARY KEY, s VARCHAR(20) NOT NULL);
INSERT INTO samples VALUES (1, 'A'), (2, 'é'), (3, '€'), (4, '😀');
```

```sql run
SELECT id, s, HEX(s) AS utf8_hex, LENGTH(HEX(s)) AS hex_digits
FROM samples
ORDER BY id;
```

Any row where `hex_digits = 8` (4 bytes) is exactly what a `utf8mb3` column rejects.

> **MySQL dialect note.** In MySQL, `LENGTH(s)` is bytes and `CHAR_LENGTH(s)` is characters.
> In SQLite, `length(s)` is characters. The `HEX` trick above is the portable form. The
> pre-migration audit query in MySQL is
> `SELECT COUNT(*) FROM t WHERE LENGTH(col) <> CHAR_LENGTH(col)` (any non-ASCII) or a
> `REGEXP` check for 4-byte characters.

## Charset vs collation

- A **character set** decides how characters are encoded as bytes (`utf8mb4`, `latin1`).
- A **collation** decides how strings are **compared and sorted** inside that charset. The
  suffixes tell you the rules: `_ai` / `_as` accent-insensitive or sensitive, `_ci` / `_cs`
  case-insensitive or sensitive, `_bin` compare by code point.

| Collation | Based on | Notes |
|---|---|---|
| `utf8mb4_0900_ai_ci` | Unicode 9.0 UCA | **MySQL 8 default.** Fastest UCA collation, correct modern sorting, `NO PAD` (trailing spaces significant) |
| `utf8mb4_unicode_ci` | Unicode 4.0 UCA | Older rules, `PAD SPACE`. Use it when you must match 5.7 or MariaDB behaviour |
| `utf8mb4_general_ci` | simplified rules | Legacy, fast but wrong for some languages |
| `utf8mb4_bin` | code points | Case- and accent-sensitive. Tokens, hashes, case-sensitive usernames |
| `utf8mb4_0900_as_cs` | Unicode 9.0 | Accent- and case-sensitive linguistic sorting |

With `_ai_ci`, `'resume' = 'Résumé'` is **true**. That matters for unique keys: a `UNIQUE`
index on a `_ci` column rejects `Bob` if `bob` exists. Collation is part of the index, so
changing it later is a rebuild.

Collation-aware comparison is not portable, so the cell below only simulates the idea: a
case-insensitive match is `LOWER(a) = LOWER(b)`, a binary match compares bytes, `HEX(a) = HEX(b)`. (A bare `'Bob' = 'bob'` is 1 in MySQL under a
`_ci` collation but 0 in SQLite, which is exactly the point.)

```sql run
SELECT HEX('Bob') = HEX('bob')     AS binary_equal,
       LOWER('Bob') = LOWER('bob') AS ci_equal;
```

## Index key length limits

InnoDB limits each index key part:

| Row format | Max key prefix |
|---|---|
| `COMPACT` / `REDUNDANT` (old 5.6 default) | **767 bytes** |
| `DYNAMIC` / `COMPRESSED` (default since 5.7.9) | **3072 bytes** |

MySQL reserves the **maximum** bytes per character for the index: 3 for utf8mb3, **4 for
utf8mb4**.

- `VARCHAR(255)` utf8mb3: 255 x 3 = 765 bytes. Fits under 767, which is why `255` became folklore.
- `VARCHAR(255)` utf8mb4: 255 x 4 = **1020 bytes**. Exceeds 767, so on an old `COMPACT` table
  the conversion fails with `Specified key was too long; max key length is 767 bytes`.
- Under 767, the widest fully indexable utf8mb4 column is `VARCHAR(191)` (191 x 4 = 764). Under
  3072 it is `VARCHAR(768)`.

The fixes: make sure tables are `ROW_FORMAT=DYNAMIC` (the default in 8.0), shrink the column if
the data allows it, or use a **prefix index** `INDEX (email(191))`. A prefix index cannot be
used as a covering index and cannot enforce full-value uniqueness.

## Migration steps

```sql
-- 0. Audit: what is still not utf8mb4?
SELECT table_schema, table_name, column_name, character_set_name, collation_name
FROM information_schema.columns
WHERE table_schema = 'app' AND character_set_name <> 'utf8mb4';

-- 1. Default for NEW tables only (does not touch existing ones)
ALTER DATABASE app CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;

-- 2. Convert each table: rewrites every text column AND the table default
ALTER TABLE users
  CONVERT TO CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci,
  ALGORITHM=COPY, LOCK=SHARED;     -- a full rebuild; plan for it

-- 3. Single column (when only some columns need it)
ALTER TABLE users MODIFY display_name VARCHAR(100)
  CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci NOT NULL;
```

`ALTER TABLE ... CHARACTER SET utf8mb4` **without** `CONVERT TO` only changes the default for
future columns. That is a frequent "we migrated but emoji still fail" bug.

`CONVERT TO` is a table copy. On big tables run it through `gh-ost` or `pt-online-schema-change`
(see the online schema change lesson), and convert all tables that join each other in the same
release.

### The connection charset

The column charset is half the story. The client also tells the server which encoding its
bytes are in. If the connection says `latin1` but the application sends UTF-8 bytes, the server
"converts" them wrongly.

```sql
SET NAMES utf8mb4 COLLATE utf8mb4_0900_ai_ci;
-- sets character_set_client, character_set_connection, character_set_results
SHOW VARIABLES LIKE 'character_set_%';
SHOW VARIABLES LIKE 'collation_%';
```

```properties
# my.cnf
[mysqld]
character-set-server = utf8mb4
collation-server     = utf8mb4_0900_ai_ci

# JDBC (Connector/J 8.x)
jdbc:mysql://db:3306/app?characterEncoding=UTF-8&connectionCollation=utf8mb4_0900_ai_ci
```

In Connector/J, `characterEncoding=UTF-8` maps to utf8mb4 on 8.x drivers. Old 5.1 drivers mapped
it to utf8mb3 and needed `useUnicode=true` plus a server-side `character-set-server`. Node's
`mysql2` takes `charset: 'utf8mb4'`.

### Mojibake and double-encoding

- **Mojibake**: bytes interpreted with the wrong charset. `é` (C3 A9) read as latin1 displays as
  `Ã©`.
- **Double-encoding**: a UTF-8 app writes through a `latin1` connection into a `utf8` column. The
  server treats C3 A9 as two latin1 characters and re-encodes each, storing `C3 83 C2 A9`. The
  data *looks* fine to the same misconfigured app (it decodes twice) and broken to everyone else.
- **Do not** "fix" double-encoded data with `CONVERT TO`, because that encodes a third time. The
  repair is a byte-level reinterpretation:
  `UPDATE t SET c = CONVERT(CAST(CONVERT(c USING latin1) AS BINARY) USING utf8mb4);`
  Alternatively, `MODIFY` the column to `VARBINARY`, then to utf8mb4. Test on a copy first, and
  check `HEX(c)` before and after.

### Illegal mix of collations

Comparing or joining two columns whose collations differ, where neither can be coerced, raises:

```text
ERROR 1267 (HY000): Illegal mix of collations (utf8mb4_unicode_ci,IMPLICIT)
and (utf8mb4_0900_ai_ci,IMPLICIT) for operation '='
```

It typically appears halfway through a migration (one table converted, its join partner not), or
when a stored procedure variable or `SET NAMES` uses a different collation than the column. A
`COLLATE` clause on one side makes the query run:

```sql
SELECT ... FROM orders o JOIN users u
  ON o.user_email = u.email COLLATE utf8mb4_0900_ai_ci;
```

However, that converts the column inside the expression, so **the index on that side cannot be
used**. The real fix is to make the joined columns share a charset and collation. Even when there
is no error, a charset mismatch (utf8mb3 joined to utf8mb4) can silently disable index use on the
utf8mb3 side.

## utf8mb3 deprecation and the alias change

- MySQL 8.0 **deprecates `utf8mb3`**. `utf8` is still an alias for `utf8mb3` and produces a warning.
- From 8.0.30, `SHOW CREATE TABLE` and `information_schema` report `utf8mb3` (and
  `utf8mb3_general_ci`) instead of `utf8`, so tooling that greps for `utf8` changes behaviour.
- The documented intent is that `utf8` will eventually become an alias for `utf8mb4`. Never write
  bare `utf8` in DDL. Always say `utf8mb4` explicitly.

## Exercise

Write a query that returns the `id` of every row in `samples` that would **not** fit in a
`utf8mb3` column (that is, it contains a 4-byte character), ordered by id. Use the portable
byte-length trick. The table contains only single-character strings.

```sql exercise id=mb4-rows
-- TODO: rows whose single character needs 4 bytes
SELECT id FROM samples WHERE 1 = 0 ORDER BY id;
```

```text expect id=mb4-rows
id
4
```

```sql solution id=mb4-rows
SELECT id FROM samples WHERE LENGTH(HEX(s)) = 8 ORDER BY id;
```

## Interview check

- **Why can't MySQL `utf8` store emoji?**
  > `utf8` is `utf8mb3`, with at most 3 bytes per character, covering only the BMP. Emoji are
  > 4-byte code points above U+FFFF. You need `utf8mb4`, the MySQL 8 default.
- **Converting to utf8mb4 fails with "max key length is 767 bytes". Why, and what do you do?**
  > The index reserves 4 bytes per character, so `VARCHAR(255)` becomes 1020 bytes, over the
  > 767-byte limit of COMPACT/REDUNDANT row formats. Switch to `ROW_FORMAT=DYNAMIC` (3072 limit),
  > shrink the column to 191, or use a prefix index.
- **`ALTER TABLE t CHARACTER SET utf8mb4` ran, but emoji still fail. Why?**
  > Without `CONVERT TO`, it only changes the table default for new columns. Existing columns
  > keep utf8mb3. Use `CONVERT TO CHARACTER SET`, and also check that the connection charset is
  > utf8mb4 (`SET NAMES`, the JDBC `characterEncoding`).
- **`utf8mb4_0900_ai_ci` vs `utf8mb4_unicode_ci` vs `utf8mb4_bin`?**
  > 0900_ai_ci follows Unicode 9.0 UCA, is the 8.0 default and is fast, with NO PAD. unicode_ci
  > follows older UCA 4.0 rules with PAD SPACE, and is used for compatibility. `_bin` compares
  > code points, so it is case- and accent-sensitive, which suits tokens and case-sensitive keys.
- **What causes "Illegal mix of collations" and what is the proper fix?**
  > Two operands have different, non-coercible collations, typically a half-migrated join or a
  > session/procedure collation that differs from the column's. `COLLATE` in the query works but
  > disables the index on that side. The proper fix is to align both columns' charset and collation.
