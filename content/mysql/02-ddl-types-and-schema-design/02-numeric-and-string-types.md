---
title: Numeric and string types
description: INT vs BIGINT, DECIMAL vs FLOAT, CHAR vs VARCHAR vs TEXT, and what each costs.
minutes: 12
objectives:
  - Choose integer widths and know the UNSIGNED trap
  - Explain why money is never FLOAT
  - Compare CHAR, VARCHAR and TEXT storage and indexing
---

## Explain it like I'm 10

Each column has a type that decides what it can hold and how much space it uses. Whole numbers come in sizes. For money you use exact decimals, because floating-point types make tiny rounding errors. Text can be fixed length, variable length, or large blocks. There are also types for raw bytes and for JSON.

Think of choosing containers in a kitchen. A tiny pot for salt, a big tub for flour. Use a tub for salt and you waste space; use a pot for flour and it overflows.

Example: DECIMAL(10,2) stores 19.99 exactly. FLOAT might store something like 19.9899997. A VARCHAR(50) holding "Ana" uses only the space for 3 characters plus a small length marker.

**Words to know**
- **INT / BIGINT**: whole-number types of different ranges.
- **DECIMAL**: exact fixed-point numbers, right for money.
- **FLOAT / DOUBLE**: approximate floating-point numbers.
- **CHAR / VARCHAR**: fixed-length / variable-length text.
- **TEXT / BLOB**: large text / large binary data.
- **JSON**: a type for validated JSON documents.

## Integers

| Type | Bytes | Signed range | Unsigned max |
|---|---|---|---|
| `TINYINT` | 1 | -128..127 | 255 |
| `SMALLINT` | 2 | -32768..32767 | 65535 |
| `MEDIUMINT` | 3 | about +-8.3M | 16.7M |
| `INT` | 4 | about +-2.1 billion | 4.29 billion |
| `BIGINT` | 8 | about +-9.2e18 | 1.8e19 |

- `INT(11)` **does not limit the value**; the number is only a display width (deprecated in
  8.0). `INT` is always 4 bytes.
- `BOOLEAN` is an alias for `TINYINT(1)`; `TRUE`/`FALSE` are `1`/`0`.
- `UNSIGNED` doubles the positive range but makes subtraction dangerous: `small - big` raises
  an out-of-range error in strict mode (or wraps in old lax modes).

> **MySQL dialect note.** SQLite stores every integer as up to 8 bytes with a single
> `INTEGER` type, so the width names are accepted but ignored. Booleans are `0`/`1` in both.

```sql setup
CREATE TABLE prices (
  id INTEGER PRIMARY KEY,
  item TEXT NOT NULL,
  approx REAL NOT NULL,      -- FLOAT/DOUBLE in MySQL
  exact_cents INTEGER NOT NULL -- store money as integer cents, or DECIMAL(12,2)
);
INSERT INTO prices VALUES
  (1, 'coffee', 0.1, 10),
  (2, 'tea',    0.2, 20),
  (3, 'cake',   0.7, 70);
```

## DECIMAL vs FLOAT/DOUBLE: money

`FLOAT` (4 bytes) and `DOUBLE` (8 bytes) are binary floating point: `0.1 + 0.2` is not `0.3`.
`DECIMAL(M, D)` is exact fixed-point stored as packed digits (9 digits per 4 bytes). For money
use `DECIMAL(12,2)` (or integer minor units). Sums of floats drift; sums of decimals do not.

```sql run
SELECT
  SUM(approx) AS float_sum,              -- happens to round back to exactly 1
  SUM(CASE WHEN id IN (1, 2) THEN approx END) = 0.3 AS float_tea_coffee_is_0_3, -- 0: 0.30000000000000004
  SUM(exact_cents) AS cents_sum,         -- exact
  SUM(exact_cents) / 100.0 AS as_amount
FROM prices;
```

Read the output carefully: `float_sum` prints `1` because `0.1 + 0.2 + 0.7` happens to round
back to exactly 1.0 in binary doubles. The drift is still there one step earlier:
`0.1 + 0.2` of the stored floats is `0.30000000000000004`, so the comparison with `0.3` is `0`.
Equality tests on float sums are the real bug; the integer cents never drift.

> **MySQL dialect note.** In MySQL a bare literal like `0.1` is a **DECIMAL**, so
> `SELECT 0.1 + 0.2 = 0.3` returns `1` there (exact) but `0` in SQLite. The drift only appears
> once the values live in a `FLOAT`/`DOUBLE` column, as here.

> **MySQL dialect note.** SQLite has no `DECIMAL` storage class; it keeps the number as
> `REAL`. The `exact_cents` integer approach is portable and common at fintech companies. In
> MySQL, `SUM(DECIMAL)` stays exact.

## CHAR vs VARCHAR vs TEXT

| Type | Storage | Max | Notes |
|---|---|---|---|
| `CHAR(n)` | fixed, right-padded with spaces, trailing spaces stripped on read | 255 chars | fixed-width codes: country `CHAR(2)`, hashes |
| `VARCHAR(n)` | 1-2 length bytes + data | 65535 bytes per row total | the default for strings; `n` is enforced |
| `TEXT`/`MEDIUMTEXT`/`LONGTEXT` | separate 2/3/4-byte length, may be stored off-page | 64KB / 16MB / 4GB | no `DEFAULT` before 8.0.13; index needs a prefix length |

Rules of thumb interviewers want:
- Use `VARCHAR` for anything with a plausible maximum. `VARCHAR(255)` is historical: 255 fits
  the 1-byte length prefix, but with `utf8mb4` the limit in bytes for a single-column index
  (3072 bytes) still allows `VARCHAR(768)`.
- Declaring `VARCHAR(5000)` "just in case" hurts: internal temp tables and sorts allocate the
  **declared** maximum width per row (MEMORY engine), so oversized declarations blow up to disk.
- `TEXT` cannot be fully indexed; you must index a prefix (`INDEX (body(100))`) or use FULLTEXT.
- `CHAR` is padded: `'ab'` in `CHAR(4)` is stored as `'ab  '` but comparisons ignore trailing
  spaces under `PAD SPACE` collations.

Length functions are portable:

```sql run
SELECT item, LENGTH(item) AS chars, UPPER(item) AS up, SUBSTR(item, 1, 3) AS first3
FROM prices
ORDER BY id;
```

> **MySQL dialect note.** `LENGTH()` in MySQL returns **bytes**; `CHAR_LENGTH()` returns
> characters. For `utf8mb4` an emoji is 4 bytes and 1 character. SQLite's `LENGTH()` returns
> characters. `SUBSTRING` and `SUBSTR` both work in MySQL; SQLite has `SUBSTR`.

## BLOB and JSON

`BLOB` variants mirror `TEXT` but are binary (no charset). MySQL 5.7+ has a native `JSON` type:
validated on insert, binary-stored for fast path access (`col->'$.key'`, `JSON_EXTRACT`),
indexable through generated columns or multi-valued indexes in 8.0. SQLite has JSON functions
(`json_extract`) over `TEXT`.

## Exercise: convert cents to display amounts

Return each item and its exact amount as a decimal number (`exact_cents / 100.0`), plus the
difference between the float column and that exact amount rounded to 6 places. Order by id.

```sql exercise id=cents
SELECT item,
       -- TODO: exact_cents / 100.0 AS amount
       -- TODO: ROUND(approx - exact_cents / 100.0, 6) AS drift
       0 AS amount, 0 AS drift
FROM prices
ORDER BY id;
```

```text expect id=cents
item	amount	drift
coffee	0.1	0
tea	0.2	0
cake	0.7	0
```

```sql solution id=cents
SELECT item,
       exact_cents / 100.0 AS amount,
       ROUND(approx - exact_cents / 100.0, 6) AS drift
FROM prices
ORDER BY id;
```

## Interview check

- **CHAR vs VARCHAR?**
  > CHAR is fixed-width, space-padded, fastest for truly fixed codes; VARCHAR stores a length prefix plus actual bytes and is the default choice. CHAR wastes space on variable data; VARCHAR adds 1-2 bytes and makes rows variable-width.
- **Why not store prices as FLOAT?**
  > Binary floating point cannot represent most decimal fractions exactly; sums and comparisons drift. Use `DECIMAL(M,D)` or integer minor units.
- **What does `INT(11)` mean?**
  > Only a display width used with `ZEROFILL`; the storage is always 4 bytes and the range is unchanged. It is deprecated in MySQL 8.
- **Does `VARCHAR(255)` vs `VARCHAR(50)` matter if the data is short?**
  > On disk, no. But sorting, `GROUP BY` and `UNION` temporary tables allocate the declared width in memory, and the index byte limit depends on it. Size columns realistically.
- **`LENGTH()` vs `CHAR_LENGTH()`?**
  > Bytes vs characters. With `utf8mb4` they differ for any non-ASCII text.
