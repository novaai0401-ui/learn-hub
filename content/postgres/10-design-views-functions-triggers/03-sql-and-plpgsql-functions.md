---
title: SQL and PL/pgSQL functions
description: Write SQL and PL/pgSQL functions, return sets, declare volatility correctly, and know functions from procedures.
minutes: 14
objectives:
  - Write SQL-language functions with the standard RETURN body
  - Read and write PL/pgSQL with variables, IF, loops, RAISE and GET DIAGNOSTICS
  - Choose IMMUTABLE / STABLE / VOLATILE and FUNCTION vs PROCEDURE
---

## Explain it like I'm 10

Functions let you save logic inside the database and call it by name, like a calculator button. Postgres functions can be plain SQL or written in PL/pgSQL, which adds variables, if-statements, loops and error handling.

Think of a vending machine. You press "B4" and out comes a drink; you do not care how it works inside. A function is a button: give it inputs, get an answer.

Tiny example: price_with_tax(100) returns 120. A PL/pgSQL function can try something, catch the error if it fails, and return a friendly message instead.

**Words to know**
- **Function**: named code that takes inputs and returns a value or rows.
- **PL/pgSQL**: Postgres's procedural language with variables and control flow.
- **Set-returning function**: a function that returns many rows.
- **Volatility (IMMUTABLE, STABLE, VOLATILE)**: a promise about whether the result can change with the same inputs; it affects optimisation and indexing.
- **SECURITY DEFINER**: runs with the permissions of the function's owner.
- **Procedure**: like a function but called with CALL and allowed to commit transactions.
- **Exception**: an error you can catch and handle.

## The setup defines PL/pgSQL functions

```sql setup
CREATE TABLE employees (id int PRIMARY KEY, name text NOT NULL, dept text NOT NULL, salary int NOT NULL);
INSERT INTO employees VALUES (1, 'Ava', 'Eng', 100), (2, 'Ben', 'Eng', 80), (3, 'Cy', 'Ops', 50);

CREATE FUNCTION apply_raise(p_dept text, p_pct int) RETURNS int
LANGUAGE plpgsql AS $$
DECLARE
  n int;
BEGIN
  IF p_pct < 0 OR p_pct > 50 THEN
    RAISE EXCEPTION 'raise % out of range', p_pct USING ERRCODE = 'check_violation';
  END IF;
  UPDATE employees SET salary = salary + salary * p_pct / 100 WHERE dept = p_dept;
  GET DIAGNOSTICS n = ROW_COUNT;
  RETURN n;
END;
$$;

CREATE FUNCTION dept_payroll() RETURNS TABLE (dept text, headcount bigint, payroll bigint)
LANGUAGE sql STABLE AS $$
  SELECT dept, count(*), sum(salary) FROM employees GROUP BY dept
$$;
```

> The hidden setup above defines `apply_raise` (PL/pgSQL with `IF`, `RAISE` and `GET DIAGNOSTICS`) and `dept_payroll`.
> Read it: that is what real PL/pgSQL looks like. The runner keeps `$$ ... $$` bodies intact, so cells can define
> PL/pgSQL functions too, as the exception-handling exercise below does.

```sql run
SELECT apply_raise('Eng', 10) AS updated;
SELECT name, salary FROM employees ORDER BY id;
SELECT dept, headcount, payroll FROM dept_payroll() ORDER BY dept;
```

`RETURNS TABLE (...)` / `RETURNS SETOF` functions are used in `FROM` like a table.

## SQL functions

For a single expression or query, prefer `LANGUAGE sql`: the planner can inline simple SQL functions
into the calling query. The SQL-standard body form (Postgres 14+) is parsed at creation time, so
dependencies are tracked:

```sql run
CREATE FUNCTION full_label(p_name text, p_dept text) RETURNS text
LANGUAGE sql IMMUTABLE
RETURN p_name || ' (' || p_dept || ')';
SELECT full_label(name, dept) AS label FROM employees ORDER BY id;
```

## Volatility, security and procedures

| Category | Promise | Example | Effect |
|---|---|---|---|
| `IMMUTABLE` | same inputs, same output forever | `lower(text)`, arithmetic | can be used in indexes, pre-evaluated |
| `STABLE` | same output within one statement | lookups, `now()` | can use index scans with it as a parameter |
| `VOLATILE` (default) | anything | `random()`, anything that writes | re-evaluated per row, never optimized away |

Mislabeling a function IMMUTABLE when it reads a table gives wrong results from indexes and caches.

* `SECURITY DEFINER` runs with the owner's privileges (like setuid): always `SET search_path` on it.
* A **FUNCTION** runs inside the caller's transaction and returns a value. A **PROCEDURE** (`CALL p()`)
  returns nothing (or OUT params) and can `COMMIT` / `ROLLBACK` inside, e.g. batch jobs committing every N rows.
* Business logic in the database: great for invariants and data-heavy operations; harder to version, test and
  scale horizontally than application code. Interviewers want to hear that trade-off.

## Exercise: a pure pricing function

Create an IMMUTABLE SQL function `gross(price numeric, tax_rate numeric)` returning
`round(price * (1 + tax_rate), 2)`, then call `gross(100, 0.2)` aliased as `gross`.

```sql exercise id=sql-fn
-- TODO: CREATE FUNCTION gross(...) RETURNS numeric LANGUAGE sql IMMUTABLE RETURN ...
SELECT 'todo' AS gross;
```

```text expect id=sql-fn
OK
gross
120.00
```

```sql solution id=sql-fn
CREATE FUNCTION gross(price numeric, tax_rate numeric) RETURNS numeric
LANGUAGE sql IMMUTABLE
RETURN round(price * (1 + tax_rate), 2);
SELECT gross(100, 0.2) AS gross;
```

## Exercise: call the PL/pgSQL function

Give Ops a 20% raise using `apply_raise`, returning the number of updated rows as `updated`, then show
`name, salary` for Ops ordered by id.

```sql exercise id=plpgsql-call
-- TODO: SELECT apply_raise(...) AS updated;
SELECT name, salary FROM employees WHERE dept = 'Ops' ORDER BY id;
```

```text expect id=plpgsql-call
updated
1
name	salary
Cy	60
```

```sql solution id=plpgsql-call
SELECT apply_raise('Ops', 20) AS updated;
SELECT name, salary FROM employees WHERE dept = 'Ops' ORDER BY id;
```

## Exercise: catch the exception

Write a PL/pgSQL function `safe_raise(p_dept text, p_pct int) RETURNS text` that calls `apply_raise`. On success it
returns `'ok: N rows'`. If `apply_raise` raises `check_violation`, it returns `'rejected: '` followed by the error message
(`SQLERRM`). Call `safe_raise('Eng', 80) AS bad, safe_raise('Ops', 10) AS good`, then show Ops `name, salary`.

```sql exercise id=exception
CREATE FUNCTION safe_raise(p_dept text, p_pct int) RETURNS text
LANGUAGE plpgsql AS $$
BEGIN
  RETURN 'ok: ' || apply_raise(p_dept, p_pct) || ' rows';
  -- TODO: EXCEPTION WHEN ... THEN ...
END;
$$;
SELECT safe_raise('Eng', 80) AS bad, safe_raise('Ops', 10) AS good;
SELECT name, salary FROM employees WHERE dept = 'Ops' ORDER BY id;
```

```text expect id=exception
OK
bad	good
rejected: raise 80 out of range	ok: 1 rows
name	salary
Cy	55
```

```sql solution id=exception
CREATE FUNCTION safe_raise(p_dept text, p_pct int) RETURNS text
LANGUAGE plpgsql AS $$
BEGIN
  RETURN 'ok: ' || apply_raise(p_dept, p_pct) || ' rows';
EXCEPTION
  WHEN check_violation THEN
    RETURN 'rejected: ' || SQLERRM;
END;
$$;
SELECT safe_raise('Eng', 80) AS bad, safe_raise('Ops', 10) AS good;
SELECT name, salary FROM employees WHERE dept = 'Ops' ORDER BY id;
```

A `BEGIN ... EXCEPTION` block runs inside an implicit **savepoint**: when the handler fires, everything the block did
is rolled back, and the outer transaction carries on. That is why it costs a subtransaction, so avoid it inside
tight per-row loops. Catch only the conditions you can handle (`unique_violation`, `check_violation`, a custom
`SQLSTATE`). `WHEN OTHERS` without re-`RAISE` hides bugs. `GET STACKED DIAGNOSTICS` gives the SQLSTATE, detail and context
for an audit or error table.

## Interview check

- **SQL vs PL/pgSQL functions?**
  > SQL functions are a single query, can be inlined by the planner and are fastest for simple logic.
  > PL/pgSQL adds variables, control flow, exceptions and dynamic SQL (`EXECUTE format(...)`).
- **What do IMMUTABLE, STABLE and VOLATILE mean, and why do they matter?**
  > Promises about determinism that let the planner pre-evaluate, use in indexes, or cache. A wrong label
  > produces wrong results; the default VOLATILE is safe but slowest.
- **Function vs procedure?**
  > Functions return values, are callable in queries and run within one transaction. Procedures are invoked
  > with CALL and can control transactions (COMMIT inside).
- **How do you avoid SQL injection in dynamic PL/pgSQL?**
  > `EXECUTE format('SELECT ... FROM %I WHERE x = $1', tbl) USING val`: `%I` quotes identifiers,
  > values go through USING parameters, never string concatenation.
