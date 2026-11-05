---
title: Force pushing safely with --force-with-lease
description: Why force pushes destroy work, how --force-with-lease checks the remote first, its stale-fetch trap and --force-if-includes, and protecting branches server-side.
minutes: 12
objectives:
  - Explain what a force push overwrites
  - Use --force-with-lease (and --force-if-includes) correctly
  - Know the server-side protections
---

## Explain it like I'm 10

A normal force push says "make the server's branch exactly mine", even if someone else added work there, which can wipe out their commits. Force-with-lease is the polite version: "only overwrite if the server is still where I last saw it".

Imagine a whiteboard everyone writes on. A plain force push erases the board and writes your version. Force-with-lease first checks: "Is the board still exactly as I last saw it?" If a classmate added a line since then, you stop.

Tiny example: you rebased your branch and need to push. Meanwhile Zoe pushed commit Z. "git push --force-with-lease" sees the branch is not where you expected and refuses, saving Z.

The trap: if you fetch (perhaps automatically in your editor), your "last seen" updates to include Z, and the check passes anyway. "--force-if-includes" closes that gap.

Words to know:
- **Force push**: overwrite the remote branch even if it loses commits.
- **Lease**: the expected remote position you are checking against.
- **Stale fetch**: a fetch that updated your view without you looking at the new work.
- **--force-if-includes**: also require that you actually integrated the remote work.
- **Branch protection**: server rules that can block force pushes entirely.

## The problem with --force

After rebasing or amending a branch you already pushed, a normal push is rejected (not a fast-forward). `git push
--force` makes the remote ref point at your commit **unconditionally**. If a teammate pushed to that branch in the
meantime, their commits vanish from the remote.

## --force-with-lease

`git push --force-with-lease` says: "overwrite only if the remote ref is still where I last saw it" (your
`origin/<branch>`). If someone pushed since your last fetch, the push is rejected and nothing is lost.

```bash run
git init -q --bare ../server.git
git clone -q ../server.git me 2>/dev/null; cd me
echo 1 > f; git add f; git commit -qm "feat: start"; git push -q -u origin main
git clone -q ../../server.git ../mate
(cd ../mate && echo mate > m.txt && git add m.txt && git commit -qm "mate: important" && git push -q)
git commit -q --amend -m "feat: start (reworded)"      # I rewrite my already-pushed commit
git push -q --force-with-lease 2>/dev/null || echo "lease rejected: remote moved since my last fetch"
git ls-remote ../../server.git main >/dev/null && git --git-dir=../../server.git log --format=%s main
```

## The trap: fetching resets the lease

The lease compares against your remote-tracking ref. If you (or your IDE, in the background) **fetch** without
integrating, `origin/main` now includes your teammate's commit, the lease matches, and `--force-with-lease` happily
overwrites it. Two defences:

* `--force-if-includes` (Git 2.30+): also require that the remote tip is **in your branch's reflog** (you actually
  integrated it). Use `git push --force-with-lease --force-if-includes`.
* Explicit lease: `git push --force-with-lease=main:<expected-id>`.

```bash run
git init -q --bare ../server.git
git clone -q ../server.git me 2>/dev/null; cd me
echo 1 > f; git add f; git commit -qm start; git push -q -u origin main
git clone -q ../../server.git ../mate
(cd ../mate && echo m > m.txt && git add m.txt && git commit -qm "mate: work" && git push -q)
git commit -q --amend -m "start v2"
git fetch -q                                      # background fetch: lease now "matches"
git push -q --force-with-lease --force-if-includes 2>/dev/null || echo "force-if-includes rejected it"
git --git-dir=../../server.git log --format=%s main
```

## Server-side protection

On GitHub, branch protection or rulesets can **block force pushes** and deletions on `main` and `release/*`. That is
the real guarantee; client flags are hygiene. Alias the safe version and never type `--force`:

```bash
git config --global alias.pushf "push --force-with-lease --force-if-includes"
```

## Exercise

Same scenario: a teammate pushed `mate: fix`, you amended your pushed commit. Attempt a lease-protected force push
(print `rejected` if it fails), then do the right thing: rebase onto the remote and push normally. Print the server's
history.

```bash exercise id=lease
git init -q --bare ../server.git
git clone -q ../server.git me 2>/dev/null; cd me
echo 1 > f; git add f; git commit -qm "start"; git push -q -u origin main
git clone -q ../../server.git ../mate
(cd ../mate && echo m > m.txt && git add m.txt && git commit -qm "mate: fix" && git push -q)
echo note > mine.txt; git add mine.txt; git commit -q --amend -m "start, improved"
# TODO
```

```text expect id=lease
rejected
start, improved
mate: fix
start
```

```bash solution id=lease
git init -q --bare ../server.git
git clone -q ../server.git me 2>/dev/null; cd me
echo 1 > f; git add f; git commit -qm "start"; git push -q -u origin main
git clone -q ../../server.git ../mate
(cd ../mate && echo m > m.txt && git add m.txt && git commit -qm "mate: fix" && git push -q)
echo note > mine.txt; git add mine.txt; git commit -q --amend -m "start, improved"
git push -q --force-with-lease 2>/dev/null || echo rejected
git pull -q --rebase 2>/dev/null
git push -q
git --git-dir=../../server.git log --format=%s main
```

`pull --rebase` replays your rewritten commit on top of the teammate's work. Its only overlap with the old
`start` is the identical `f`, which merges cleanly, so the server ends with all three commits and nothing is lost.

## Interview check

**Q: Why prefer `--force-with-lease` over `--force`?**
> It refuses to overwrite the remote if it moved since your last fetch, so you cannot silently delete a teammate's commits.

**Q: When can `--force-with-lease` still destroy work?**
> When your remote-tracking ref was updated by a fetch you did not integrate (IDE auto-fetch). Add `--force-if-includes`, or give an explicit expected id.

**Q: When is force pushing acceptable?**
> On your own feature branch after a rebase or amend (e.g. updating a PR), ideally before review or with reviewers aware. Never on shared branches; protect those server-side.

**Q: How do you recover a branch someone force-pushed over?**
> Anyone who had the old commits can push them back (their reflog or `origin/branch@{1}`). GitHub also shows the force push in the PR timeline and keeps old commits accessible for a while; the Events API lists push events with before/after ids.

**Q: What do branch protection rules do about force pushes?**
> Block them (and deletion) on matching branches, optionally with bypass for specific roles. Rulesets add the same with layering, evaluation mode and organisation-wide targeting.

```bash setup
export GIT_CONFIG_GLOBAL=/dev/null GIT_CONFIG_NOSYSTEM=1 GIT_EDITOR=true GIT_PAGER=cat
export GIT_AUTHOR_NAME=Learner GIT_AUTHOR_EMAIL=learner@example.com GIT_COMMITTER_NAME=Learner GIT_COMMITTER_EMAIL=learner@example.com
export GIT_CONFIG_COUNT=4 GIT_CONFIG_KEY_0=core.autocrlf GIT_CONFIG_VALUE_0=false GIT_CONFIG_KEY_1=advice.detachedHead GIT_CONFIG_VALUE_1=false GIT_CONFIG_KEY_2=gc.auto GIT_CONFIG_VALUE_2=0 GIT_CONFIG_KEY_3=init.defaultBranch GIT_CONFIG_VALUE_3=main
mk() { echo "$1" >> "${2:-notes.txt}"; git add -A; git commit -qm "$1"; }
mkdir -p work && cd work
```
