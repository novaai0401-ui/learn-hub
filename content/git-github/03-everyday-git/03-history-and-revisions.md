---
title: Reading history and revision syntax
description: "~ and ^, ranges A..B and A...B, rev:path, log filters, the pickaxe (-S/-G), --first-parent, shortlog and graph views."
minutes: 15
objectives:
  - Navigate commits with ~, ^, @{u} and rev:path
  - Use two-dot and three-dot ranges correctly in log and diff
  - Search history by content with -S and -G
---

## Explain it like I'm 10

Git's history is a long chain of commits, and this lesson teaches the short ways to name a commit and to search history for the change you need.

Think of a family tree. "My parent" is one step back, "my grandparent" is two steps back. In Git, "HEAD~1" means one step back and "HEAD~2" means two. If a commit has two parents (a merge), "^2" means the second parent, like "my other parent".

Tiny example: main has commits A, B, C, D. "HEAD~2" is B. "main..feature" means "commits on feature that are not on main". "git log -S total" finds the commit that added or removed the word "total".

Words to know:
- **Revision**: any way of naming a commit, like an id, branch or HEAD~3.
- **~ (tilde)**: go back along first parents.
- **^ (caret)**: pick which parent of a merge commit.
- **A..B**: commits reachable from B but not from A.
- **A...B**: commits on either side but not on both.
- **Pickaxe (-S / -G)**: search for commits that changed a given string or pattern.
- **--first-parent**: follow only the main line through merges.

## Naming commits

| Syntax | Meaning |
|---|---|
| `HEAD~3` | three first-parents back |
| `HEAD^2` | second parent (only meaningful on merges) |
| `HEAD^` | `HEAD^1` = `HEAD~1` |
| `main@{u}` | the upstream of `main` (e.g. `origin/main`) |
| `HEAD@{2}` | where HEAD was two moves ago (reflog) |
| `v1.0^{commit}` | peel a tag to its commit |
| `HEAD:src/app.js` | that file's blob in that commit |
| `:/fix login` | youngest commit whose message matches |

## Ranges

* `A..B` = commits reachable from B but not from A. "What does B have that A doesn't?" `git log main..feature` is
  what a PR would merge.
* `A...B` (log) = symmetric difference: in either but not both. Add `--left-right` to mark sides.
* **`git diff A...B`** is different: diff from `merge-base(A,B)` to B. That is what GitHub shows on a PR.
* `^A B` = `A..B`; `--not` negates a list.

```bash run
git init -q -b main
mk base
git switch -q -c feature; mk f1; mk f2
git switch -q main; mk m1
echo "main..feature:";   git log --format=%s main..feature
echo "feature..main:";   git log --format=%s feature..main
echo "main...feature:";  git log --left-right --format='%m %s' main...feature
echo "diff main...feature (what a PR shows):"; git diff --name-only main...feature
echo "diff main..feature (tip vs tip):";        git diff --stat main feature | tail -1
echo "first parent of feature~1:"; git log -1 --format=%s feature~1
echo "file at a revision:"; git show feature~1:notes.txt
```

## Searching history

```bash run
git init -q -b main
mk "add config"; echo "timeout=30" >> app.cfg; git add -A; git commit -qm "set timeout"
mk "unrelated"; sed -i 's/timeout=30/timeout=60/' app.cfg; git commit -qam "raise timeout"
git rm -q app.cfg; git commit -qm "remove config file"
echo "-S (count of 'timeout=30' changes):"; git log -S'timeout=30' --format=%s
echo "-G (lines matching regex changed):";  git log -G'timeout=[0-9]+' --format=%s
echo "--grep:";                              git log --grep=timeout --format=%s
echo "who deleted app.cfg?";                 git log --diff-filter=D --format=%s -- app.cfg
echo "shortlog:"; git shortlog -sn HEAD | sed 's/^ *//'
```

* `-S<string>` (the "pickaxe") finds commits where the **number of occurrences** changed: where a string was
  introduced or removed. `-G<regex>` finds commits whose diff has a matching added/removed line.
* `--diff-filter=D` (deleted), `A`, `M`, `R`; `--follow` for one file across renames; `-L 10,20:file` for a line range.
* `--first-parent` follows only the mainline, which on a merge-based repo shows "one entry per merged PR".
* `git log --graph --oneline --all --decorate` is the mental model view; alias it.

## Exercise

Build: `base` on main; branch `topic` with `t1`, `t2`; back on main commit `m1`. Print the commits a PR from
`topic` into `main` would add (oldest first), then the count of commits on main not on topic.

```bash exercise id=ranges
git init -q -b main
# TODO
```

```text expect id=ranges
t1
t2
1
```

```bash solution id=ranges
git init -q -b main
mk base
git switch -q -c topic; mk t1; mk t2
git switch -q main; mk m1
git log --reverse --format=%s main..topic
git rev-list --count topic..main
```

Use the pickaxe: in the history below, print the subject of the commit that introduced `API_KEY`, then the one that removed it.

```bash exercise id=pickaxe
git init -q -b main
mk start
echo "API_KEY=abc" >> env.txt; git add -A; git commit -qm "add key"
mk "more work"
sed -i '/API_KEY/d' env.txt; git commit -qam "remove key"
# TODO: one git log command, oldest first
```

```text expect id=pickaxe
add key
remove key
```

```bash solution id=pickaxe
git init -q -b main
mk start
echo "API_KEY=abc" >> env.txt; git add -A; git commit -qm "add key"
mk "more work"
sed -i '/API_KEY/d' env.txt; git commit -qam "remove key"
git log -S API_KEY --reverse --format=%s
```

## Interview check

**Q: Difference between `HEAD~2` and `HEAD^2`?**
> `HEAD~2` is the grandparent following first parents. `HEAD^2` is the second parent of HEAD, which exists only if HEAD is a merge (the tip of the merged-in branch).

**Q: What does `git log main..feature` show, and `git diff main...feature`?**
> The log shows commits in feature not in main. The three-dot diff shows changes on feature since it diverged from main (diff from the merge base), which is what a PR review shows, ignoring what landed on main meanwhile.

**Q: How do you find when a function was removed?**
> `git log -S'functionName' -- path` (pickaxe) lists commits that changed the number of occurrences; the last one removed it. `git log -L :functionName:file` traces a function's history.

**Q: What does `--first-parent` give you?**
> The mainline only: on a branch where PRs are merged with merge commits, one entry per merge. It is also the right basis for bisecting "which PR broke it" (`git bisect start --first-parent`).

**Q: How do you see a file as it was three commits ago without checking it out?**
> `git show HEAD~3:path/to/file`, or `git restore --source=HEAD~3 path` to write it into the working tree.

```bash setup
export GIT_CONFIG_GLOBAL=/dev/null GIT_CONFIG_NOSYSTEM=1 GIT_EDITOR=true GIT_PAGER=cat
export GIT_AUTHOR_NAME=Learner GIT_AUTHOR_EMAIL=learner@example.com GIT_COMMITTER_NAME=Learner GIT_COMMITTER_EMAIL=learner@example.com
export GIT_CONFIG_COUNT=4 GIT_CONFIG_KEY_0=core.autocrlf GIT_CONFIG_VALUE_0=false GIT_CONFIG_KEY_1=advice.detachedHead GIT_CONFIG_VALUE_1=false GIT_CONFIG_KEY_2=gc.auto GIT_CONFIG_VALUE_2=0 GIT_CONFIG_KEY_3=init.defaultBranch GIT_CONFIG_VALUE_3=main
mk() { echo "$1" >> "${2:-notes.txt}"; git add -A; git commit -qm "$1"; }
mkdir -p work && cd work
```
