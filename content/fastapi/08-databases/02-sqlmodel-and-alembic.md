---
title: SQLModel and Alembic migrations
description: SQLModel's table and data models, when it helps and when it hurts, Alembic autogenerate and its blind spots, zero-downtime expand/contract migrations, and running migrations in Kubernetes.
minutes: 16
objectives:
  - Use SQLModel table and API models without leaking fields
  - Run Alembic with autogenerate and review what it misses
  - Plan a zero-downtime schema change with expand and contract
---

## Explain it like I'm 10

SQLModel lets one class act as both a Pydantic model and a database table. Alembic tracks database changes as numbered migration scripts. Careful migrations let you change the database without taking the app down.

Think of a house blueprint and a builder's log. SQLModel is one blueprint used by both the architect and the builder. Alembic is the log: "step 1, add kitchen; step 2, add window". To rebuild a road without closing it, you build the new lane first, move traffic, then remove the old lane.

Tiny example: class Hero(SQLModel, table=True) becomes the hero table. Alembic autogenerate notices a new column and writes a migration, but can miss things like a renamed column. To rename, add the new column, copy data, switch the app, then drop the old column later.

**Words to know**
- **SQLModel**: a library combining Pydantic and SQLAlchemy models.
- **Table model / data model**: a class mapped to a table, or one used only for API data.
- **Alembic**: a migration tool for SQLAlchemy.
- **Migration**: a versioned script that changes the database schema.
- **Autogenerate**: Alembic comparing models to the database to draft a migration.
- **Expand / contract**: add first, remove later, for zero downtime.
- **Zero downtime**: changing things without the app going offline.

## SQLModel in one screen

SQLModel (by FastAPI's author) makes one class both a **Pydantic model** and a **SQLAlchemy table**.
Only classes with `table=True` are tables. The others are plain data models for the API.

```python
from sqlmodel import SQLModel, Field, Session, select, create_engine

class HeroBase(SQLModel):
    name: str = Field(index=True)
    age: int | None = None

class Hero(HeroBase, table=True):                 # the table
    id: int | None = Field(default=None, primary_key=True)
    secret_name: str

class HeroCreate(HeroBase):                       # input: no id
    secret_name: str

class HeroPublic(HeroBase):                       # output: no secret_name
    id: int

@app.post("/heroes", response_model=HeroPublic)
def create_hero(hero: HeroCreate, session: SessionDep):
    db_hero = Hero.model_validate(hero)
    session.add(db_hero); session.commit(); session.refresh(db_hero)
    return db_hero

@app.get("/heroes", response_model=list[HeroPublic])
def list_heroes(session: SessionDep, offset: int = 0, limit: Annotated[int, Query(le=100)] = 100):
    return session.exec(select(Hero).offset(offset).limit(limit)).all()
```

**Pros:** less duplication for CRUD-heavy services, and great editor support. **Cons:** table models
skip validation on construction (`Hero(age="x")` is not validated, so use `Hero.model_validate(...)`).
Advanced SQLAlchemy features (complex relationships, hybrid properties) mean dropping down to
SQLAlchemy anyway, and the coupling of DB and API shapes is exactly what you often want to break. Many
senior teams use plain SQLAlchemy 2.0 models plus separate Pydantic schemas.

## Alembic

```bash
alembic init -t async migrations           # async template for asyncpg
alembic revision --autogenerate -m "add users.phone"
alembic upgrade head
alembic downgrade -1
alembic history --verbose; alembic current
```

```python
# migrations/versions/3f2a_add_users_phone.py
revision = "3f2a"; down_revision = "9c1b"
def upgrade():
    op.add_column("users", sa.Column("phone", sa.String(32), nullable=True))
    op.create_index("ix_users_phone", "users", ["phone"], postgresql_concurrently=True)  # needs autocommit_block()
def downgrade():
    op.drop_index("ix_users_phone", table_name="users")
    op.drop_column("users", "phone")
```

**Autogenerate compares metadata with the database. Always review its output.** It misses or gets
wrong: column **renames** (it emits drop plus add, which **loses data**), table renames, some type changes,
server defaults, CHECK constraints, enum value changes in Postgres, and data migrations. `env.py` must
import all models into `target_metadata`, or autogenerate proposes dropping the tables it cannot see.

## Zero-downtime: expand, then contract

During a rolling deploy, old and new pods run **at the same time** against one schema. So every
migration must work with both versions of the code.

```text
rename users.name -> users.full_name, without downtime

release 1 (expand)  : add column full_name NULL; code writes both, reads name
backfill            : UPDATE in batches (job), avoid one long lock
release 2           : code reads full_name (falls back to name), writes both
release 3 (contract): code stops using name; migration drops name
```

Dangerous operations on big Postgres tables: `ADD COLUMN ... NOT NULL DEFAULT volatile()`, non-concurrent
`CREATE INDEX` (blocks writes; use `CONCURRENTLY` outside a transaction), adding a FK without
`NOT VALID` followed by `VALIDATE CONSTRAINT`, and type changes that rewrite the table. Set `lock_timeout`
in migrations so they fail fast instead of queueing behind long transactions.

**Where to run migrations on Kubernetes or OpenShift:** a pre-deploy **Job** (a Helm pre-upgrade hook, an
Argo CD PreSync hook, or a Tekton or Harness step), or an init container with a DB advisory lock. Not
from the app's lifespan with N workers and M pods racing.

## A runnable model of versioned migrations

Alembic's core idea is an ordered chain of revisions plus a version table in the database. Here is a tiny
migration runner over `sqlite3` that performs an expand/contract rename.

```python run
import sqlite3

MIGRATIONS = [
    ("001", "create users", ["CREATE TABLE users (id INTEGER PRIMARY KEY, name TEXT NOT NULL)"]),
    ("002", "expand: add full_name", ["ALTER TABLE users ADD COLUMN full_name TEXT"]),
    ("003", "backfill full_name", ["UPDATE users SET full_name = name WHERE full_name IS NULL"]),
    ("004", "contract: drop name", ["ALTER TABLE users DROP COLUMN name"]),   # SQLite >= 3.35
]

def current(conn):
    conn.execute("CREATE TABLE IF NOT EXISTS schema_version (rev TEXT)")
    row = conn.execute("SELECT rev FROM schema_version").fetchone()
    return row[0] if row else None

def upgrade(conn, target):
    applied = current(conn)
    revs = [m[0] for m in MIGRATIONS]
    start = revs.index(applied) + 1 if applied else 0
    for rev, msg, stmts in MIGRATIONS[start: revs.index(target) + 1]:
        with conn:                                    # one transaction per revision
            for s in stmts:
                conn.execute(s)
            conn.execute("DELETE FROM schema_version")
            conn.execute("INSERT INTO schema_version VALUES (?)", (rev,))
        print("applied", rev, msg)

conn = sqlite3.connect(":memory:")
upgrade(conn, "001")
conn.execute("INSERT INTO users (name) VALUES ('Ada Lovelace')"); conn.commit()
upgrade(conn, "003")
print(conn.execute("SELECT id, name, full_name FROM users").fetchall())   # old and new code both work here
upgrade(conn, "004")
print(current(conn), [r[1] for r in conn.execute("PRAGMA table_info(users)")])
```

## Exercise: downgrade support

Add `downgrade(conn, target)` using a `DOWN` map of reverse statements. It reverts revisions newer than
`target`, newest first, and sets the version to `target` (or removes the row when `target` is None).

```python exercise id=downgrade
import sqlite3

UP = {"001": ["CREATE TABLE t (id INTEGER PRIMARY KEY)"],
      "002": ["ALTER TABLE t ADD COLUMN note TEXT"],
      "003": ["CREATE INDEX ix_t_note ON t(note)"]}
DOWN = {"001": ["DROP TABLE t"],
        "002": ["ALTER TABLE t DROP COLUMN note"],
        "003": ["DROP INDEX ix_t_note"]}
ORDER = ["001", "002", "003"]

def set_version(conn, rev):
    conn.execute("CREATE TABLE IF NOT EXISTS schema_version (rev TEXT)")
    conn.execute("DELETE FROM schema_version")
    if rev:
        conn.execute("INSERT INTO schema_version VALUES (?)", (rev,))

def get_version(conn):
    row = conn.execute("SELECT rev FROM schema_version").fetchone()
    return row[0] if row else None

def upgrade_all(conn):
    for rev in ORDER:
        with conn:
            for s in UP[rev]: conn.execute(s)
            set_version(conn, rev)

def downgrade(conn, target):
    # TODO: revert newer revisions, newest first; print "reverted <rev>"
    pass

def objects(conn):
    return sorted(r[0] for r in conn.execute("SELECT name FROM sqlite_master WHERE name NOT LIKE 'sqlite_%' AND name != 'schema_version'"))

conn = sqlite3.connect(":memory:")
upgrade_all(conn)
print(get_version(conn), objects(conn))
downgrade(conn, "001")
print(get_version(conn), objects(conn), [r[1] for r in conn.execute("PRAGMA table_info(t)")])
downgrade(conn, None)
print(get_version(conn), objects(conn))
```

```text expect id=downgrade
003 ['ix_t_note', 't']
reverted 003
reverted 002
001 ['t'] ['id']
reverted 001
None []
```

```python solution id=downgrade
import sqlite3

UP = {"001": ["CREATE TABLE t (id INTEGER PRIMARY KEY)"],
      "002": ["ALTER TABLE t ADD COLUMN note TEXT"],
      "003": ["CREATE INDEX ix_t_note ON t(note)"]}
DOWN = {"001": ["DROP TABLE t"],
        "002": ["ALTER TABLE t DROP COLUMN note"],
        "003": ["DROP INDEX ix_t_note"]}
ORDER = ["001", "002", "003"]

def set_version(conn, rev):
    conn.execute("CREATE TABLE IF NOT EXISTS schema_version (rev TEXT)")
    conn.execute("DELETE FROM schema_version")
    if rev:
        conn.execute("INSERT INTO schema_version VALUES (?)", (rev,))

def get_version(conn):
    row = conn.execute("SELECT rev FROM schema_version").fetchone()
    return row[0] if row else None

def upgrade_all(conn):
    for rev in ORDER:
        with conn:
            for s in UP[rev]: conn.execute(s)
            set_version(conn, rev)

def downgrade(conn, target):
    cur = get_version(conn)
    stop = ORDER.index(target) if target else -1
    for i in range(ORDER.index(cur), stop, -1):
        rev = ORDER[i]
        with conn:
            for s in DOWN[rev]: conn.execute(s)
            set_version(conn, ORDER[i - 1] if i > 0 else None)
        print("reverted", rev)

def objects(conn):
    return sorted(r[0] for r in conn.execute("SELECT name FROM sqlite_master WHERE name NOT LIKE 'sqlite_%' AND name != 'schema_version'"))

conn = sqlite3.connect(":memory:")
upgrade_all(conn)
print(get_version(conn), objects(conn))
downgrade(conn, "001")
print(get_version(conn), objects(conn), [r[1] for r in conn.execute("PRAGMA table_info(t)")])
downgrade(conn, None)
print(get_version(conn), objects(conn))
```

## Interview check

**Q: SQLModel or SQLAlchemy plus Pydantic?**
> SQLModel reduces duplication for straightforward CRUD and shares field definitions. Plain SQLAlchemy 2.0 with separate Pydantic schemas gives full ORM power and a clean separation between persistence and API contracts, which matters as the schema and API evolve independently. For a large, long-lived service many teams pick the latter.

**Q: What does Alembic autogenerate miss?**
> Renames (detected as drop plus add, which loses data), some type and server-default changes, CHECK constraints, Postgres enum changes and all data migrations. It also proposes dropping tables whose models are not imported into `target_metadata`. Treat it as a draft and review every migration.

**Q: How do you rename a column with zero downtime?**
> Expand and contract: add the new column, dual-write, backfill in batches, switch reads, stop writing the old column, and drop it in a later release. Each step stays compatible with the previous and next app versions, because rolling deploys run both at once.

**Q: Where do migrations run in a Kubernetes deploy?**
> As a separate step before the rollout: a Job triggered by a Helm hook, an Argo CD PreSync hook, or a pipeline task (Tekton or Harness), with a lock_timeout. Not in the app's startup, where many workers and pods would race, and a slow migration would fail readiness and trigger restarts.

**Q: How do you create an index on a huge Postgres table safely from Alembic?**
> `CREATE INDEX CONCURRENTLY`, which cannot run in a transaction, so wrap it in `with op.get_context().autocommit_block():`. Set a `lock_timeout`, and watch for invalid indexes if it fails (drop and retry).
