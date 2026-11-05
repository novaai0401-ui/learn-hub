---
title: "I broke my repo, fix it - hands-on scenarios"
description: Realistic emergencies solved with real Git - committed to the wrong branch, a bad reset, a merge that should not have happened, a secret in the last commit, and a mid-rebase mess.
minutes: 25
objectives:
  - Diagnose the state before acting (status, log --graph, reflog)
  - Pick the least destructive fix for local vs shared history
  - Execute the fix quickly and verify it
---

## Explain it like I'm 10

This lesson is a set of practice emergencies. Each one starts with a repository someone has messed up and walks through the safe commands to fix it.

Think of a first-aid class. You practise on dummies: a scraped knee, a sprained ankle, a nosebleed. Then, when a real accident happens, your hands already know what to do, and you know when to stay calm because the injury is easy to fix.

Tiny example: you committed to main by mistake and have not pushed. Fix: "git branch feature" to keep the work under a new name, then "git reset --hard origin/main" to move main back. Your commit is safe on feature. If the bad commit was already pushed, you use "git revert" instead, so nobody else's history breaks.

Words to know:
- **Scenario**: a realistic problem to solve.
- **Not pushed**: the mistake exists only on your computer, so rewriting is safe.
- **Pushed**: others may have it, so prefer adding fixes over rewriting.
- **Mid-rebase**: a rebase paused on a conflict.
- **rebase --abort**: cancel and go back to before the rebase.
- **pull.rebase / --ff-only**: settings that avoid surprise merge commits on pull.

The rule for every scenario: **stop, look, then act**. `git status`, `git log --oneline --graph --all -10` and
`git reflog -10` tell you where you are. Before anything risky, `git branch backup` costs nothing.

## Scenario 1: committed to main instead of a feature branch (not pushed)

```bash run
git init -q -b main
echo base > f; git add f; git commit -qm base
echo a > a.txt; git add a.txt; git commit -qm "feat: part 1"
echo b > b.txt; git add b.txt; git commit -qm "feat: part 2"
# fix: create the branch where we are, then move main back
git branch feature
git reset -q --hard HEAD~2
echo "main:    $(git log --format=%s main | paste -sd' ' -)"
echo "feature: $(git log --format=%s feature | paste -sd' ' -)"
```

If main was already pushed, do not reset it: revert the commits on main and cherry-pick them to the feature branch,
or (if nobody pulled and branch protection allows) coordinate a force push.

## Scenario 2: "I merged the wrong branch into main locally"

```bash run
git init -q -b main
echo base > f; git add f; git commit -qm base
git switch -q -c experiment; echo x > x.txt; git add x.txt; git commit -qm "experiment"
git switch -q main
git merge -q --no-ff --no-edit experiment
git reset -q --hard ORIG_HEAD           # not pushed: just undo the merge
git log --format=%s
```

Pushed already? `git revert -m 1 <merge>` and push.

## Scenario 3: a secret in the last commit (not pushed)

```bash run
git init -q -b main
echo app > app.js; git add app.js; git commit -qm init
echo "TOKEN=ghp_example" > .env; echo "more" >> app.js; git add -A; git commit -qm "feat: more"
git rm -q --cached .env; echo .env > .gitignore; git add .gitignore
git commit -q --amend --no-edit
git show --name-only --format=%s HEAD | sort
git log --all --format=%s -S ghp_example | wc -l | tr -d ' '     # gone from all branches...
git reflog --format=%gs | head -2                                 # ...but the old commit is in the reflog until expiry
```

If it was pushed: **rotate the token first**, then rewrite (amend + force-with-lease if minutes old and on your own
branch, filter-repo for older history), and request a GitHub cache purge.

## Scenario 4: stuck mid-rebase with conflicts you do not understand

```bash
git status                        # "interactive rebase in progress; onto <id>"
git rebase --abort                # always safe: back to before the rebase
# or, after a finished bad rebase:
git reflog                        # find "rebase (start)"; the entry before it is the old tip
git reset --hard HEAD@{n}
```

## Scenario 5: "git pull created an ugly merge commit"

```bash run
git init -q -b main ../server                     # stands in for the remote; we commit there directly
(cd ../server && echo 1 > f && git add f && git commit -qm base)
git clone -q ../server me; cd me
(cd ../../server && echo m > m.txt && git add m.txt && git commit -qm "mate")   # a teammate's push
echo 2 >> f; git commit -qam "mine"
git -c pull.rebase=false pull -q --no-edit
echo "merges before: $(git rev-list --merges --count HEAD)"
git reset -q --hard HEAD^1        # drop the merge: back to my commit (first parent)
git rebase -q origin/main         # replay it on top of the fetched work instead
echo "after: $(git log --format=%s | paste -sd' ' -) | merges=$(git rev-list --merges --count HEAD)"
```

Then set `pull.rebase=true` (or `pull.ff=only`) so it does not happen again.

## Exercise 1: wrong branch

You committed `fix: typo` on `main` but it belongs on the existing branch `docs`. Move it: it must end on `docs`
(on top of `docs`'s own commit) and disappear from `main`. Print both histories as one line each.

```bash exercise id=wrong-branch
git init -q -b main
echo base > f; git add f; git commit -qm base
git switch -q -c docs; echo d > d.txt; git add d.txt; git commit -qm "docs: intro"; git switch -q main
echo t > t.txt; git add t.txt; git commit -qm "fix: typo"
# TODO
echo "main: $(git log --format=%s main | paste -sd' ' -)"
echo "docs: $(git log --format=%s docs | paste -sd' ' -)"
```

```text expect id=wrong-branch
main: base
docs: fix: typo docs: intro base
```

```bash solution id=wrong-branch
git init -q -b main
echo base > f; git add f; git commit -qm base
git switch -q -c docs; echo d > d.txt; git add d.txt; git commit -qm "docs: intro"; git switch -q main
echo t > t.txt; git add t.txt; git commit -qm "fix: typo"
git switch -q docs
git cherry-pick main >/dev/null
git switch -q main
git reset -q --hard HEAD~1
echo "main: $(git log --format=%s main | paste -sd' ' -)"
echo "docs: $(git log --format=%s docs | paste -sd' ' -)"
```

## Exercise 2: undo a pushed bad commit

`feat: risky` was pushed to the shared `main` between `feat: a` and `feat: b`. Undo it safely and push. Print the
server's history.

```bash exercise id=pushed-bad
git init -q --bare ../server.git
git clone -q ../server.git me 2>/dev/null; cd me
echo a > a; git add a; git commit -qm "feat: a"
echo r > r; git add r; git commit -qm "feat: risky"
echo b > b; git add b; git commit -qm "feat: b"
git push -q -u origin main
# TODO
git --git-dir=../../server.git log --format=%s main
```

```text expect id=pushed-bad
Revert "feat: risky"
feat: b
feat: risky
feat: a
```

```bash solution id=pushed-bad
git init -q --bare ../server.git
git clone -q ../server.git me 2>/dev/null; cd me
echo a > a; git add a; git commit -qm "feat: a"
echo r > r; git add r; git commit -qm "feat: risky"
echo b > b; git add b; git commit -qm "feat: b"
git push -q -u origin main
git revert --no-edit HEAD~1 >/dev/null
git push -q
git --git-dir=../../server.git log --format=%s main
```

## Interview check

**Q: First three commands when someone says "I broke Git"?**
> `git status`, `git log --oneline --graph --all -n 15`, `git reflog -n 15`. Then `git branch backup` before changing anything.

**Q: Local vs pushed: how does it change your fix?**
> Local: rewrite freely (reset, amend, rebase). Pushed to a shared branch: add commits (revert) instead of rewriting, or coordinate a force push only if protection and the team allow.

**Q: Someone force-pushed main and wiped a day of commits. Recover.**
> Any clone with the old tip (`origin/main@{1}` in a teammate's reflog, CI caches, the PR merge commits on GitHub, the push event's `before` id in the audit log/Events API) can push it back; then protect main against force pushes.

**Q: You committed a 2 GB file locally and the push fails. Fix.**
> If unpushed: `git reset --soft HEAD~` (or rebase -i to drop it from older commits), untrack the file, add to `.gitignore` or LFS, recommit. If it is deeper in local history, `git filter-repo --strip-blobs-bigger-than`. Verify with `git count-objects -vH`.

**Q: Your working tree has 300 modified files after switching from Windows to WSL. What happened?**
> Line endings or file mode changes: check `git diff --stat` and `git diff -w`; fix with `.gitattributes`, `core.autocrlf` appropriate per side, or `core.fileMode false` on filesystems without exec bits.

```bash setup
export GIT_CONFIG_GLOBAL=/dev/null GIT_CONFIG_NOSYSTEM=1 GIT_EDITOR=true GIT_PAGER=cat
export GIT_AUTHOR_NAME=Learner GIT_AUTHOR_EMAIL=learner@example.com GIT_COMMITTER_NAME=Learner GIT_COMMITTER_EMAIL=learner@example.com
export GIT_CONFIG_COUNT=4 GIT_CONFIG_KEY_0=core.autocrlf GIT_CONFIG_VALUE_0=false GIT_CONFIG_KEY_1=advice.detachedHead GIT_CONFIG_VALUE_1=false GIT_CONFIG_KEY_2=gc.auto GIT_CONFIG_VALUE_2=0 GIT_CONFIG_KEY_3=init.defaultBranch GIT_CONFIG_VALUE_3=main
mk() { echo "$1" >> "${2:-notes.txt}"; git add -A; git commit -qm "$1"; }
mkdir -p work && cd work
```
