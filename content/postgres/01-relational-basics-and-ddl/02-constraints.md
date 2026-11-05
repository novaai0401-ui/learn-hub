---
title: Constraints — PK, FK, UNIQUE, CHECK, NOT NULL
description: Let the database enforce the rules so that no bug in any application can corrupt the data.
minutes: 14
objectives:
  - Declare primary keys, foreign keys, unique and check constraints
  - Predict which inserts a constraint rejects
  - Explain referential actions (RESTRICT, CASCADE, SET NULL)
---

## Explain it like I'm 10

Constraints are rules you hand to the database so it can say "no" to bad data, even when an app has a bug. The rule lives with the data, so every program that writes to it must obey.

Imagine a library desk. The librarian will not lend a book with no title, will not give two cards the same number, and will not record a loan for a member who does not exist. Those are constraints.

Tiny example: an employees table where each id appears only once, every email is filled in and unique, salary must be more than 0, and the department must really exist. Trying to save a worker with salary 0, or one in department 99 (which does not exist), is refused. One sneaky detail: a CHECK only says no to a clear "false", so an empty (NULL) value slips past it unless the column is also NOT NULL.

**Words to know**
- **Constraint**: a rule the database checks on every change.
- **Primary key (PK)**: the column that uniquely names each row, like a library card number.
- **Foreign key (FK)**: a column that must point at a real row in another table.
- **UNIQUE**: no two rows may share this value.
- **CHECK**: a yes-or-no test each row must pass, like "quantity is above 0".
- **NOT NULL**: the column may not be left empty.
- **Referential action**: what happens to child rows when the parent row is deleted or changed.

## Constraints are the schema's immune system

Application code changes every week; the data lives for a decade. Constraints make invalid states
*unrepresentable*: the database refuses the write, regardless of which service, script or human
tried it.

```sql setup
CREATE TABLE departments (
  id   integer PRIMARY KEY,
  name text NOT NULL UNIQUE
);
CREATE TABLE employees (
  id       integer PRIMARY KEY,
  name     text    NOT NULL,
  email    text    NOT NULL UNIQUE,
  salary   numeric(10,2) NOT NULL CHECK (salary > 0),
  dept_id  integer REFERENCES departments(id)
);
INSERT INTO departments VALUES (1, 'Engineering'), (2, 'Sales');
INSERT INTO employees VALUES
  (1, 'Ada',   'ada@corp.io',   120000, 1),
  (2, 'Grace', 'grace@corp.io',  95000, 1),
  (3, 'Linus', 'linus@corp.io',  70000, 2);
```

The lesson's hidden setup created `departments` and `employees` like this:

```sql
CREATE TABLE departments (
  id   integer PRIMARY KEY,
  name text NOT NULL UNIQUE
);
CREATE TABLE employees (
  id       integer PRIMARY KEY,
  name     text    NOT NULL,
  email    text    NOT NULL UNIQUE,
  salary   numeric(10,2) NOT NULL CHECK (salary > 0),
  dept_id  integer REFERENCES departments(id)
);
```

Watch each violation produce an error instead of bad data (a cell stops at its first error, so
run them one at a time):

```sql run
-- Duplicate primary key
INSERT INTO employees VALUES (1, 'Dup', 'dup@corp.io', 1000, 1);
```

```sql run
-- CHECK violation: salary must be positive
INSERT INTO employees VALUES (10, 'Free', 'free@corp.io', 0, 1);
```

```sql run
-- Foreign key: department 99 does not exist
INSERT INTO employees VALUES (11, 'Lost', 'lost@corp.io', 1000, 99);
```

```sql run
-- NOT NULL: email is missing
INSERT INTO employees (id, name, salary, dept_id) VALUES (12, 'NoMail', 1000, 1);
```

A valid insert sails through:

```sql run
INSERT INTO employees VALUES (4, 'Margaret', 'margaret@corp.io', 110000, 2);
SELECT id, name, dept_id FROM employees ORDER BY id;
```

## The five constraint kinds

| Constraint | Guarantees | Notes |
|---|---|---|
| `NOT NULL` | value present | the most under-used constraint; add it to every column that must have a value |
| `UNIQUE` | no two rows share the value(s) | NULLs are *not* equal to each other, so several NULLs are allowed (`NULLS NOT DISTINCT` in PG15+ changes that) |
| `PRIMARY KEY` | `UNIQUE` + `NOT NULL`, one per table | automatically creates a B-tree index |
| `FOREIGN KEY ... REFERENCES` | value exists in the parent (or is NULL) | parent column must be PK or UNIQUE; the FK column gets **no** index automatically |
| `CHECK (expr)` | expression is not false | `NULL` passes a CHECK because `NULL` is not false |

```sql run
CREATE TABLE tags (
  id   integer PRIMARY KEY,
  slug text UNIQUE,
  CONSTRAINT slug_lowercase CHECK (slug = lower(slug))
);
INSERT INTO tags VALUES (1, NULL), (2, NULL);     -- two NULL slugs: allowed by UNIQUE
INSERT INTO tags VALUES (3, 'sql'), (4, NULL);    -- NULL also passes the CHECK
SELECT id, slug FROM tags ORDER BY id;
```

## Referential actions

What happens to employees when their department is deleted? You decide at declaration time:

```sql
dept_id integer REFERENCES departments(id)                      -- default NO ACTION: delete fails
dept_id integer REFERENCES departments(id) ON DELETE CASCADE    -- children are deleted too
dept_id integer REFERENCES departments(id) ON DELETE SET NULL   -- children are orphaned (NULL)
dept_id integer REFERENCES departments(id) ON DELETE RESTRICT   -- like NO ACTION, checked immediately
```

```sql run
CREATE TABLE teams (id int PRIMARY KEY, name text);
CREATE TABLE members (
  id int PRIMARY KEY,
  team_id int REFERENCES teams(id) ON DELETE CASCADE
);
INSERT INTO teams VALUES (1, 'Core'), (2, 'Infra');
INSERT INTO members VALUES (1, 1), (2, 1), (3, 2);
DELETE FROM teams WHERE id = 1;
SELECT id, team_id FROM members ORDER BY id;
```

> **Interview trap:** `CASCADE` is convenient and dangerous. Deleting one tenant row can wipe millions
> of rows with no warning. Many teams prefer `RESTRICT` plus explicit application deletes, or soft deletes.

## Exercise: an orders table that cannot hold nonsense

Create `orders` with: `id integer PRIMARY KEY`, `employee_id integer NOT NULL REFERENCES employees(id)`,
`amount numeric(10,2) NOT NULL CHECK (amount >= 0)`, `status text NOT NULL CHECK (status IN ('new','paid','cancelled'))`.
Insert orders `(1, 1, 250.00, 'new')` and `(2, 3, 99.99, 'paid')`, then select `id, employee_id, amount, status` ordered by id.

```sql exercise id=orders
-- TODO: CREATE TABLE orders (...)
-- TODO: INSERT the two valid rows
-- TODO: SELECT ... ORDER BY id
```

```text expect id=orders
OK
OK, 2 rows affected
id	employee_id	amount	status
1	1	250.00	new
2	3	99.99	paid
```

```sql solution id=orders
CREATE TABLE orders (
  id          integer PRIMARY KEY,
  employee_id integer NOT NULL REFERENCES employees(id),
  amount      numeric(10,2) NOT NULL CHECK (amount >= 0),
  status      text NOT NULL CHECK (status IN ('new', 'paid', 'cancelled'))
);
INSERT INTO orders VALUES (1, 1, 250.00, 'new'), (2, 3, 99.99, 'paid');
SELECT id, employee_id, amount, status FROM orders ORDER BY id;
```

## Exercise: composite primary key

A many-to-many link table `employee_skills(employee_id, skill)` must not contain the same pair
twice. Create it with a **composite** primary key on both columns (`employee_id` referencing
`employees`), insert `(1,'sql')`, `(1,'go')`, `(2,'sql')`, then count rows per skill ordered by skill.

```sql exercise id=composite
-- TODO: CREATE TABLE employee_skills (...)
-- TODO: insert three rows
-- TODO: SELECT skill, count(*) AS n ... GROUP BY skill ORDER BY skill
```

```text expect id=composite
OK
OK, 3 rows affected
skill	n
go	1
sql	2
```

```sql solution id=composite
CREATE TABLE employee_skills (
  employee_id integer REFERENCES employees(id),
  skill       text,
  PRIMARY KEY (employee_id, skill)
);
INSERT INTO employee_skills VALUES (1, 'sql'), (1, 'go'), (2, 'sql');
SELECT skill, count(*) AS n FROM employee_skills GROUP BY skill ORDER BY skill;
```

## Interview check

- **Does a foreign key column get an index automatically?**
  > No. Postgres indexes the referenced (parent) side because it must be unique, but not the
  > referencing column. Without an index on `employees.dept_id`, every `DELETE FROM departments`
  > seq-scans `employees` to check for children, and joins on the FK are slow. Always index FKs yourself.
- **Can a UNIQUE column contain multiple NULLs?**
  > Yes, by default — `NULL <> NULL`, so they are not duplicates. PG15 added
  > `UNIQUE NULLS NOT DISTINCT` to treat them as equal.
- **Why does `CHECK (salary > 0)` accept a NULL salary?**
  > A CHECK fails only when the expression is *false*. `NULL > 0` is `NULL` (unknown), not false.
  > Combine with `NOT NULL` if the value is mandatory.
- **PRIMARY KEY vs UNIQUE NOT NULL — what's the difference?**
  > Functionally almost nothing; both create a unique index and reject NULLs. A table has only one
  > PK, which is the identity other tables reference by default and what replication and ORMs use
  > to identify a row.
- **When would you choose `ON DELETE RESTRICT` over `CASCADE`?**
  > When child rows are valuable (orders, payments, audit records). `RESTRICT` turns an accidental
  > parent delete into an error instead of a silent mass delete.
