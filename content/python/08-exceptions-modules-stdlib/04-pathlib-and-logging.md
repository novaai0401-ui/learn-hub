---
title: pathlib and logging
description: Object-oriented paths and file I/O with pathlib, and the logging module's loggers, handlers, levels and formatters.
minutes: 12
objectives:
  - Manipulate paths and read/write files with pathlib
  - Configure loggers, handlers and formatters
  - Explain logger hierarchy and why libraries shouldn't call basicConfig
---

## Explain it like I'm 10

Two tools. pathlib treats file and folder locations as objects instead of fiddly text, and makes reading and writing files easy. logging lets a program keep a diary of what it does, labelled by importance, so you choose which notes to see and where they go.

For paths, think of a postal address: country, city, street, house. pathlib knows the parts, so you can ask for the house name or change just the street. For logging, think of a ship's logbook where each entry has an importance level; the captain decides which levels get written and whether they go in the book, on a screen, or both.

Tiny example: /srv/app/logs/server.log.gz has name "server.log.gz", stem "server.log" and suffix ".gz". A logger set to warnings and above skips "starting" (info) but writes "slow query" (warning) and "failed" (error).

Words to know:
- **pathlib / Path**: the module / the object for a location.
- **name / stem / suffix / parent**: last part / without ending / ending / folder above.
- **glob**: find files matching a pattern like *.txt.
- **Encoding**: how text becomes bytes; use UTF-8.
- **Logger**: what your code sends messages to.
- **Handler / Formatter**: where messages go / how they look.
- **Level**: importance, from DEBUG to CRITICAL.
- **Propagate**: pass messages up to parent loggers.

## pathlib: paths as objects

`PurePosixPath` does pure string manipulation (same output on every OS); `Path` touches the
file system.

```python run
from pathlib import PurePosixPath as P

p = P("/srv/app/logs/server.log.gz")
print(p.name, p.stem, p.suffix, p.suffixes)
print(p.parent, p.parts[:3])
print(p.with_suffix(".txt"), p.with_name("x.log"))
print(P("/srv") / "app" / "config.toml")          # / joins
print(P("/srv/app/a.py").relative_to("/srv"), P("a/b/../c").parts)
```

## Real file I/O in a temp directory

```python run
import tempfile
from pathlib import Path

with tempfile.TemporaryDirectory() as tmp:
    root = Path(tmp)
    (root / "data").mkdir()
    for name, text in [("a.txt", "alpha\n"), ("b.txt", "beta\ngamma\n"), ("c.csv", "x,y\n")]:
        (root / "data" / name).write_text(text, encoding="utf-8")

    print(sorted(p.name for p in (root / "data").glob("*.txt")))
    print(sorted(p.relative_to(root).as_posix() for p in root.rglob("*")))
    f = root / "data" / "b.txt"
    print(f.exists(), f.is_file(), f.stat().st_size)
    with f.open(encoding="utf-8") as fh:            # stream large files line by line
        print([line.rstrip() for line in fh])
    f.unlink()
    print(f.exists())
```

> Always pass `encoding="utf-8"` to text I/O; the default depends on the platform locale.

## logging: the four pieces

* **Logger**: what you call (`log.info(...)`). Named hierarchically: `app.db` is a child of `app`.
* **Handler**: where records go (stream, file, rotating file, HTTP).
* **Formatter**: how a record renders.
* **Level**: `DEBUG < INFO < WARNING < ERROR < CRITICAL`; both loggers and handlers filter.

Records propagate up to ancestor handlers unless `propagate = False`.

```python run
import logging, sys

log = logging.getLogger("app")
log.setLevel(logging.DEBUG)
h = logging.StreamHandler(sys.stdout)
h.setLevel(logging.INFO)
h.setFormatter(logging.Formatter("%(levelname)s %(name)s: %(message)s"))
log.addHandler(h)
log.propagate = False

db = logging.getLogger("app.db")          # child: inherits effective level, propagates to app
db.debug("hidden by handler level")
db.info("connected to %s", "primary")     # lazy %-formatting: only formatted if emitted
log.warning("disk at %d%%", 91)
try:
    1 / 0
except ZeroDivisionError:
    log.exception("math failed")          # ERROR + traceback
print(db.getEffectiveLevel() == logging.DEBUG, db.parent.name)
```

(`log.exception` appends a traceback after the message.)

> Libraries should only do `logging.getLogger(__name__)` and maybe add a `NullHandler`.
> Applications configure handlers once, at startup (`basicConfig` or `dictConfig`).

## Exercise 1: path surgery

For each path, print the stem and a new path in `/out` with the suffix changed to `.json`.

```python exercise id=paths
from pathlib import PurePosixPath as P
paths = ["/in/a/report.csv", "/in/b/data.v2.csv"]
# TODO
```

```text expect id=paths
report /out/report.json
data.v2 /out/data.v2.json
```

```python solution id=paths
from pathlib import PurePosixPath as P
paths = ["/in/a/report.csv", "/in/b/data.v2.csv"]
for s in paths:
    p = P(s)
    print(p.stem, P("/out") / p.with_suffix(".json").name)
```

## Exercise 2: capture log output

Configure logger `"svc"` with a handler writing to a `StringIO` using format
`"[%(levelname)s] %(message)s"`, level WARNING. Log one info, one warning, one error, then print
the captured text.

```python exercise id=logcap
import io, logging
buf = io.StringIO()
log = logging.getLogger("svc")
# TODO: configure
log.info("starting")
log.warning("slow query")
log.error("failed")
print(buf.getvalue().strip())
```

```text expect id=logcap
[WARNING] slow query
[ERROR] failed
```

```python solution id=logcap
import io, logging
buf = io.StringIO()
log = logging.getLogger("svc")
h = logging.StreamHandler(buf)
h.setFormatter(logging.Formatter("[%(levelname)s] %(message)s"))
log.addHandler(h)
log.setLevel(logging.WARNING)
log.propagate = False
log.info("starting")
log.warning("slow query")
log.error("failed")
print(buf.getvalue().strip())
```

## Interview check

- **Why `log.info("x=%s", x)` instead of an f-string?**
  > The message is formatted only if the record is emitted, saving work for filtered levels; it also keeps the template constant for log aggregation.
- **Logger level vs handler level?**
  > The logger filters first (by effective level), then each handler filters independently, so one logger can send DEBUG to a file and WARNING to the console.
- **Why shouldn't a library call `logging.basicConfig`?**
  > It configures the root logger for the whole application; that's the app's decision.
- **pathlib advantages over os.path?**
  > Object API, `/` joining, convenient `read_text`/`glob`/`stem`/`suffix`, and fewer string-manipulation bugs.
