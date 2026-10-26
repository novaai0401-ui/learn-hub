---
title: Views, triggers and stored procedures
description: What each server-side object is for, the MySQL syntax (DELIMITER, FOR EACH ROW), and why teams often keep logic in the app.
minutes: 12
objectives:
  - Create and query views; know MERGE vs TEMPTABLE and updatable views
  - Read MySQL trigger and procedure syntax including DELIMITER
  - Argue the trade-offs of logic in the database
---

## Views

A view is a stored `SELECT`. It adds no storage (MySQL has no materialized views) and is
expanded into the outer query (`ALGORITHM=MERGE`) or computed into a temp table
(`TEMPTABLE`, forced by `GROUP BY`, `DISTINCT`, aggregates, `UNION`).

```sql setup
CREATE TABLE accounts (id INTEGER PRIMARY KEY, owner TEXT NOT NULL, balance INTEGER NOT NULL, active INTEGER NOT NULL);
INSERT INTO accounts VALUES (1,'ana',500,1),(2,'ben',0,0),(3,'cleo',1200,1),(4,'dev',80,1);
CREATE TABLE audit (id INTEGER PRIMARY KEY, account_id INTEGER, change INTEGER);
INSERT INTO audit VALUES (1,1,500),(2,3,1000),(3,3,200),(4,4,80);
```

```sql run
CREATE VIEW active_accounts AS
  SELECT id, owner, balance FROM accounts WHERE active = 1;
SELECT owner, balance FROM active_accounts WHERE balance > 100 ORDER BY owner;
```

> **MySQL dialect note.** A MERGE view over one table without aggregates is *updatable*;
> `WITH CHECK OPTION` rejects writes that would fall outside the view's WHERE. Views run
> with `SQL SECURITY DEFINER` by default, which makes them a column/row-level permission
> tool. For "materialized" results, maintain a summary table with a job or trigger.

## Triggers

```sql
DELIMITER //
CREATE TRIGGER accounts_audit
AFTER UPDATE ON accounts
FOR EACH ROW
BEGIN
  IF NEW.balance <> OLD.balance THEN
    INSERT INTO audit (account_id, change) VALUES (NEW.id, NEW.balance - OLD.balance);
  END IF;
END//
DELIMITER ;
```

* `BEFORE` triggers can modify `NEW.col`; `AFTER` triggers see the final row.
* MySQL triggers are **row-level only** (no statement-level), and a trigger cannot modify
  the table that fired it.
* They run inside the same transaction: if the trigger fails, the statement rolls back.
* `DELIMITER` is a client command, not SQL; it lets `;` appear inside the body.

**How many triggers per table?** Before 5.7.2 you could have at most one trigger per timing and
event (BEFORE/AFTER x INSERT/UPDATE/DELETE, so six per table). Since 5.7.2 you can have several for
the same timing and event, and order them with `FOLLOWS` / `PRECEDES`:

```sql
CREATE TRIGGER orders_audit2 AFTER UPDATE ON orders FOR EACH ROW FOLLOWS orders_audit
  INSERT INTO audit_log (order_id, note) VALUES (NEW.id, 'second trigger');
```

## Stored procedures and functions

```sql
DELIMITER //
CREATE PROCEDURE transfer(IN p_from INT, IN p_to INT, IN p_amt INT)
BEGIN
  DECLARE EXIT HANDLER FOR SQLEXCEPTION BEGIN ROLLBACK; RESIGNAL; END;
  START TRANSACTION;
    UPDATE accounts SET balance = balance - p_amt WHERE id = p_from AND balance >= p_amt;
    IF ROW_COUNT() = 0 THEN
      SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'insufficient funds';
    END IF;
    UPDATE accounts SET balance = balance + p_amt WHERE id = p_to;
  COMMIT;
END//
DELIMITER ;
CALL transfer(1, 4, 100);
```

> **MySQL dialect note.** SQLite has no procedures and a different trigger grammar, so this
> lesson's runnable cells stick to views and plain statements. Functions (`CREATE FUNCTION`)
> must declare `DETERMINISTIC` / `READS SQL DATA` when binary logging is on.

**Trade-offs.** Logic in the database is close to the data and enforced for every client,
but it is hard to version, test, debug and scale (the primary does the work), and it ties you
to one vendor. Common senior answer: constraints and simple audit triggers in the DB, business
rules in the application.

## Exercise: view with a join

Create a view `account_activity` with `owner` and `total_change` (sum of audit changes per
account, accounts with no audit rows excluded), then select from it ordered by owner.

```sql exercise id=activity-view
-- TODO: CREATE VIEW account_activity AS ...
SELECT 'todo' AS owner, 0 AS total_change;
```

```text expect id=activity-view
OK
owner	total_change
ana	500
cleo	1200
dev	80
```

```sql solution id=activity-view
CREATE VIEW account_activity AS
  SELECT a.owner, SUM(x.change) AS total_change
  FROM accounts a JOIN audit x ON x.account_id = a.id
  GROUP BY a.id, a.owner;
SELECT owner, total_change FROM account_activity ORDER BY owner;
```

## Interview check

- **Does MySQL have materialized views?**
  > No. Use summary tables refreshed by events/jobs or triggers, or a cache.
- **When is a view not updatable?**
  > When it uses aggregates, DISTINCT, GROUP BY, UNION, subqueries in the select list, or TEMPTABLE algorithm.
- **Why use DELIMITER?**
  > So the client does not end the CREATE statement at the first `;` inside the BEGIN ... END body.
- **Can a trigger update its own table?**
  > No (error 1442). Use a BEFORE trigger to change NEW columns instead.
- **Arguments against heavy stored-procedure logic?**
  > Harder testing, versioning and deployment, poor observability, vendor lock-in, and it loads the hardest-to-scale node (the primary).
