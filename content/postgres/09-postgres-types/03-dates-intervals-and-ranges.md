---
title: Dates, intervals and range types
description: Do calendar arithmetic correctly, pick timestamptz, bucket by period, and model periods with range types and exclusion constraints.
minutes: 14
objectives:
  - Add intervals, subtract dates, truncate and extract parts
  - Explain timestamp vs timestamptz
  - Query and constrain ranges with &&, @> and EXCLUDE
---

## Explain it like I'm 10

Dates are tricky: months differ in length, time zones shift, and clocks change. Postgres has types for dates, lengths of time, and ranges, plus a way to stop two bookings overlapping.

Think of booking the school hall. Each booking has a start and end. An interval is "2 hours". A range is "from 3 o'clock to 5 o'clock". An exclusion constraint is the caretaker saying "no two bookings may overlap", and refusing the second one.

Tiny example: an invoice due on 1 March is overdue if today is past it. Adding one month to 31 January gives 28 or 29 February, not 3 March. Booking 3 to 5 and then 4 to 6 in the same room fails.

**Words to know**
- **date / timestamp**: a calendar day, or a day plus time.
- **timestamptz**: a timestamp stored as an exact moment, shown in your time zone.
- **interval**: a length of time, like 3 days.
- **date_trunc**: rounds a time down to a period, like the start of the month.
- **Range type**: a value holding a start and end, like tstzrange.
- **Exclusion constraint**: rejects rows that overlap an existing row.

## Date and interval arithmetic

```sql setup
CREATE TABLE invoices (id int PRIMARY KEY, issued date NOT NULL, terms_days int NOT NULL);
INSERT INTO invoices VALUES (1, '2024-01-15', 30), (2, '2024-02-10', 30), (3, '2024-01-31', 14);
CREATE TABLE bookings (id int PRIMARY KEY, room text NOT NULL, during daterange NOT NULL);
INSERT INTO bookings VALUES
  (1, '101', '[2024-05-01,2024-05-04)'), (2, '102', '[2024-05-05,2024-05-07)'), (3, '101', '[2024-05-04,2024-05-06)');
```

| Expression | Result type |
|---|---|
| `date + int` | date (days) |
| `date - date` | int (days) |
| `date + interval '1 month'` | timestamp |
| `timestamp - timestamp` | interval |
| `age(a, b)` | interval in years/months/days |

```sql run
SELECT (DATE '2024-01-31' + 30)::text                          AS plus_30_days,
       (DATE '2024-01-31' + interval '1 month')::date::text    AS plus_1_month,   -- clamps to Feb 29
       DATE '2024-03-01' - DATE '2024-02-01'                   AS days_between,
       age(DATE '2024-03-15', DATE '2023-01-01')::text          AS age,
       extract(dow FROM DATE '2024-03-15')                      AS day_of_week,
       date_trunc('month', DATE '2024-03-15')::date::text      AS month_start;
```

Use `generate_series` to produce a calendar, e.g. to fill gaps in a daily report:

```sql run
SELECT d::date::text AS day
FROM generate_series(DATE '2024-02-27', DATE '2024-03-02', interval '1 day') AS d
ORDER BY d;
```

## timestamp vs timestamptz

`timestamp` (without time zone) stores a wall-clock reading with no zone: ambiguous. `timestamptz`
stores an absolute instant (internally UTC) and converts to the session `TimeZone` on display. Both
use 8 bytes. **Use `timestamptz` for events**; use `date` for calendar dates. Convert with
`ts AT TIME ZONE 'Europe/Berlin'`. In application code pass instants, not formatted strings.

## Range types

`int4range`, `numrange`, `daterange`, `tstzrange` (and multiranges) store a period in one value.
`[` is inclusive, `)` exclusive; half-open `[start,end)` ranges tile without overlaps or gaps.

```sql run
SELECT id, room, lower(during)::text AS check_in, upper(during)::text AS check_out,
       during @> DATE '2024-05-03' AS covers_may_3
FROM bookings ORDER BY id;
```

The real power is an **exclusion constraint**, which makes double booking impossible at the database
level (needs `btree_gist` to combine `=` on room with `&&` on the range):

```sql
CREATE EXTENSION btree_gist;
ALTER TABLE bookings ADD CONSTRAINT no_double_booking
  EXCLUDE USING gist (room WITH =, during WITH &&);
```

## Exercise: overdue invoices

As of `2024-03-01`, return `id, due` (issued + terms_days, as text) and `days_overdue` for invoices whose
due date has passed, ordered by id.

```sql exercise id=overdue
SELECT id, (issued + terms_days)::text AS due
FROM invoices
-- TODO: days_overdue and filter
ORDER BY id;
```

```text expect id=overdue
id	due	days_overdue
1	2024-02-14	16
3	2024-02-14	16
```

```sql solution id=overdue
SELECT id, (issued + terms_days)::text AS due, DATE '2024-03-01' - (issued + terms_days) AS days_overdue
FROM invoices
WHERE issued + terms_days < DATE '2024-03-01'
ORDER BY id;
```

## Exercise: conflicting bookings

Return the ids of bookings that overlap the stay `[2024-05-03,2024-05-05)`, ordered by id.

```sql exercise id=overlap
SELECT id FROM bookings
-- TODO: WHERE during && ...
ORDER BY id;
```

```text expect id=overlap
id
1
3
```

```sql solution id=overlap
SELECT id FROM bookings
WHERE during && daterange('2024-05-03', '2024-05-05', '[)')
ORDER BY id;
```

## Exercise: make double booking impossible

`btree_gist` is not available in this in-browser engine, so model a single room. Create `room101 (id int PRIMARY KEY,
during daterange NOT NULL)` with `EXCLUDE USING gist (during WITH &&)`, insert `(1, '[2024-05-01,2024-05-04)')`, then
try `(2, '[2024-05-04,2024-05-06)')` and `(3, '[2024-05-03,2024-05-05)')`, each with `ON CONFLICT DO NOTHING`.
Finally list `id, during` (as text) ordered by id.

```sql exercise id=exclude
CREATE TABLE room101 (id int PRIMARY KEY, during daterange NOT NULL);  -- TODO: add the EXCLUDE constraint
SELECT id, during::text AS during FROM room101 ORDER BY id;
```

```text expect id=exclude
OK
OK, 1 row affected
OK, 1 row affected
OK, 0 rows affected
id	during
1	[2024-05-01,2024-05-04)
2	[2024-05-04,2024-05-06)
```

```sql solution id=exclude
CREATE TABLE room101 (id int PRIMARY KEY, during daterange NOT NULL, EXCLUDE USING gist (during WITH &&));
INSERT INTO room101 VALUES (1, '[2024-05-01,2024-05-04)');
INSERT INTO room101 VALUES (2, '[2024-05-04,2024-05-06)') ON CONFLICT DO NOTHING;
INSERT INTO room101 VALUES (3, '[2024-05-03,2024-05-05)') ON CONFLICT DO NOTHING;
SELECT id, during::text AS during FROM room101 ORDER BY id;
```

Booking 2 is adjacent and is accepted: half-open ranges touch without overlapping. Booking 3 overlaps booking 1 and
is skipped (0 rows). `ON CONFLICT DO NOTHING` works with exclusion constraints, but `DO UPDATE` does not. Without
`ON CONFLICT`, the insert fails with SQLSTATE `23P01` (exclusion_violation), and the application maps that to "room taken".
With `btree_gist` installed, the multi-room form is `EXCLUDE USING gist (room WITH =, during WITH &&)`.
PostgreSQL 18 adds `PRIMARY KEY (room, during WITHOUT OVERLAPS)`.

## Interview check

- **timestamp or timestamptz?**
  > timestamptz for points in time: it stores UTC and converts per session, so data from different zones
  > compares correctly. Plain timestamp is only for zone-less wall-clock values.
- **What is `DATE '2024-01-31' + interval '1 month'`?**
  > 2024-02-29: month arithmetic clamps to the last valid day. Adding then subtracting a month need not
  > round-trip.
- **How do you prevent overlapping reservations?**
  > A range column plus `EXCLUDE USING gist (room WITH =, during WITH &&)`; application-side checks race.
- **Why half-open ranges?**
  > `[start, end)` ranges are adjacent without overlapping (one ends exactly where the next begins), so
  > there are no off-by-one or "23:59:59.999" hacks.
