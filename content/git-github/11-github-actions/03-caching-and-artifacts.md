---
title: Caching and artifacts
description: actions/cache keys, restore-keys and hashFiles, cache scope and eviction, setup-* built-in caching, artifacts for passing files between jobs and keeping build outputs, and a from-scratch cache-key resolver.
minutes: 15
objectives:
  - Design cache keys that are correct and give high hit rates
  - Explain cache scoping between branches and PRs
  - Choose between cache and artifacts
---

## Explain it like I'm 10

Caching saves files that are slow to recreate, like downloaded libraries, so the next run can reuse them. Artifacts save files a run produces, like a build or test report, so other jobs or people can use them.

Think of a school art room. The cache is the shelf of pre-mixed paints: if today's colours match yesterday's label, you reuse them instead of mixing again. An artifact is the finished painting you hand to the next class or take home.

Tiny example: the cache key is "npm-" plus a hash of package-lock.json. If the lock file is unchanged, the key matches and node_modules downloads in seconds. If it changed, "restore-keys: npm-" grabs the most recent similar cache as a starting point. The build job uploads dist/ as an artifact; the deploy job downloads it.

Where the picture stops working: a cache is a speed-up that may be missing or evicted at any time; never rely on it for correctness.

Words to know:
- **Cache key**: the exact label a cache is saved and looked up under.
- **restore-keys**: fallback prefixes for a near match.
- **hashFiles**: a function that fingerprints files for a key.
- **Scope / eviction**: which branches can read a cache / old caches being deleted.
- **Artifact**: a file uploaded from a run to keep or share between jobs.

## Cache vs artifact

| | Cache (`actions/cache`) | Artifact (`actions/upload-artifact` / `download-artifact`) |
|---|---|---|
| Purpose | speed up runs by reusing dependencies (`~/.npm`, `~/.m2`, `.gradle`) | pass files between jobs, keep outputs (test reports, binaries) |
| Lifetime | evicted after 7 days unused or when the repo exceeds its cache quota (10 GB default) | retention (default 90 days, configurable) |
| Correctness | may miss; must never be required | guaranteed for that run |
| Mutability | a key is immutable once saved | immutable per name (v4) |

## Keys and restore-keys

```yaml
- uses: actions/cache@v4
  with:
    path: ~/.npm
    key: npm-${{ runner.os }}-${{ hashFiles('**/package-lock.json') }}
    restore-keys: |
      npm-${{ runner.os }}-
- run: npm ci
```

1. Exact match on `key`: cache hit (`steps.<id>.outputs.cache-hit == 'true'`), and no save at the end.
2. Otherwise, try each `restore-keys` **prefix** in order; the most recently created matching entry wins
   (partial restore). The job then saves a new entry under `key` at the end.
3. Otherwise, miss.

`hashFiles()` hashes the matching files (SHA-256), so the key changes exactly when the lockfile changes. Include
the OS (and architecture/tool versions) in the key: caches are not portable across OSes.

**Scope**: a run can restore caches created on its own branch, then the **base branch** (for PRs), then the
**default branch**. Caches created in a PR are not visible to other PRs or to main, so a malicious PR cannot poison
main's cache through the normal flow. Warm caches on main.

Most `setup-*` actions cache for you: `actions/setup-node` with `cache: npm`, `setup-java` with `cache: maven`,
`setup-python` with `cache: pip`.

```python run
import hashlib

def hash_files(files: dict, pattern_suffix: str) -> str:
    h = hashlib.sha256()
    for path in sorted(p for p in files if p.endswith(pattern_suffix)):
        h.update(hashlib.sha256(files[path].encode()).digest())
    return h.hexdigest()[:12]

def restore(cache: list, key: str, restore_keys: list, branch_chain: list):
    """cache: list of (branch, key, created_order). Search branch scopes in order."""
    for branch in branch_chain:
        scoped = [c for c in cache if c[0] == branch]
        for c in scoped:
            if c[1] == key:
                return "hit", c
        for prefix in restore_keys:
            cands = sorted((c for c in scoped if c[1].startswith(prefix)), key=lambda c: -c[2])
            if cands:
                return "partial", cands[0]
    return "miss", None

files = {"package-lock.json": '{"lockfileVersion":3,"deps":{"a":"1.0.0"}}', "src/app.js": "x"}
key = f"npm-Linux-{hash_files(files, 'package-lock.json')}"
cache = [("main", "npm-Linux-oldhash00000", 1), ("main", "npm-Linux-oldhash11111", 2), ("feature", key, 3)]

print(restore(cache, key, ["npm-Linux-"], ["feature", "main"])[0])                 # this branch saved it
print(restore(cache, key, ["npm-Linux-"], ["pr-42", "main"]))                      # PR: falls back to main, newest prefix match
print(restore(cache, key, ["npm-Windows-"], ["pr-42", "main"])[0])
files["package-lock.json"] = files["package-lock.json"].replace("1.0.0", "1.0.1")
print("lockfile changed -> new key:", f"npm-Linux-{hash_files(files, 'package-lock.json')}" != key)
```

## Artifacts

```yaml
build:
  runs-on: ubuntu-latest
  steps:
    - uses: actions/checkout@v4
    - run: npm ci && npm run build
    - uses: actions/upload-artifact@v4
      with:
        name: dist
        path: dist/
        retention-days: 7
        if-no-files-found: error
deploy:
  needs: build
  runs-on: ubuntu-latest
  steps:
    - uses: actions/download-artifact@v4
      with: { name: dist, path: dist }
    - run: ls dist
```

In v4, artifact names must be unique per run (matrix legs: `name: report-${{ matrix.os }}`, then download with
`pattern: report-*` and `merge-multiple: true`). Build once, promote the same artifact through environments,
instead of rebuilding per environment.

## Exercise

Write `cache_key(os, lockfiles)` returning `"deps-<os>-<first 8 hex of sha256>"` where the hash covers the
lockfiles' contents **in sorted path order** (concatenate `path + "\n" + content` for each). Show that reordering the
dict does not change the key, and that editing one file does.

```python exercise id=cache-key
import hashlib

def cache_key(os, lockfiles):
    # TODO
    return ""

a = {"web/package-lock.json": "A1", "api/package-lock.json": "B1"}
b = {"api/package-lock.json": "B1", "web/package-lock.json": "A1"}
c = {"api/package-lock.json": "B2", "web/package-lock.json": "A1"}
print(cache_key("Linux", a) == cache_key("Linux", b))
print(cache_key("Linux", a) == cache_key("Linux", c))
print(cache_key("Linux", a).startswith("deps-Linux-"), len(cache_key("Linux", a)))
```

```text expect id=cache-key
True
False
True 19
```

```python solution id=cache-key
import hashlib

def cache_key(os, lockfiles):
    h = hashlib.sha256()
    for path in sorted(lockfiles):
        h.update((path + "\n" + lockfiles[path]).encode())
    return f"deps-{os}-{h.hexdigest()[:8]}"

a = {"web/package-lock.json": "A1", "api/package-lock.json": "B1"}
b = {"api/package-lock.json": "B1", "web/package-lock.json": "A1"}
c = {"api/package-lock.json": "B2", "web/package-lock.json": "A1"}
print(cache_key("Linux", a) == cache_key("Linux", b))
print(cache_key("Linux", a) == cache_key("Linux", c))
print(cache_key("Linux", a).startswith("deps-Linux-"), len(cache_key("Linux", a)))
```

## Interview check

**Q: Cache or artifact for the built `dist/` folder needed by a deploy job?**
> Artifact. Caches are best-effort and may be evicted or missed; artifacts are guaranteed within the run and are the way to pass files between jobs.

**Q: What makes a good cache key?**
> OS/arch + tool version + `hashFiles` of the lockfile, so it changes exactly when dependencies change, plus `restore-keys` prefixes for partial hits. Cache the package manager's download cache, not `node_modules` built for another environment, unless you know it is safe.

**Q: Can a pull request poison the main branch's cache?**
> Not through normal scoping: caches written in a PR's context are only visible to that PR. Risks come from workflows running in the default branch's context with untrusted input (`pull_request_target`, `workflow_run`), so never restore-then-execute untrusted content there.

**Q: The cache never hits. What do you check?**
> Whether the key includes something that changes every run (a timestamp, `github.sha`), the OS mismatch, branch scope (caches from other PRs are invisible), whether the save step ran (jobs that fail do not save by default), and eviction from the size quota.

**Q: How do you collect test reports from a matrix?**
> Upload one artifact per leg with a unique name (`report-${{ matrix.os }}`), then a downstream job downloads with `pattern` and `merge-multiple`, and publishes a combined report or job summary.
