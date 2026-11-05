---
title: Reflog and recovering lost work
description: What the reflog records, HEAD@{n} and branch@{n} syntax, recovering from reset --hard, deleted branches, bad rebases and detached commits, ORIG_HEAD, and fsck for dangling objects.
minutes: 15
objectives:
  - Read the reflog and use @{n} syntax
  - Recover commits after reset, rebase and branch deletion
  - Know what cannot be recovered and how long the safety net lasts
---

## Explain it like I'm 10

The reflog is Git's private diary of where your branches and HEAD have pointed recently. Even after a scary mistake like a hard reset or deleting a branch, the reflog usually still remembers the commit, so you can get it back.

Imagine a video game that auto-saves every time you move rooms. Even if you walk into a trap, you can open the save list and go back to "five moves ago". The reflog is that save list for your own computer.

Tiny example: you run "git reset --hard HEAD~3" and panic. "git reflog" shows "HEAD@{1}: commit: add search". Run "git reset --hard HEAD@{1}" and your three commits are back.

Where the picture stops working: the reflog is local only and expires after a while, and it never saved changes you never committed or staged.

Words to know:
- **Reflog**: a local log of each place a ref has pointed.
- **HEAD@{n}**: where HEAD was n moves ago.
- **branch@{n}**: where that branch was n moves ago.
- **ORIG_HEAD**: where HEAD was before a big operation like reset, merge or rebase.
- **Dangling object**: an object nothing points to anymore.
- **fsck**: a command that checks the repository and can list dangling objects.

## The reflog

Every time a ref moves (commit, reset, rebase, merge, switch, pull, amend), Git appends an entry to
`.git/logs/<ref>`: old id, new id, who, when, and why. `git reflog` (= `git log -g --oneline HEAD`) shows HEAD's log;
`git reflog show feature` shows a branch's.

* `HEAD@{1}`: where HEAD was one move ago. `main@{2}`: main two moves ago.
* `main@{yesterday}`, `HEAD@{2.hours.ago}`: time-based.
* `@{-1}`: the previously checked-out branch (`git switch -` uses it).
* `ORIG_HEAD`: set by reset, rebase, merge, pull before they move things: one-step undo.

The reflog is **local only** (never pushed, not cloned) and expires: 90 days for reachable entries, 30 days for
unreachable ones (`gc.reflogExpire`, `gc.reflogExpireUnreachable`).

## Recovering from reset --hard

```bash run
git init -q -b main
echo a > f; git add f; git commit -qm "one"
echo b >> f; git commit -qam "two"
echo c >> f; git commit -qam "three"
git reset -q --hard HEAD~2
echo "after the 'accident': $(git log --format=%s | paste -sd' ' -)"
git reflog --format='%gd %gs' | head -3
git reset -q --hard 'HEAD@{1}'
echo "recovered: $(git log --format=%s | paste -sd' ' -)"
```

`%gd` is the selector (`HEAD@{n}`), `%gs` the reason. Always read the reason before resetting: pick the entry
*before* the bad operation.

## Recovering a deleted branch and detached commits

```bash run
git init -q -b main
echo base > f; git add f; git commit -qm base
git switch -q -c spike; echo idea > idea.txt; git add idea.txt; git commit -qm "brilliant idea"
git switch -q main
git branch -q -D spike
git reflog --format='%gs' | grep -m1 'brilliant\|spike'
git branch spike 'HEAD@{1}'                 # HEAD was on spike's tip one move ago
git log -1 --format=%s spike
```

For a detached-HEAD commit you switched away from, the same trick works: `git reflog`, find `commit: <msg>`,
`git branch rescue <selector>`. When the reflog is gone (expired, or the commit only ever existed as a stash or in a
deleted clone), `git fsck --lost-found` lists **dangling** commits and blobs; inspect them with `git show`.

## Undoing a bad rebase

```bash
git reflog feature                 # find "rebase (start)" and the entry before it
git reset --hard feature@{1}       # or ORIG_HEAD right after the rebase
```

## What is not recoverable

* Uncommitted, unstaged edits overwritten by `restore`, `reset --hard` or `checkout -- file` (never stored as
  objects). Note that a *dropped stash* is recoverable: stashes are commits (`git fsck --unreachable | grep commit`).
* Anything after `git reflog expire --expire=now --all && git gc --prune=now`.
* Commits that only existed in someone else's clone.

## Exercise

Commit `keep1`, `keep2`, then `oops` (a mistake) and `precious` (good work). Someone runs `git reset --hard HEAD~2`.
Recover so that the branch ends at `precious` again, then print the history.

```bash exercise id=reflog-recover
git init -q -b main
echo 1 > f; git add f; git commit -qm keep1
for m in keep2 oops precious; do echo $m >> f; git commit -qam $m; done
git reset -q --hard HEAD~2
# TODO: recover with the reflog
git log --format=%s
```

```text expect id=reflog-recover
precious
oops
keep2
keep1
```

```bash solution id=reflog-recover
git init -q -b main
echo 1 > f; git add f; git commit -qm keep1
for m in keep2 oops precious; do echo $m >> f; git commit -qam $m; done
git reset -q --hard HEAD~2
git reset -q --hard 'HEAD@{1}'
git log --format=%s
```

## Interview check

**Q: You ran `git reset --hard` and lost three commits. Fix it.**
> `git reflog`, find the entry just before the reset (e.g. `HEAD@{1}`), then `git reset --hard HEAD@{1}` or, safer, `git branch rescue HEAD@{1}` and inspect first. `ORIG_HEAD` also points at the pre-reset tip.

**Q: Is the reflog shared when you push?**
> No. It is per-repository, local metadata. A teammate cannot recover your lost commits from their reflog, and a fresh clone has an empty reflog.

**Q: How long do you have to recover?**
> By default, unreachable reflog entries expire after 30 days and reachable ones after 90; unreachable objects are pruned by gc after 2 weeks once they are no longer referenced by any reflog. Do not run `gc --prune=now` while recovering.

**Q: What is the difference between `HEAD@{1}` and `HEAD~1`?**
> `HEAD~1` is the parent commit in history. `HEAD@{1}` is wherever HEAD pointed one reflog entry ago, which after a reset or rebase can be an entirely different commit.

**Q: How do you find a commit whose reflog has expired?**
> `git fsck --lost-found` (or `--unreachable`) to list dangling commits, then `git show` them; or search a CI cache, another clone, or the hosting provider (GitHub keeps PR refs `refs/pull/N/head`).

```bash setup
export GIT_CONFIG_GLOBAL=/dev/null GIT_CONFIG_NOSYSTEM=1 GIT_EDITOR=true GIT_PAGER=cat
export GIT_AUTHOR_NAME=Learner GIT_AUTHOR_EMAIL=learner@example.com GIT_COMMITTER_NAME=Learner GIT_COMMITTER_EMAIL=learner@example.com
export GIT_CONFIG_COUNT=4 GIT_CONFIG_KEY_0=core.autocrlf GIT_CONFIG_VALUE_0=false GIT_CONFIG_KEY_1=advice.detachedHead GIT_CONFIG_VALUE_1=false GIT_CONFIG_KEY_2=gc.auto GIT_CONFIG_VALUE_2=0 GIT_CONFIG_KEY_3=init.defaultBranch GIT_CONFIG_VALUE_3=main
mk() { echo "$1" >> "${2:-notes.txt}"; git add -A; git commit -qm "$1"; }
mkdir -p work && cd work
```
