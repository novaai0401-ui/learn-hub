---
title: Commit hygiene, Conventional Commits and automated versioning
description: What makes a good commit and PR, Conventional Commits, trailers like Co-authored-by, and a from-scratch release calculator that derives the next semantic version and changelog from commit messages.
minutes: 14
objectives:
  - Write atomic commits with useful messages and trailers
  - Parse Conventional Commits and compute the next semver
  - Explain how release-please and semantic-release use them
---

## Explain it like I'm 10

Good commit hygiene means each commit does one clear thing and has a message explaining why. Conventional Commits adds a simple format to messages so tools can work out the next version number and the changelog automatically.

Think of labelling boxes when moving house. "Kitchen: plates" is far more useful than "stuff". If every box label starts with a type, a helper can count: "three boxes of new things, one fragile box", and plan accordingly.

Tiny example: since v1.2.0 you have "fix: rounding in total", "feat: add coupons" and "docs: readme". A "feat" bumps the minor number, so the next version is v1.3.0. If any commit said "feat!: remove old API" or had "BREAKING CHANGE:", it would be v2.0.0.

Words to know:
- **Atomic commit**: one commit that contains one logical change.
- **Conventional Commits**: messages like "type(scope): summary".
- **feat / fix**: new feature / bug fix commit types.
- **Breaking change**: a change that can break existing users.
- **Trailer**: a "Key: value" line at the end of a message, like Co-authored-by.
- **Changelog**: a list of changes per version.

## Atomic commits

One logical change per commit: it builds, tests pass, and the message explains *why*. Benefits: easy review, clean
revert, precise bisect, readable blame. Mechanics you already have: `add -p`, `commit --fixup`, `rebase -i
--autosquash`, `rebase -x`.

```text
fix(auth): refresh token before expiry instead of after 401

Clients retried every request once after a 401, doubling traffic during
token rotation. Refresh proactively 60s before `exp`.

Fixes #4312
Co-authored-by: Grace Hopper <grace@example.com>
```

**Trailers** (`Key: value` lines at the end) are parsed by tools: `Co-authored-by` (GitHub credits co-authors),
`Signed-off-by` (DCO, `git commit -s`), `Fixes #123`/`Closes #123` (GitHub closes the issue when merged to the
default branch). `git interpret-trailers` and `git log --format='%(trailers)'` read them.

```bash run
git init -q -b main
echo a > a; git add a
git commit -q -m "feat(api): add search" -m "Supports prefix queries." --trailer "Co-authored-by: Grace <grace@example.com>" --trailer "Fixes: #42"
git log -1 --format='%s'
git log -1 --format='%(trailers:key=Co-authored-by,valueonly)'
git log -1 --format='%(trailers:key=Fixes,valueonly)'
```

## Conventional Commits to semver

`type(scope)!: description`. `fix` = PATCH, `feat` = MINOR, `!` or a `BREAKING CHANGE:` footer = MAJOR; other
types (`docs`, `chore`, `refactor`, `test`, `ci`, `perf`, `build`) do not bump by themselves (perf often configured
as patch). Here is the core of what release-please / semantic-release do:

```python run
import re

PAT = re.compile(r"^(?P<type>\w+)(\((?P<scope>[^)]+)\))?(?P<bang>!)?: (?P<desc>.+)$")

def next_version(current, messages):
    major, minor, patch = map(int, current.lstrip("v").split("."))
    bump, notes = None, {"Breaking": [], "Features": [], "Fixes": []}
    rank = {"patch": 1, "minor": 2, "major": 3}
    for msg in messages:
        subject, _, body = msg.partition("\n")
        m = PAT.match(subject)
        if not m:
            continue
        breaking = m["bang"] or "BREAKING CHANGE:" in body
        kind = "major" if breaking else {"feat": "minor", "fix": "patch"}.get(m["type"])
        if breaking: notes["Breaking"].append(m["desc"])
        elif m["type"] == "feat": notes["Features"].append(m["desc"])
        elif m["type"] == "fix": notes["Fixes"].append(m["desc"])
        if kind and (bump is None or rank[kind] > rank[bump]):
            bump = kind
    if bump is None:
        return current, notes
    if major == 0 and bump == "major":   # common pre-1.0 convention: breaking bumps minor
        bump = "minor"
    if bump == "major": major, minor, patch = major + 1, 0, 0
    elif bump == "minor": minor, patch = minor + 1, 0
    else: patch += 1
    return f"v{major}.{minor}.{patch}", notes

commits = ["fix(ui): button alignment", "feat(api): add search", "docs: readme", "chore: bump deps"]
v, notes = next_version("v1.4.2", commits)
print(v, {k: n for k, n in notes.items() if n})
print(next_version("v1.4.2", ["refactor!: drop Node 18 support"])[0])
print(next_version("v1.4.2", ["feat: x\n\nBREAKING CHANGE: config renamed"])[0])
print(next_version("v1.4.2", ["docs: typo", "ci: cache"])[0])
```

In practice: **release-please** (Google) opens a "release PR" that accumulates the changelog and version bump;
merging it tags and creates the GitHub Release. **semantic-release** computes and publishes directly on each merge.
With squash merging, the **PR title** becomes the commit subject, so lint PR titles in CI.

## Exercise

Implement `bump(current, messages)` that returns the next version (`vX.Y.Z`) using only: `feat` = minor, `fix` =
patch, `!` after the type/scope = major. Print the results for the three cases below.

```python exercise id=semver
import re

def bump(current, messages):
    # TODO
    return current

print(bump("v2.3.4", ["fix: a", "fix(core): b"]))
print(bump("v2.3.4", ["fix: a", "feat: b"]))
print(bump("v2.3.4", ["feat(api)!: remove v1 endpoints", "fix: c"]))
```

```text expect id=semver
v2.3.5
v2.4.0
v3.0.0
```

```python solution id=semver
import re

def bump(current, messages):
    major, minor, patch = map(int, current[1:].split("."))
    level = 0
    for m in messages:
        hit = re.match(r"^(\w+)(\([^)]*\))?(!)?: ", m)
        if not hit:
            continue
        if hit.group(3): level = max(level, 3)
        elif hit.group(1) == "feat": level = max(level, 2)
        elif hit.group(1) == "fix": level = max(level, 1)
    if level == 3: return f"v{major + 1}.0.0"
    if level == 2: return f"v{major}.{minor + 1}.0"
    if level == 1: return f"v{major}.{minor}.{patch + 1}"
    return current

print(bump("v2.3.4", ["fix: a", "fix(core): b"]))
print(bump("v2.3.4", ["fix: a", "feat: b"]))
print(bump("v2.3.4", ["feat(api)!: remove v1 endpoints", "fix: c"]))
```

## Interview check

**Q: What makes a good commit message?**
> A concise imperative subject (what), a body that explains why and any trade-offs, and references/trailers (issue, co-authors). It should make sense to someone running `git log` or `blame` two years later.

**Q: How do Conventional Commits map to semver?**
> `fix` to patch, `feat` to minor, `!` or `BREAKING CHANGE:` footer to major; other types do not trigger a release unless configured.

**Q: With squash merging, how do you keep Conventional Commits?**
> The PR title becomes the squash commit subject: validate PR titles in CI (e.g. an action like amannn/action-semantic-pull-request), and set the repository's default squash message to the PR title and description.

**Q: What are commit trailers used for?**
> Machine-readable metadata: `Co-authored-by` credits pair partners on GitHub, `Signed-off-by` certifies the DCO, `Fixes #N` closes issues, `Change-Id` for Gerrit, `Reviewed-by` in kernel-style workflows.

**Q: Why are atomic commits important for operations?**
> A bad deploy can be rolled back by reverting one focused commit, and `git bisect` lands on a small change rather than a 3,000-line mixed commit.

```bash setup
export GIT_CONFIG_GLOBAL=/dev/null GIT_CONFIG_NOSYSTEM=1 GIT_EDITOR=true GIT_PAGER=cat
export GIT_AUTHOR_NAME=Learner GIT_AUTHOR_EMAIL=learner@example.com GIT_COMMITTER_NAME=Learner GIT_COMMITTER_EMAIL=learner@example.com
export GIT_CONFIG_COUNT=4 GIT_CONFIG_KEY_0=core.autocrlf GIT_CONFIG_VALUE_0=false GIT_CONFIG_KEY_1=advice.detachedHead GIT_CONFIG_VALUE_1=false GIT_CONFIG_KEY_2=gc.auto GIT_CONFIG_VALUE_2=0 GIT_CONFIG_KEY_3=init.defaultBranch GIT_CONFIG_VALUE_3=main
mk() { echo "$1" >> "${2:-notes.txt}"; git add -A; git commit -qm "$1"; }
mkdir -p work && cd work
```
