---
title: Views, triggers and stored procedures
description: What each server-side object is for, the MySQL syntax (DELIMITER, FOR EACH ROW), and why teams often keep logic in the app.
minutes: 12
objectives:
  - Create and query views; know MERGE vs TEMPTABLE and updatable views
  - Read MySQL trigger and procedure syntax including DELIMITER
  - Argue the trade-offs of logic in the database
---

## Explain it like I'm 10

MySQL can store logic on the server. A view is a saved query you can use like a table. A trigger runs automatically when rows are inserted, updated or deleted. A stored procedure is a named program you call. Many teams keep most logic in the application instead, because it is easier to test and deploy.

Think of a school office. A view is a ready-made report template. A trigger is a rule like "whenever a pupil joins, add them to the lunch list". A procedure is a checklist the clerk follows when asked.

Example: a trigger AFTER UPDATE ON accounts FOR EACH ROW writes each balance change into an audit table. A view active_accounts shows only accounts where active = 1. A procedure transfer(1, 4, 100) moves money inside one transaction.

**Words to know**
- **View**: a stored query that behaves like a virtual table.
- **Trigger**: code run automatically on row changes.
- **FOR EACH ROW**: a trigger runs once per affected row.
- **Stored procedure / function**: named server-side routines.
- **DELIMITER**: a client command to change the statement terminator when defining routines.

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

### A cursor loop

```sql
DELIMITER //
CREATE PROCEDURE walk_until_1000()
BEGIN
  DECLARE done INT DEFAULT 0;
  DECLARE v_id, v_bal, v_running INT DEFAULT 0;
  DECLARE cur CURSOR FOR SELECT id, balance FROM accounts ORDER BY id;
  DECLARE CONTINUE HANDLER FOR NOT FOUND SET done = 1;
  OPEN cur;
  read_loop: LOOP
    FETCH cur INTO v_id, v_bal;
    IF done THEN LEAVE read_loop; END IF;
    SET v_running = v_running + v_bal;
    INSERT INTO walk_log (id, running) VALUES (v_id, v_running);
    IF v_running > 1000 THEN LEAVE read_loop; END IF;
  END LOOP;
  CLOSE cur;
END//
DELIMITER ;
```

The `NOT FOUND` handler must be declared after the cursor, and it is what ends the loop when the
rows run out. Cursors are read-only, forward-only and *asensitive* (they may or may not see
concurrent changes). Row-by-row loops are slow; the set-based answer is almost always better.

> **MySQL dialect note.** SQLite has no procedures, and its trigger bodies (`BEGIN ...; END`)
> contain semicolons that this runner splits on, so the exercises below practise the *logic* of a
> trigger and a cursor loop with plain statements. Functions (`CREATE FUNCTION`)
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

## Exercise: what the audit trigger writes

The `accounts_audit` trigger above fires once per updated row and inserts `NEW.balance -
OLD.balance` only when the balance changed. The starter saves the old rows, runs two updates
(one of them changes nothing), and must then write exactly what the trigger would have written.
Return the new audit rows (`id > 4`) as `account_id, change`, ordered by account_id.

```sql exercise id=audit-trigger
CREATE TABLE old_rows AS SELECT id, balance FROM accounts;
UPDATE accounts SET balance = balance + 50 WHERE active = 1 AND balance < 1000;
UPDATE accounts SET balance = balance WHERE id = 3;
-- TODO: INSERT INTO audit (account_id, change) SELECT ... (the trigger's IF: only changed rows)
SELECT account_id, change FROM audit WHERE id > 4 ORDER BY account_id;
```

```text expect id=audit-trigger
OK
OK, 2 rows affected
OK, 1 row affected
OK, 2 rows affected
account_id	change
1	50
4	50
```

```sql solution id=audit-trigger
CREATE TABLE old_rows AS SELECT id, balance FROM accounts;
UPDATE accounts SET balance = balance + 50 WHERE active = 1 AND balance < 1000;
UPDATE accounts SET balance = balance WHERE id = 3;
INSERT INTO audit (account_id, change)
SELECT n.id, n.balance - o.balance
FROM accounts n JOIN old_rows o ON o.id = n.id
WHERE n.balance <> o.balance;
SELECT account_id, change FROM audit WHERE id > 4 ORDER BY account_id;
```

(In MySQL the no-op update on id 3 reports **0** rows affected, and the trigger still fires
for it, which is exactly why the body needs `IF NEW.balance <> OLD.balance`.)

## Exercise: the cursor loop as a recursive CTE

Reproduce what `walk_until_1000()` writes to `walk_log` (`id, running`), one row per `FETCH`,
stopping after the first row that takes the running total above 1000. Use `WITH RECURSIVE`:
the anchor is the first id, and each step fetches the next id. Order by id.

```sql exercise id=cursor-loop
WITH RECURSIVE walk(id, running) AS (
  SELECT id, balance FROM accounts WHERE id = (SELECT MIN(id) FROM accounts)
  -- TODO: UNION ALL the next row while running <= 1000
)
SELECT id, running FROM walk ORDER BY id;
```

```text expect id=cursor-loop
id	running
1	500
2	500
3	1700
```

```sql solution id=cursor-loop
WITH RECURSIVE walk(id, running) AS (
  SELECT id, balance FROM accounts WHERE id = (SELECT MIN(id) FROM accounts)
  UNION ALL
  SELECT a.id, w.running + a.balance
  FROM walk w
  JOIN accounts a ON a.id = (SELECT MIN(id) FROM accounts WHERE id > w.id)
  WHERE w.running <= 1000
)
SELECT id, running FROM walk ORDER BY id;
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
