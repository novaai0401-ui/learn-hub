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

## The LearnHub app (nothing to install)

Download **LearnHub Setup** and run it. The installer contains everything: the app, its server, a JDK 21, Maven
and every Maven package the Java lessons and the Spring workbench need. You install nothing else.

- **Opens like any app.** First launch copies the parts it writes to (workbench, Maven cache) into your user-data
  folder, then shows LearnHub.
- **What sets itself up on first use:** Python packages such as NumPy, pandas and FastAPI download the first time a
  lesson imports them, and Gradle downloads the first time a Gradle cell runs. Both need an internet connection
  that one time.
- **Menus:** View (Home, Roadmap, Sandbox, My notes), Tools (Start Spring workbench; Allow phone access), and
  Help (Open data folder).
- **Docker and Kubernetes:** on first launch LearnHub checks what is already installed and only fetches what is
  missing. kubectl and kind are downloaded into the data folder (no admin rights). If Docker is missing it asks,
  then installs Docker Desktop (winget on Windows, Homebrew on macOS; Linux gets the install guide). Docker
  Desktop needs administrator rights and is free for personal use, education and small businesses. Once Docker
  is running it offers to create a local `learnhub` cluster with kind. Run it again any time from
  **Tools → Set up Docker & Kubernetes**. Until then, Dockerfile cells say Docker is missing and Kubernetes YAML
  is checked offline.
- **Your data** (notes, logs, workbench copy) is in `%APPDATA%\LearnHub` on Windows,
  `~/Library/Application Support/LearnHub` on macOS and `~/.config/LearnHub` on Linux.

### On your phone

In the app choose **Tools → Allow phone access (same Wi-Fi)**. It shows an address; open it on your phone and use
**Add to Home Screen** (Safari: Share → Add to Home Screen; Chrome: ⋮ → Add to Home screen). LearnHub then opens
full screen with its own icon. Lessons, notes and the in-browser runtimes work; Java, shell, Docker and kubectl
cells stay off while phone access is on, so other devices cannot run commands on your computer. Phones treat a
plain `http://` address on your Wi-Fi as not secure, so there is no offline mode on the phone.

### Building the installers

```bash
npm run desktop:dist          # this machine's installer, in desktop/dist/
```

`desktop/scripts/prepare.mjs` builds the standalone server and downloads Eclipse Temurin JDK 21 (Adoptium) and
Apache Maven 3.9.9. The **Desktop installers** GitHub Actions workflow builds Windows, macOS and Linux installers:
run it from the Actions tab, or push a tag such as `v1.0.0` to attach them to a release. The installers are not
code-signed yet, so Windows SmartScreen and macOS Gatekeeper will warn the first time.

## Run everything with one command

```bash
npm start
```

That one command:

1. checks Node 20+, a JDK 21+ (Java, Spring, Hibernate and JSP cells) and Maven 3.9+ (the Spring workbench), and says what is missing;
2. installs npm dependencies the first time;
3. starts LearnHub at http://localhost:3000 and the Spring workbench at http://localhost:8080/books;
4. opens your browser when LearnHub is ready.

Press **Ctrl+C** once to stop everything; it ends the child processes too, so no server is left running.
Options: `npm start -- --no-lab` (skip the workbench), `--no-open`, `--prod` (production build, faster pages),
`--lan` (open LearnHub to phones and other devices on your network; see below).

LearnHub listens on `127.0.0.1` only, because it can run code on this computer. `npm run dev` still works for
editing the app, but bash, PowerShell, Gradle, Docker and Kubernetes cells are switched on only by `npm start`.

**On your phone:** `npm start -- --lan` prints a network address to open on any device on the same Wi-Fi. Lessons,
notes and everything that runs in the browser (Python, JavaScript, TypeScript, SQL, MongoDB, Redis, React previews)
work there. Java, bash, PowerShell, Gradle, Docker and kubectl cells are switched off in this mode, because any device
on the network could otherwise send commands to this computer.

### No Node or Java installed? Use Docker

```bash
docker compose up --build
```

The image bundles Node 24, JDK 21, Maven 3.9 and PowerShell 7 (x86-64) and serves the same two URLs. Your notes stay
in `notes/`. Gradle is downloaded inside the container on first use. Docker and kubectl cells are not available inside
the container; use `npm start` on the host for those.

## The sandbox: edit and run anything

Every code block is a sandbox. Runnable blocks have **Run**; read-only examples show **Edit & run** when you
hover them. The **Sandbox** page in the top menu is a free scratchpad for every runtime.

| Code | Where it runs |
|---|---|
| Python | Pyodide in the browser; `import numpy`, `pandas`, `scipy` and other Pyodide packages load automatically |
| JavaScript, TypeScript | a Web Worker in the browser |
| Java | your JDK. Cells that import Spring, Hibernate/JPA, H2, Jackson, JUnit or Mockito compile against the workbench's Maven classpath (resolved once, then cached) |
| SQL (SQLite, MySQL dialect, PostgreSQL), MongoDB, Redis | in the browser (sql.js, PGlite, emulators) |
| React (TSX/JSX), HTML, CSS | a live preview in a sandboxed frame; React 19 and Babel load from a CDN |
| bash | Git Bash (Windows) or bash, in a scratch folder per lesson |
| PowerShell | PowerShell 7 (`pwsh`) if installed, otherwise Windows PowerShell |
| Gradle | build scripts (Kotlin DSL or Groovy); `// gradle: <tasks>` picks the tasks. Gradle is downloaded once if it is not installed |
| Dockerfile | `docker build` (start Docker Desktop first) |
| Kubernetes YAML | `kubectl apply` into the `learnhub` namespace when a cluster is reachable; otherwise an offline check. To get a cluster, turn on Docker Desktop's Kubernetes (Settings → Kubernetes → Enable Kubernetes) |

Optional: a self-hosted Piston for shared deployments — `docker run -p 2000:2000 ghcr.io/engineer-man/piston`
and `PISTON_URL=http://localhost:2000/api/v2` (plain Java only).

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
