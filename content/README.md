# Content authoring guide

This folder is the single source of truth. Every track, module and lesson is a file here;
the app renders them and `npm run verify:content` proves every exercise.

## Layout

```
content/
  <track-id>/                 e.g. python, postgres, spring-boot
    track.json                { title, kind, runtime, description, order, accent }
    01-<module-slug>/
      module.json             { title, description }
      01-<lesson-slug>.md
      02-<lesson-slug>.md
    02-<module-slug>/ ...
```

* `kind`: `foundations` | `language` | `frontend` | `framework` | `database` | `platform` | `tooling` | `ai` | `career`
  (picks the home-page section; the learning order lives in `content/roadmap.json`)
* `runtime`: `python` | `javascript` | `typescript` | `java` | `sqlite` | `mysql` | `postgres` | `mongo` | `redis`
  (the default engine for fences in this track)
* `accent`: `amber` | `yellow` | `blue` | `red` | `green` | `sky` | `indigo` | `emerald` | `rose` | `orange` | `teal`
* Prefix folders and files with two-digit numbers; they sort lexically.

## Lesson file

```markdown
---
title: Lists and slicing
description: One sentence shown in the outline.
minutes: 12
objectives:
  - Create and index lists
  - Slice with [start:stop:step]
---

Markdown body. Headings start at `##`. Use tables, bold, blockquotes (> for callouts).
```

### Fence grammar

    ```<lang> [mode] [id=<exercise-id>] [runtime=<runtime>]

| mode (flag) | Meaning |
|---|---|
| *(none)* | Static, read-only snippet. Use for pseudo-code, shell commands, config, output. |
| `run` | Editable + runnable example. The learner can tweak and re-run. |
| `exercise id=X` | Checked task. Starter code the learner completes. Needs matching `expect` and `solution`. |
| `expect id=X` | Expected output (hidden). Use lang `text`. Whitespace-normalized exact match. |
| `solution id=X` | Reference solution (hidden until revealed). Must produce exactly `expect`. |
| `setup` | Hidden. Runs before EVERY cell in this lesson (seed tables / fixtures). One per lesson is typical. |

`<lang>` picks the engine: `python`, `js`/`javascript`, `ts`/`typescript`, `java`, `sql`, `mongo`, `redis`.
`sql` runs on the track's runtime (sqlite / mysql / postgres). Use `runtime=postgres` etc. to override,
e.g. a Spring/JPA lesson showing the SQL Hibernate generates: ```sql run runtime=postgres```.

### How output is produced (what `expect` must match)

* **Languages**: stdout. JS/TS `console.log` of objects prints `JSON.stringify(v, null, 2)`; strings print raw.
  Python: `print` output. Java: `System.out`.
* **SQL**: each statement returns either a table (header row `col1<TAB>col2`, then rows, NULL as `NULL`)
  or `OK` / `OK, N rows affected` for DDL/DML. Statements are split on `;`.
  Always add `ORDER BY` to SELECTs so output is deterministic.
* **Mongo**: mongosh-like. Each top-level expression statement echoes its result as pretty JSON (2-space).
  `find()` echoes an array. `insertOne` echoes `{ "acknowledged": true, "insertedId": ... }`.
  Prefer explicit `_id` values in seed data (auto ObjectIds are not reproducible) or project `{_id:0}`.
* **Redis**: redis-cli format: `OK`, `(integer) 1`, `"value"`, `(nil)`, numbered arrays `1) "a"`, `(empty array)`.
  One command per line. `DEBUG SLEEP <sec>` advances a virtual clock for TTL demos.
* **Java**: every runnable cell must be a complete compilable file with a `public class` holding `main`.
  (Java runs remotely via Piston in the browser; locally it is compiled with javac for verification.)

### Verification

```
npm run verify:content -- <track-id>            # one track
npm run verify:content -- <track-id> --verbose  # show passes too
npm run verify:content                           # everything
```

It fails on: missing `expect`/`solution`, solution output ≠ expect, invalid JSON, lessons with no runnable cell.
Run it until green before you consider a track done.

## Pedagogy rules

1. **Concept → runnable example → exercise.** Every lesson has at least one `run` cell and ideally 1–3 exercises.
2. Explain *why*, pitfalls, and interview-style "what happens if…" questions, not just syntax.
3. End each lesson with a short **Interview check** section: 3–5 questions an interviewer asks on this topic,
   each followed by a crisp model answer in a collapsible blockquote or bullet.
4. Keep exercises deterministic: no randomness, timestamps, hash ordering, or environment-specific output.
5. Starter code in an exercise should compile/run as-is where possible (with TODO comments), so the learner
   sees a failing check, not a syntax error.
6. Aim for 6–10 modules per track, 3–6 lessons per module, 8–15 minutes each: beginner to advanced,
   including the production topics interviewers ask about (performance, concurrency, indexing, transactions…).
