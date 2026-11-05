---
title: Gaps and islands
description: Find streaks, consecutive runs and missing ranges with the row_number difference trick.
minutes: 14
objectives:
  - Explain why value minus row_number is constant within a consecutive run
  - Find streaks (islands) and their length per user
  - Find gaps with LEAD
---

## Explain it like I'm 10

"Gaps and islands" means finding runs of things in a row, like days in a row someone logged in, and the holes between them. There is a clever trick that turns this into an easy grouping.

Think of a sticker calendar. You put a sticker on each day you practised piano: 1, 2, 3, then 6, 7. The stickers form two islands, and days 4 and 5 are a gap.

Tiny example: number the stickered days in order as 1, 2, 3, 4, 5. Now subtract that number from the day: 1-1=0, 2-2=0, 3-3=0, 6-4=2, 7-5=2. Days in the same streak get the same answer, so grouping by it gives a streak of 3 and a streak of 2.

**Words to know**
- **Island**: a run of consecutive values with no break.
- **Gap**: the missing values between islands.
- **Streak**: an island measured in days or steps.
- **row_number difference trick**: subtracting a row number from the value so each island shares one group key.
- **Consecutive**: following one after another with no space.

## The trick

```sql setup
CREATE TABLE logins (user_id int NOT NULL, day date NOT NULL, PRIMARY KEY (user_id, day));
INSERT INTO logins VALUES
  (1, '2024-01-01'), (1, '2024-01-02'), (1, '2024-01-03'), (1, '2024-01-05'), (1, '2024-01-06'),
  (2, '2024-01-01'), (2, '2024-01-03'), (2, '2024-01-04'), (2, '2024-01-05'), (2, '2024-01-06'),
  (3, '2024-01-02');
```

Number each user's rows in date order. Within a run of consecutive days, the date goes up by one
and so does the row number, so `day - row_number` stays **constant**. When a day is skipped, the
difference jumps. That constant is a group key for the island.

```sql run
SELECT user_id, day::text AS day,
       row_number() OVER (PARTITION BY user_id ORDER BY day) AS rn,
       (day - (row_number() OVER (PARTITION BY user_id ORDER BY day))::int)::text AS grp
FROM logins
ORDER BY user_id, day;
```

Now group by `(user_id, grp)`:

```sql run
WITH g AS (
  SELECT user_id, day,
         day - (row_number() OVER (PARTITION BY user_id ORDER BY day))::int AS grp
  FROM logins
)
SELECT user_id, min(day)::text AS start_day, max(day)::text AS end_day, count(*) AS days
FROM g
GROUP BY user_id, grp
ORDER BY user_id, start_day;
```

For non-date sequences (ids, integers) the same idea works: `id - row_number()`. When the "run" is
defined by a repeated status instead, use the difference of two row numbers:
`row_number() OVER (ORDER BY t) - row_number() OVER (PARTITION BY status ORDER BY t)`.

## Gaps

A gap is where the next value is more than one step away:

```sql run
SELECT user_id, (day + 1)::text AS gap_start, (next_day - 1)::text AS gap_end
FROM (SELECT user_id, day, lead(day) OVER (PARTITION BY user_id ORDER BY day) AS next_day FROM logins) t
WHERE next_day - day > 1
ORDER BY user_id, gap_start;
```

## Exercise: longest streak per user

Return `user_id, longest` (the longest run of consecutive login days) for every user, ordered by user_id.

```sql exercise id=longest-streak
WITH g AS (
  SELECT user_id, day,
         day - (row_number() OVER (PARTITION BY user_id ORDER BY day))::int AS grp
  FROM logins
)
-- TODO: count per island, then max per user
SELECT user_id FROM g GROUP BY user_id ORDER BY user_id;
```

```text expect id=longest-streak
user_id	longest
1	3
2	4
3	1
```

```sql solution id=longest-streak
WITH g AS (
  SELECT user_id, day,
         day - (row_number() OVER (PARTITION BY user_id ORDER BY day))::int AS grp
  FROM logins
), islands AS (
  SELECT user_id, count(*) AS len FROM g GROUP BY user_id, grp
)
SELECT user_id, max(len) AS longest FROM islands GROUP BY user_id ORDER BY user_id;
```

## Exercise: users with a 3-day streak

Return `user_id` of users who logged in on at least 3 consecutive days, ordered by user_id. (Hint: a
LAG/LEAD-free solution is the island query with `HAVING count(*) >= 3`.)

```sql exercise id=three-day
SELECT DISTINCT user_id FROM logins
-- TODO
ORDER BY user_id;
```

```text expect id=three-day
user_id
1
2
```

```sql solution id=three-day
WITH g AS (
  SELECT user_id, day - (row_number() OVER (PARTITION BY user_id ORDER BY day))::int AS grp
  FROM logins
)
SELECT DISTINCT user_id FROM g
GROUP BY user_id, grp
HAVING count(*) >= 3
ORDER BY user_id;
```

## Interview check

- **Explain the gaps-and-islands technique.**
  > Within a consecutive run, value and row_number both increase by 1, so their difference is constant;
  > group by that difference to collapse each run into one row with min, max and count.
- **What if a user can log in twice on the same day?**
  > Deduplicate first (`SELECT DISTINCT user_id, day`) or use `dense_rank()` instead of `row_number()`,
  > otherwise duplicates break the arithmetic.
- **How would you find missing invoice numbers?**
  > `lead(n) OVER (ORDER BY n)` and keep rows where `next - n > 1`; or anti-join against
  > `generate_series(min, max)`.
- **Alternative with LAG?**
  > Flag rows where `day - lag(day) <> 1` as island starts, then a running `sum(flag)` gives an island id.
  > This generalizes to arbitrary "new session after 30 minutes idle" rules.
