---
title: Expand/contract as a state machine
description: Renaming a column with zero downtime in six reversible phases, and a state machine that enforces the guards.
minutes: 15
objectives:
  - Walk through expand, migrate and contract for a rename
  - State which phases allow rollback
  - Implement a guarded migration state machine
---

## Explain it like I'm 10

Changing a database while the app keeps running is risky, because old and new app versions use the same data. Expand-contract is a safe recipe: first add the new thing alongside the old, move everyone over, then remove the old thing last.

Think of moving house without missing any post. First you get the new address (expand). For a while, both addresses work and you tell everyone the new one. You check all letters now arrive at the new house. Only then do you close the old address (contract).

Tiny example: rename column "name" to "full_name" in six phases: 1 add full_name, 2 app writes to both, 3 copy old rows across, 4 app reads full_name, 5 app stops writing name, 6 drop name. Phases 1 to 5 can be undone (after phase 5 an undo needs a catch-up copy); phase 6 is a one-way door, and a small state machine refuses to skip a phase or enter it unguarded.

Words to know:
- **Expand**: add new structures without removing old ones.
- **Contract**: remove the old structures once nothing uses them.
- **Dual write**: writing to both old and new columns.
- **Backfill**: copying existing data into the new structure.
- **Phase / guard**: one step / a condition that must be true before moving on.
- **State machine**: rules for which step can follow which.

## The problem

`ALTER TABLE users RENAME COLUMN name TO full_name` is fast and catastrophic: every running pod's query breaks instantly, and a rollback breaks again. Code and schema cannot change atomically together, so instead make each step compatible with the code on both sides. This is **parallel change**, or **expand/contract**.

| Phase | Database | Application | Rollback |
|---|---|---|---|
| 1 Expand | Add nullable `full_name` | Unchanged | Safe |
| 2 Dual write | | Writes both, reads old | Safe |
| 3 Backfill | Copy old rows in batches | | Safe |
| 4 Read new | | Reads new, writes both | Safe |
| 5 Stop old write | | Writes new only | App rollback needs a catch-up backfill |
| 6 Contract | Drop `name` | | **One-way** |

Each row is a separate deploy, possibly days apart. Before contract, confirm nothing reads the column: reports, BI, ETL, other services. Take a backup.

```sql
-- 1 expand
ALTER TABLE users ADD COLUMN full_name text;
-- 3 backfill in batches (see the next lesson)
UPDATE users SET full_name = name WHERE id BETWEEN 1 AND 5000 AND full_name IS NULL;
-- 6 contract, weeks later
ALTER TABLE users DROP COLUMN name;
```

A trigger can replace application dual writes. Tools like pgroll, Flyway and Liquibase help. See also the CI/CD lesson on expand/contract.

```js run
const phases = ["expand", "dual-write", "backfill", "read-new", "stop-old-write", "contract"];
phases.forEach((p, i) => console.log(i + 1, p, i < 5 ? "reversible" : "one-way"));
```

## Exercise: the state machine

```js exercise id=sm
// next: advances one phase. Guards: leaving "backfill" needs ctx.remaining === 0.
// Entering "contract" needs ctx.readers === 0 and ctx.backup === true.
// back: goes back one phase, refused once in "contract" or at "expand".
// Return log entries: new phase name, or "refused:<phase>" with the current phase.
const P = ["expand", "dual-write", "backfill", "read-new", "stop-old-write", "contract"];
function run(actions, ctx) {
  const log = []; let i = 0;
  // TODO: actions are "next", "back", or functions that mutate ctx (no log entry)
  return log;
}
const fix = c => { c.remaining = 0; };
const clear = c => { c.readers = 0; c.backup = true; };
const ctx = { remaining: 5, readers: 1, backup: false };
console.log(run(["next", "next", "next", fix, "next", "back", "next", "next", "next", clear, "next", "back"], ctx).join(" "));
```

```text expect id=sm
dual-write backfill refused:backfill read-new backfill read-new stop-old-write refused:stop-old-write contract refused:contract
```

```js solution id=sm
const P = ["expand", "dual-write", "backfill", "read-new", "stop-old-write", "contract"];
function run(actions, ctx) {
  const log = []; let i = 0;
  for (const a of actions) {
    if (typeof a === "function") { a(ctx); continue; }
    if (a === "next") {
      const blocked = (P[i] === "backfill" && ctx.remaining !== 0) ||
        (P[i + 1] === "contract" && !(ctx.readers === 0 && ctx.backup === true)) || i === P.length - 1;
      if (blocked) log.push(`refused:${P[i]}`); else log.push(P[++i]);
    } else {
      if (P[i] === "contract" || i === 0) log.push(`refused:${P[i]}`); else log.push(P[--i]);
    }
  }
  return log;
}
const fix = c => { c.remaining = 0; };
const clear = c => { c.readers = 0; c.backup = true; };
const ctx = { remaining: 5, readers: 1, backup: false };
console.log(run(["next", "next", "next", fix, "next", "back", "next", "next", "next", clear, "next", "back"], ctx).join(" "));
```

## Interview check

**Q: Walk through renaming a column with zero downtime.**
> Add the new column, dual write, backfill, switch reads, stop writing old, and later drop old. Each is a separate deploy, compatible with the previous version.

**Q: What if a write hits only the old column during backfill?**
> That is why dual write comes before backfill. Backfill only fills nulls, so concurrent writes are not overwritten.

**Q: When does rollback stop being possible?**
> Once old writes stop, the old column goes stale, so rollback needs a catch-up; after the drop, restore from backup is the only way.

**Q: Why not add a NOT NULL column directly?**
> Old pods insert without it and fail. Add it nullable or with a default, backfill, then enforce the constraint.

**Q: Trigger or application dual write?**
> A trigger is atomic and covers all writers but hides logic and adds load. Application dual writes are visible but miss other writers. The choice depends on how many writers exist.
