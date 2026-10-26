# LearnHub — read, run, master

One environment to **learn programming languages and databases by reading and practicing in the same place**.
Every track is a complete curriculum (explanation → runnable example → checked exercise → interview Q&A),
and the `content/` folder is the single source of truth for all of it.

## Tracks

| Kind | Tracks | Engine in the browser |
|---|---|---|
| Languages | Python, JavaScript, TypeScript, Java | Pyodide · Web Worker · Sucrase + Worker · local JDK via `/api/execute` |
| Java frameworks | Spring Boot, Hibernate & JPA, JSP & Servlets | plain-Java mechanisms + PostgreSQL cells; real apps in `workbench/spring-lab` |
| Databases | PostgreSQL, MySQL, MongoDB, Redis | PGlite (real Postgres) · sql.js (SQLite engine, MySQL dialect notes) · mingo-backed mongosh emulator · redis-cli emulator |

## Setup

```bash
npm install
npm run dev          # http://localhost:3000
```

Requirements: Node 20+. For the Java track, a JDK 21+ on the machine running the dev server
(`java`/`javac` on PATH, or `JAVA_HOME` set). Everything else runs entirely in the browser.

Optional: a self-hosted Piston for shared deployments — `docker run -p 2000:2000 ghcr.io/engineer-man/piston`
and `PISTON_URL=http://localhost:2000/api/v2`.

## Highlights and notes

Select any text in a lesson to highlight it (four colours or underline) or attach a note. Click a highlight
to edit or delete it; the **Notes** button in a lesson lists that lesson's notes, and the **Notes** page in the
top menu lists all of them with search, a colour filter and Markdown export.

Notes are saved in `notes/notes.json` through the app's `/api/notes` route, so every browser on this computer
sees the same notes and they are committed with the repo. A highlight is stored as its text plus a little
surrounding context; if a lesson is later reworded so that text no longer exists, the note is kept and listed
under "Not found in the current text".

## Spring / JPA / JSP hands-on lab

```bash
cd workbench/spring-lab
mvn spring-boot:run        # http://localhost:8080/books (JSP), /api/books (REST), /h2-console
mvn test                   # example tests; labs are @Disabled until you enable them
```

See `workbench/spring-lab/README.md` for the lab list.

## Authoring and verifying content

`content/README.md` documents the lesson format. Prove every exercise before shipping:

```bash
npm run verify:content                 # all tracks
npm run verify:content -- postgres     # one track
```

The verifier runs each reference solution on the same engines the browser uses (Python, Node, javac,
sql.js, PGlite, the Mongo/Redis emulators) and fails if the output differs from the `expect` block.

## Project layout

```
content/<track>/<module>/<lesson>.md   curricula (source of truth)
src/app/                               Next.js routes: /, /learn/[track], /learn/[track]/[module]/[lesson], /playground/[runtime], /about
src/components/                        CodeCell (editor + run + check), LessonView, Sidebar, TrackGrid
src/runners/                           one Runner per engine, lazily loaded via registry.ts
src/lib/                               content loader, lesson parser, output normalizer, progress (localStorage)
scripts/verify-content.ts              content quality gate
workbench/spring-lab/                  Spring Boot 3 + JPA + JSP Maven project with graded labs
audit/                                 interview-question research and coverage audit
```

Progress and code drafts are stored in the browser's localStorage.
