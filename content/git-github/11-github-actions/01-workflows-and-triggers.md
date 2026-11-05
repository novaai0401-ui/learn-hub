---
title: Workflows, events and triggers
description: The anatomy of a workflow file (on, jobs, runs-on, steps, uses vs run), the main events and their filters, contexts and expressions, GITHUB_TOKEN, runners, and a from-scratch trigger matcher for branch and path filters.
minutes: 18
objectives:
  - Read and write a workflow file from memory
  - Choose the right events and filters (push, pull_request, workflow_dispatch, schedule)
  - Predict whether a push triggers a workflow
---

## Explain it like I'm 10

GitHub Actions is a robot helper that runs tasks for you, like testing code, whenever something happens in your repository. A workflow file says which events wake the robot and what steps it should do.

Think of an automatic doorbell camera. You set rules: "When someone rings, take a photo; when a parcel arrives, send me a message." In Actions, the events are things like a push or a pull request, and the steps are commands or ready-made actions.

Tiny example: a workflow says "on push to main, but only if files in src/ changed, run npm test on ubuntu-latest". You push a change to README.md: nothing runs. You push a change to src/app.js: the tests run.

Words to know:
- **Workflow**: a YAML file in .github/workflows describing automation.
- **Event / trigger**: what starts a workflow, under the "on" key.
- **Job**: a group of steps that runs on one machine.
- **Step**: one command ("run") or reusable action ("uses").
- **Runner**: the machine that runs a job.
- **Context / expression**: data like github.ref read with ${{ }}.
- **GITHUB_TOKEN**: an automatic, short-lived token for the workflow.
- **Concurrency**: a rule that limits or cancels overlapping runs.

## Anatomy

```yaml
# .github/workflows/ci.yml
name: CI
on:
  push:
    branches: [main]
  pull_request:
    branches: [main]
    paths-ignore: ["docs/**", "**.md"]
  workflow_dispatch:
    inputs:
      debug: { type: boolean, default: false }

permissions:
  contents: read              # least privilege for GITHUB_TOKEN

concurrency:
  group: ci-${{ github.ref }}
  cancel-in-progress: true    # a new push cancels the old run on the same ref

jobs:
  test:
    runs-on: ubuntu-latest
    timeout-minutes: 15
    steps:
      - uses: actions/checkout@v4          # an action: a reusable step
      - uses: actions/setup-node@v4
        with: { node-version: 22, cache: npm }
      - run: npm ci                         # a shell command
      - run: npm test -- --ci
        env:
          CI: true
```

* A **workflow** is a YAML file in `.github/workflows/`. An **event** triggers a **run**; a run has **jobs** (each
  on a fresh runner VM/container, in parallel unless `needs` orders them); a job has **steps** that share the
  runner's filesystem.
* `uses:` runs an action (`owner/repo@ref`, `./local/path`, or `docker://image`); `run:` runs a shell command.
* **Runners**: GitHub-hosted (`ubuntu-latest`, `windows-latest`, `macos-latest`, larger runners, ARM), or
  self-hosted (your machines, labels like `[self-hosted, linux, gpu]`).

## Events you must know

| Event | Fires on | Notes |
|---|---|---|
| `push` | commits/tags pushed | filters: `branches`, `tags`, `paths` (and `-ignore` variants) |
| `pull_request` | PR opened/synchronize/reopened (default types) | runs on the merge ref; fork PRs get no secrets, read-only token |
| `pull_request_target` | same, but in the **base** repo's context | has secrets: dangerous if you check out PR code |
| `workflow_dispatch` | manual "Run workflow" / API | typed `inputs` |
| `schedule` | cron (UTC), default branch only | `- cron: "0 6 * * 1-5"`, can be delayed at busy times |
| `release`, `workflow_run`, `workflow_call` | release published, another workflow finished, called as reusable | |
| `merge_group` | merge queue | required if you use a merge queue |
| `repository_dispatch` | external API call | custom event types |

Filters combine: for `push` with both `branches` and `paths`, **both** must match. `paths` filters look at changed
files; if a push has more than 1,000 changed files or the diff cannot be computed, the workflow runs anyway.

## Contexts and expressions

`${{ <expression> }}` reads **contexts**: `github` (event, ref, sha, actor, repository), `env`, `vars`, `secrets`,
`inputs`, `matrix`, `needs`, `steps`, `runner`, `job`. Functions: `contains()`, `startsWith()`, `format()`,
`toJSON()`, `fromJSON()`, `hashFiles()`, status checks `success()`, `failure()`, `always()`, `cancelled()`.

```yaml
- name: Deploy
  if: github.event_name == 'push' && github.ref == 'refs/heads/main'
  run: ./deploy.sh
- name: Notify on failure
  if: failure()
  run: echo "failed at ${{ github.sha }}"
- id: meta
  run: echo "version=$(jq -r .version package.json)" >> "$GITHUB_OUTPUT"   # step output
- run: echo "Building ${{ steps.meta.outputs.version }}"
- run: echo "Run summary" >> "$GITHUB_STEP_SUMMARY"
```

`GITHUB_TOKEN` is an automatic, short-lived token scoped to the repository, expiring when the job ends. Its
permissions come from the `permissions:` key (default read-only for new repos/orgs). Events caused by
`GITHUB_TOKEN` (e.g. pushing a commit) do **not** trigger new workflow runs, except `workflow_dispatch` and
`repository_dispatch`, which prevents infinite loops.

## Concurrency, precisely

`concurrency` puts runs (workflow level) or jobs (job level) into a named **group**. At most one is *running* per
group. The detail interviewers probe is what happens to the *waiting* ones:

* Default (`queue: single`): at most **one** run can be `pending` in the group. A newer arrival **cancels the existing
  pending run**, so three quick pushes leave the running one plus only the newest pending: intermediate ones are
  dropped, not queued.
* `cancel-in-progress: true`: the newcomer also cancels the **running** one. Right for PR CI, wrong for deploys.
* `queue: max` (newer option): up to 100 runs wait in order; beyond that, extra runs are cancelled. It cannot be
  combined with `cancel-in-progress: true`.
* Groups are global to the repository, so include the workflow name and ref: `${{ github.workflow }}-${{ github.ref }}`.
  For deploys use a fixed group like `deploy-production` without cancellation.

```js run
// Simulates one concurrency group. Events arrive in order; "finish" completes the running run.
function group(events, { cancelInProgress = false, queue = "single" } = {}) {
  let running = null; const pending = []; const log = [];
  const startNext = () => { if (!running && pending.length) { running = pending.shift(); log.push(`start ${running}`); } };
  for (const e of events) {
    if (e === "finish") { log.push(`done ${running}`); running = null; startNext(); continue; }
    if (cancelInProgress && running) { log.push(`cancel running ${running}`); running = null; }
    if (queue === "single" && pending.length) log.push(`cancel pending ${pending.pop()}`);
    if (queue === "max" && pending.length >= 100) { log.push(`cancel ${e} (queue full)`); continue; }
    pending.push(e); startNext();
  }
  return log.join(", ");
}
const pushes = ["run1", "run2", "run3", "run4", "finish", "finish"];
console.log("default:      ", group(pushes));
console.log("cancel:       ", group(pushes, { cancelInProgress: true }));
console.log("queue max:    ", group([...pushes, "finish", "finish"], { queue: "max" }));
```

With the default, `run2` and `run3` are cancelled while waiting and only `run4` runs after `run1`. That is why a
deploy group without `queue: max` can skip intermediate commits (usually fine, because the newest commit contains
them).

## Simulating the trigger decision

```python run
from fnmatch import fnmatchcase

def glob(pattern, value):
    # GitHub filter globs: ** crosses "/", * does not (approximated by fnmatch on segments)
    if "**" in pattern:
        return fnmatchcase(value, pattern.replace("**", "*"))
    return fnmatchcase(value, pattern) and value.count("/") == pattern.count("/")

def matches(filters, values):
    """Ordered include/exclude list: later '!pattern' lines can exclude."""
    hit = False
    for f in filters:
        if f.startswith("!"):
            if hit and glob(f[1:], values): hit = False
        elif glob(f, values):
            hit = True
    return hit

def triggers(on_push, branch, changed):
    if "branches" in on_push and not matches(on_push["branches"], branch):
        return False
    if "branches-ignore" in on_push and any(glob(p, branch) for p in on_push["branches-ignore"]):
        return False
    if "paths" in on_push and not any(matches(on_push["paths"], f) for f in changed):
        return False
    if "paths-ignore" in on_push and all(any(glob(p, f) for p in on_push["paths-ignore"]) for f in changed):
        return False
    return True

on_push = {"branches": ["main", "release/**", "!release/**-alpha"], "paths": ["src/**", "package.json"]}
cases = [
    ("main", ["src/app.ts"]),
    ("main", ["docs/readme.md"]),
    ("release/1.4", ["package.json"]),
    ("release/2.0-alpha", ["src/x.ts"]),
    ("feature/login", ["src/app.ts"]),
]
for branch, files in cases:
    print(f"{branch:18} {files} -> {triggers(on_push, branch, files)}")
```

This is a simplified model of GitHub's documented filter semantics (patterns evaluated in order, `!` negates
earlier matches, `**` crosses directory separators).

## Exercise

Using the same `triggers` function, configure `on_push` with `paths-ignore` so that pushes to **any** branch that
change only Markdown files or anything under `docs/` do not run. Print the decisions for the three cases.

```python exercise id=paths-ignore
from fnmatch import fnmatchcase

def glob(pattern, value):
    if "**" in pattern:
        return fnmatchcase(value, pattern.replace("**", "*"))
    return fnmatchcase(value, pattern) and value.count("/") == pattern.count("/")

def triggers(on_push, branch, changed):
    if "paths-ignore" in on_push and all(any(glob(p, f) for p in on_push["paths-ignore"]) for f in changed):
        return False
    return True

on_push = {}   # TODO
print(triggers(on_push, "main", ["README.md", "docs/guide/setup.txt"]))
print(triggers(on_push, "feat/x", ["README.md", "src/app.py"]))
print(triggers(on_push, "main", ["notes/CHANGELOG.md"]))
```

```text expect id=paths-ignore
False
True
False
```

```python solution id=paths-ignore
from fnmatch import fnmatchcase

def glob(pattern, value):
    if "**" in pattern:
        return fnmatchcase(value, pattern.replace("**", "*"))
    return fnmatchcase(value, pattern) and value.count("/") == pattern.count("/")

def triggers(on_push, branch, changed):
    if "paths-ignore" in on_push and all(any(glob(p, f) for p in on_push["paths-ignore"]) for f in changed):
        return False
    return True

on_push = {"paths-ignore": ["**.md", "docs/**"]}
print(triggers(on_push, "main", ["README.md", "docs/guide/setup.txt"]))
print(triggers(on_push, "feat/x", ["README.md", "src/app.py"]))
print(triggers(on_push, "main", ["notes/CHANGELOG.md"]))
```

Concurrency: using a copy of the simulator, predict the default behaviour for events `a`, `b`, `c`, `finish`,
`finish`, then the same with `cancelInProgress: true`. Print both logs.

```js exercise id=concurrency
function group(events, { cancelInProgress = false, queue = "single" } = {}) {
  let running = null; const pending = []; const log = [];
  const startNext = () => { if (!running && pending.length) { running = pending.shift(); log.push(`start ${running}`); } };
  for (const e of events) {
    if (e === "finish") { log.push(`done ${running}`); running = null; startNext(); continue; }
    if (cancelInProgress && running) { log.push(`cancel running ${running}`); running = null; }
    if (queue === "single" && pending.length) log.push(`cancel pending ${pending.pop()}`);
    if (queue === "max" && pending.length >= 100) { log.push(`cancel ${e} (queue full)`); continue; }
    pending.push(e); startNext();
  }
  return log.join(", ");
}
// TODO: print group(["a", "b", "c", "finish", "finish"]) and the cancelInProgress variant
```

```text expect id=concurrency
start a, cancel pending b, done a, start c, done c
start a, cancel running a, start b, cancel running b, start c, done c, done null
```

```js solution id=concurrency
function group(events, { cancelInProgress = false, queue = "single" } = {}) {
  let running = null; const pending = []; const log = [];
  const startNext = () => { if (!running && pending.length) { running = pending.shift(); log.push(`start ${running}`); } };
  for (const e of events) {
    if (e === "finish") { log.push(`done ${running}`); running = null; startNext(); continue; }
    if (cancelInProgress && running) { log.push(`cancel running ${running}`); running = null; }
    if (queue === "single" && pending.length) log.push(`cancel pending ${pending.pop()}`);
    if (queue === "max" && pending.length >= 100) { log.push(`cancel ${e} (queue full)`); continue; }
    pending.push(e); startNext();
  }
  return log.join(", ");
}
console.log(group(["a", "b", "c", "finish", "finish"]));
console.log(group(["a", "b", "c", "finish", "finish"], { cancelInProgress: true }));
```

The second `finish` in the cancel case finds nothing running (`done null`): with cancellation only the last push
ever completes.

## Interview check

**Q: Workflow, job, step, action: define each.**
> A workflow is a YAML file triggered by events. A run executes its jobs; each job runs on its own runner, in parallel unless ordered with `needs`. Steps run sequentially inside a job sharing the filesystem. An action is a reusable step (JavaScript, Docker or composite) referenced with `uses:`.

**Q: `pull_request` vs `pull_request_target`?**
> `pull_request` runs the PR's code in a restricted context (for forks: no secrets, read-only token). `pull_request_target` runs the *base branch's* workflow with secrets and a write token; checking out and executing the PR's code there lets attackers steal secrets ("pwn request"). Use it only for labelling/commenting without running PR code.

**Q: Why didn't my workflow run after a bot pushed a commit with `GITHUB_TOKEN`?**
> By design, events triggered by `GITHUB_TOKEN` do not start new workflow runs (to prevent recursion). Use a GitHub App token, or trigger explicitly with `workflow_dispatch`/`workflow_call`.

**Q: How do you stop redundant runs when someone pushes five times quickly?**
> `concurrency` with a group per workflow and ref and `cancel-in-progress: true`. Not for production deploys: there use a fixed group without cancellation. Note the default keeps only one pending run (newer arrivals cancel the waiting one); use `queue: max` if every run must wait its turn.

**Q: How do you pass data between steps?**
> Write `name=value` to `$GITHUB_OUTPUT` in a step with an `id`, then read `steps.<id>.outputs.name`. Environment variables for later steps via `$GITHUB_ENV`; markdown summaries via `$GITHUB_STEP_SUMMARY`.
