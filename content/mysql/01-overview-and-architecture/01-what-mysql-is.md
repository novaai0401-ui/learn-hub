---
title: What MySQL is (and how this track runs)
description: Client/server model, the SQL dialect, and why these cells execute on SQLite.
minutes: 8
objectives:
  - Describe MySQL as a client/server relational database
  - Know which SQL is portable and which is MySQL-specific
  - Understand how this track's cells are executed
---

## Explain it like I'm 10

MySQL is a database server: a program that stores data in tables and answers questions about it. Apps connect to it as clients and send requests written in SQL, a language for asking and changing data. In this track the examples run on SQLite, a smaller database, so some MySQL-only features are shown but not run.

Think of a school office with filing cabinets. Teachers (clients) send request slips (SQL) like "list every pupil in class 5". The office clerk (server) finds the answer and sends it back.

Example: a table pupils with rows (1, "Ana", 5) and (2, "Leo", 6). SELECT name FROM pupils WHERE class = 5 returns "Ana".

**Words to know**
- **Database**: an organised store of data.
- **Table / row / column**: a grid of data / one record / one field.
- **Client / server**: the app asking / the program answering.
- **SQL**: Structured Query Language, for querying and changing data.
- **Relational**: data organised in related tables.
- **SQLite**: a small embedded database used to run this track's cells.

## A relational database server

MySQL is an open-source **relational database management system** (RDBMS). It runs as a
long-lived server process (`mysqld`) that owns the data files; clients (your app, the `mysql`
CLI, a GUI) connect over TCP (default port **3306**) or a Unix socket and speak the MySQL wire
protocol. Several clients work on the same data concurrently and the server arbitrates with
transactions and locks.

MySQL 8 is the version interviewers assume today: it brought window functions, CTEs, a
transactional data dictionary, `utf8mb4` as the default charset and `caching_sha2_password`.

## How this track executes SQL

> **Runtime note.** A MySQL server cannot run inside a browser. Every runnable cell in this
> track executes on **SQLite (sql.js, compiled to WebAssembly)** and is labelled
> *MySQL (SQLite engine)*. Standard SQL — `SELECT`, joins, `GROUP BY`, subqueries, CTEs,
> window functions, `CASE`, `COALESCE`, `INSERT`/`UPDATE`/`DELETE` — behaves identically.
> Wherever MySQL differs, you will see a static fence with the MySQL form and a
> **MySQL dialect note** explaining it. MySQL-only syntax is never put in a runnable cell.

Output conventions: a `SELECT` prints a tab-separated table with a header row and `NULL`
spelled out; DDL prints `OK`; `INSERT`/`UPDATE`/`DELETE` print `OK, N rows affected`.
Statements are split on `;`. Status lines (`OK`) are printed before result tables.

```sql setup
CREATE TABLE employees (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  dept TEXT NOT NULL,
  salary INTEGER NOT NULL
);
INSERT INTO employees (name, dept, salary) VALUES
  ('Asha', 'eng', 120000),
  ('Bruno', 'eng', 105000),
  ('Chen', 'sales', 90000),
  ('Dara', 'sales', 95000),
  ('Eli', 'hr', 70000);
```

```sql run
SELECT id, name, dept, salary
FROM employees
ORDER BY salary DESC;
```

The same table in MySQL would be declared like this. Note `INT AUTO_INCREMENT` instead of
SQLite's `INTEGER PRIMARY KEY AUTOINCREMENT`, and the explicit engine:

```sql
CREATE TABLE employees (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(100) NOT NULL,
  dept VARCHAR(50) NOT NULL,
  salary INT NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
```

> **MySQL dialect note.** `AUTO_INCREMENT` is MySQL's auto-id; SQLite spells it
> `INTEGER PRIMARY KEY AUTOINCREMENT`. `ENGINE=InnoDB` picks the storage engine (the default
> since 5.5); SQLite has a single built-in engine so the clause does not exist there.

## Portable vs MySQL-specific

| Portable (runs here and in MySQL 8) | MySQL-specific (static fences only) |
|---|---|
| `SELECT ... WHERE ... ORDER BY ... LIMIT x OFFSET y` | `SHOW TABLES`, `SHOW CREATE TABLE`, `DESCRIBE` |
| `JOIN`, `GROUP BY`, `HAVING`, `UNION`, `UNION ALL` | `ENGINE=`, `CHARSET`, `COLLATE` clauses |
| CTEs (`WITH`), recursive CTEs, window functions | `ENUM`, `SET`, `UNSIGNED` |
| `CASE`, `COALESCE`, `IFNULL`, `GROUP_CONCAT` | `INSERT ... ON DUPLICATE KEY UPDATE`, `REPLACE` |
| `INTEGER PRIMARY KEY AUTOINCREMENT` (SQLite) | `INT AUTO_INCREMENT` (MySQL) |
| `strftime()` (SQLite) | `DATE_FORMAT()`, `DATE_ADD()`, `NOW()` (MySQL) |
| `CAST(x AS INTEGER)` (SQLite, truncates) | `CAST(x AS SIGNED)` (MySQL, **rounds** a decimal) |

> **MySQL dialect note.** Several cells use `CAST(... AS INTEGER)` to print whole numbers.
> That spelling is SQLite's: MySQL's `CAST` accepts `SIGNED [INTEGER]` / `UNSIGNED [INTEGER]`,
> not a bare `INTEGER`. The two also differ on fractions: SQLite truncates (`156.67` becomes
> `156`), MySQL's `CAST(156.67 AS SIGNED)` rounds to `157`. Use `FLOOR()` or `TRUNCATE(x, 0)` in
> MySQL when you mean truncation.

## Exercise: first query

Return the names and salaries of the **engineering** employees, highest salary first.

```sql exercise id=first-query
-- TODO: filter to dept = 'eng' and order by salary descending
SELECT name, salary
FROM employees
ORDER BY name;
```

```text expect id=first-query
name	salary
Asha	120000
Bruno	105000
```

```sql solution id=first-query
SELECT name, salary
FROM employees
WHERE dept = 'eng'
ORDER BY salary DESC;
```

## Interview check

- **What does "client/server" mean for MySQL and why does it matter?**
  > One `mysqld` process owns the files; many clients connect over a socket and the server serialises access with transactions and locks. That is why MySQL handles concurrent writers safely while an embedded database like SQLite uses whole-file locking.
- **Which MySQL version introduced window functions and CTEs?**
  > MySQL 8.0. Before that you emulated running totals with user variables or self joins, a classic interview gotcha.
- **Is `LIMIT` standard SQL?**
  > No. The standard is `FETCH FIRST n ROWS ONLY` / `OFFSET`. MySQL, SQLite and PostgreSQL all accept `LIMIT x OFFSET y`, so in practice it is portable among them but not to SQL Server (`TOP`) or Oracle.
- **Why would an interviewer care which SQL is "MySQL-specific"?**
  > Portability and migration risk. Teams moving to PostgreSQL hit `ON DUPLICATE KEY UPDATE`, `GROUP_CONCAT` vs `STRING_AGG`, `ENUM`, backtick quoting and `AUTO_INCREMENT` immediately.
