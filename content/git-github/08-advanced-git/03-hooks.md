---
title: Hooks and pre-commit checks
description: Client-side hooks (pre-commit, commit-msg, pre-push), how Git runs them, core.hooksPath for shared hooks, the pre-commit framework and Husky, server-side hooks, and why CI must still enforce everything.
minutes: 14
objectives:
  - Write pre-commit and commit-msg hooks that block bad commits
  - Share hooks with core.hooksPath or a framework
  - Explain why hooks are not a security boundary
---

## Explain it like I'm 10

Hooks are small scripts Git runs automatically at certain moments, like just before a commit or just before a push. Teams use them to catch mistakes early, such as bad formatting or a missing ticket number.

Think of a door that beeps "Did you take your keys?" when you leave. Helpful, but you can walk out anyway. Hooks are like that beep: anyone can skip them. The real lock is at the school gate, which is CI, the server-side checks that everyone must pass.

Tiny example: a pre-commit hook runs the linter. If it finds an error it exits with a non-zero code and the commit is stopped. A commit-msg hook rejects messages that do not start with "feat:" or "fix:".

Words to know:
- **Hook**: a script Git runs at a specific event.
- **pre-commit / commit-msg / pre-push**: hooks before commit, after writing the message, before pushing.
- **core.hooksPath**: a setting pointing Git to a shared hooks folder.
- **pre-commit framework / Husky**: tools that install and manage hooks for a team.
- **Server-side hook**: a hook that runs on the server when a push arrives.
- **--no-verify**: a flag that skips client hooks.
- **CI**: automated checks on a server that cannot be skipped.

## What a hook is

An executable file in `.git/hooks/` (or the directory in `core.hooksPath`) named after an event. Git runs it at that
point; for "pre-" hooks a **non-zero exit aborts** the operation.

| Hook | Runs | Typical use |
|---|---|---|
| `pre-commit` | before the message is asked for | lint/format staged files, block secrets and huge files |
| `prepare-commit-msg` | before the editor opens | insert a ticket id from the branch name |
| `commit-msg` | with the message file as `$1` | enforce Conventional Commits |
| `post-commit`, `post-checkout`, `post-merge` | after | notifications, `npm install` when the lockfile changed |
| `pre-push` | before pushing, refs on stdin | run tests, block pushes to main |
| `pre-rebase` | before rebase | refuse to rebase published branches |
| server: `pre-receive`, `update`, `post-receive` | on the server | policy, deploys (GitHub uses rulesets/Actions instead) |

`.git/hooks` is **not versioned** and not cloned. To share hooks, commit them in a folder and point
`core.hooksPath` at it (Husky does exactly this), or use a framework.

```bash run
git init -q -b main
mkdir -p .githooks
cat > .githooks/pre-commit <<'EOF'
#!/bin/sh
# block secrets in staged content
if git diff --cached -U0 | grep -qE '^\+.*(AKIA[0-9A-Z]{16}|BEGIN [A-Z ]*PRIVATE KEY)'; then
  echo "pre-commit: possible secret in staged changes" >&2
  exit 1
fi
EOF
cat > .githooks/commit-msg <<'EOF'
#!/bin/sh
grep -qE '^(feat|fix|docs|chore|refactor|test|ci|perf|build)(\([a-z-]+\))?!?: .+' "$1" || {
  echo "commit-msg: use Conventional Commits, e.g. 'feat(api): add search'" >&2; exit 1; }
EOF
chmod +x .githooks/*
git config core.hooksPath .githooks
echo "key=AKIAABCDEFGHIJKLMNOP" > cfg; git add cfg
git commit -qm "feat: add cfg" 2>/dev/null || echo "blocked by pre-commit"
echo "key=from-env" > cfg; git add cfg
git commit -qm "added config" 2>/dev/null || echo "blocked by commit-msg"
git commit -qm "feat(config): read key from env" && echo "committed"
git commit --allow-empty -qm "whatever" --no-verify && echo "--no-verify skipped both hooks"
git log --format=%s
```

## Frameworks

**pre-commit** (Python, language-agnostic): `.pre-commit-config.yaml` lists hooks pinned by version; `pre-commit
install` writes the Git hook; it runs only on staged files, in isolated environments.

```yaml
repos:
  - repo: https://github.com/pre-commit/pre-commit-hooks
    rev: v5.0.0
    hooks:
      - id: trailing-whitespace
      - id: check-added-large-files
        args: ["--maxkb=500"]
      - id: detect-private-key
  - repo: https://github.com/gitleaks/gitleaks
    rev: v8.21.2
    hooks:
      - id: gitleaks
```

**Husky + lint-staged** (JavaScript): `npx husky init` sets `core.hooksPath=.husky` via the `prepare` script;
`.husky/pre-commit` runs `npx lint-staged`, which runs ESLint/Prettier on staged files only.

## Hooks are a convenience, not enforcement

Anyone can skip them (`--no-verify`, not installing them, another Git client). Every rule that matters must also
run **server-side**: required CI status checks, rulesets (commit message patterns, file size and path restrictions),
secret scanning push protection. Keep hooks fast (under a few seconds) or people will disable them.

## Exercise

Install a `pre-commit` hook (via `core.hooksPath=hooks`) that rejects any staged file larger than 100 bytes. Try to
commit a 200-byte file (print `rejected` on failure), then a small file. Print the committed file list.

```bash exercise id=hook-size
git init -q -b main
mkdir hooks
# TODO: write hooks/pre-commit, chmod +x, set core.hooksPath
head -c 200 /dev/zero | tr '\0' 'x' > big.txt
echo small > small.txt
```

```text expect id=hook-size
rejected
small.txt
```

```bash solution id=hook-size
git init -q -b main
mkdir hooks
cat > hooks/pre-commit <<'EOF'
#!/bin/sh
for f in $(git diff --cached --name-only --diff-filter=AM); do
  [ "$(wc -c < "$f")" -gt 100 ] && { echo "too big: $f" >&2; exit 1; }
done
exit 0
EOF
chmod +x hooks/pre-commit
git config core.hooksPath hooks
head -c 200 /dev/zero | tr '\0' 'x' > big.txt
echo small > small.txt
git add big.txt; git commit -qm "big" 2>/dev/null || echo rejected
git rm -q --cached big.txt
git add small.txt; git commit -qm "small"
git ls-files
```

## Interview check

**Q: Are hooks shared when you clone?**
> No. `.git/hooks` is local. Teams commit hooks to a directory and set `core.hooksPath` (Husky's approach) or use the pre-commit framework, usually wired up by a `prepare`/setup script.

**Q: Can hooks enforce policy?**
> Not reliably; `--no-verify` and other clients bypass them. Enforcement belongs on the server: required status checks, rulesets, push protection. Hooks give fast local feedback.

**Q: What input does `commit-msg` get, and `pre-push`?**
> `commit-msg` gets the path of the message file as `$1` (it may edit it). `pre-push` gets the remote name and URL as arguments and lines `<local ref> <local id> <remote ref> <remote id>` on stdin.

**Q: How do you make a pre-commit hook fast on a large repo?**
> Operate on staged files only (`git diff --cached --name-only`), cache tool environments (pre-commit does), and leave slow test suites to `pre-push` or CI.

**Q: Why should lint-staged check the staged content rather than the working file?**
> The commit records the index, not the working tree. If you lint the working file but stage an older version, a broken version can be committed; lint-staged stashes unstaged changes while running for that reason.

```bash setup
export GIT_CONFIG_GLOBAL=/dev/null GIT_CONFIG_NOSYSTEM=1 GIT_EDITOR=true GIT_PAGER=cat
export GIT_AUTHOR_NAME=Learner GIT_AUTHOR_EMAIL=learner@example.com GIT_COMMITTER_NAME=Learner GIT_COMMITTER_EMAIL=learner@example.com
export GIT_CONFIG_COUNT=4 GIT_CONFIG_KEY_0=core.autocrlf GIT_CONFIG_VALUE_0=false GIT_CONFIG_KEY_1=advice.detachedHead GIT_CONFIG_VALUE_1=false GIT_CONFIG_KEY_2=gc.auto GIT_CONFIG_VALUE_2=0 GIT_CONFIG_KEY_3=init.defaultBranch GIT_CONFIG_VALUE_3=main
mk() { echo "$1" >> "${2:-notes.txt}"; git add -A; git commit -qm "$1"; }
mkdir -p work && cd work
```
