---
title: Merge vs rebase vs squash
description: The three ways to integrate a branch side by side, their effect on history, bisect, revert and blame, GitHub's three merge buttons, and how to choose a team policy.
minutes: 14
objectives:
  - Produce the same feature with merge, rebase and squash and compare histories
  - Explain the trade-offs for bisect, revert, blame and review
  - Recommend a policy and defend it
---

## Explain it like I'm 10

There are three common ways to bring a finished branch into main: merge it (keep everything plus a joining commit), rebase it (replay it so history is a straight line), or squash it (crush all its commits into one). Each leaves a different-looking history.

Think of adding a new chapter to a class book. Merge: glue in all the draft pages plus a note "chapter added here". Rebase: rewrite the drafts neatly at the end, in order. Squash: replace all drafts with one clean final chapter page.

Tiny example: feature has commits F1, F2, F3. Merge gives F1, F2, F3 plus merge commit M. Rebase gives F1', F2', F3' in a line. Squash gives one commit S containing all three changes.

The choice matters for later tools: smaller commits help bisect find bugs precisely, one squashed commit is easiest to revert.

Words to know:
- **Merge commit**: a commit that joins two lines of history.
- **Linear history**: commits in one straight line, no joins.
- **Squash merge**: all branch changes as one new commit.
- **Bisect / revert / blame**: find a bad commit / undo a commit / see who changed a line.
- **Team policy**: the agreed rule for which button to use.

## Same feature, three histories

```bash run
git init -q -b main
echo base > base.txt; git add -A; git commit -qm base
git switch -q -c feature; for c in f1 f2 f3; do echo $c >> f.txt; git add f.txt; git commit -qm $c; done
git switch -q main; echo m1 > m.txt; git add m.txt; git commit -qm m1
git branch via-rebase; git branch via-squash; git branch -m via-merge     # three copies of "main"
show() { echo "$1: $(git log --format=%s $1 | paste -sd'|' -) | merges=$(git rev-list --merges --count $1)"; }
git merge -q --no-ff --no-edit feature;                                                  show via-merge
git switch -q feature; git rebase -q via-rebase; git switch -q via-rebase; git merge -q --ff-only feature; show via-rebase
git switch -q via-squash; git merge --squash feature >/dev/null 2>&1; git commit -qm "feat: f (squashed)"; show via-squash
```

| | Merge commit | Rebase and fast-forward | Squash |
|---|---|---|---|
| History shape | true graph, preserves when work happened | linear, original commits rewritten | linear, one commit per PR |
| Commits on main | all branch commits + merge | all branch commits (new ids) | one |
| Revert a whole feature | `git revert -m 1 <merge>` | revert N commits (or a range) | `git revert <one>` |
| Bisect granularity | fine (use `--first-parent` for per-PR) | fine, each commit should build | coarse (per PR) |
| Blame | points to the small original commit | same | points to the big squash commit |
| Branch shows as merged | yes | yes | **no** (`branch -d` refuses; delete manually) |
| Rewrites ids | no | yes | yes (new commit) |
| Risk | noisy graph if people merge main into feature constantly | rebasing shared branches | loses commit-level story and co-authors unless trailers kept |

## GitHub's three buttons

* **Create a merge commit**: `--no-ff` merge.
* **Squash and merge**: one commit on the base, message from PR title/description; co-authors preserved as
  `Co-authored-by:` trailers.
* **Rebase and merge**: replays each commit onto the base (new ids, committer = GitHub), no merge commit.

Repository settings can allow only some of them, and a ruleset can **require linear history** (no merge commits).

## Choosing a policy

A defensible default for most product teams: **squash-merge PRs into a protected `main`, PR title in Conventional
Commit form**, because each main commit is a reviewed, CI-green unit that is trivial to revert and to map to a PR.
Teams that curate commits carefully (libraries, the Linux kernel, large OSS) prefer **rebase/merge with meaningful
commits** so bisect and blame stay fine-grained. Merge commits fit long-lived release branches where you need to
see exactly what was integrated when. Whatever you pick: never rebase shared branches, keep PRs small, and enforce the
policy with repository settings instead of relying on discipline.

## Exercise

Squash-merge `feature` (commits `a`, `b`) into main as `feat: ab`. Print main's history, whether `a.txt` and `b.txt`
exist, and the number of parents of the tip.

```bash exercise id=squash-merge
git init -q -b main
mk base
git switch -q -c feature; mk a a.txt; mk b b.txt; git switch -q main
# TODO
```

```text expect id=squash-merge
feat: ab
base
a.txt
b.txt
1
```

```bash solution id=squash-merge
git init -q -b main
mk base
git switch -q -c feature; mk a a.txt; mk b b.txt; git switch -q main
git merge -q --squash feature >/dev/null
git commit -qm "feat: ab"
git log --format=%s
ls a.txt b.txt
git log -1 --format=%p | wc -w | tr -d ' '
```

## Interview check

**Q: Merge or rebase?**
> Depends on what you optimise. Rebase gives linear, readable history and clean bisect, but rewrites ids, so only on private branches. Merge preserves true history and is safe on shared branches, at the cost of a busier graph. Common combo: rebase your feature on main locally, then integrate via squash or merge commit on the server.

**Q: Why is a squash-merged branch not "merged" according to Git?**
> The squash commit is a new commit whose parent is main; the branch's commits are not ancestors of main. `git branch -d` refuses and `--merged` does not list it. Delete branches after merge (GitHub can do it automatically) and use `git cherry` or patch-id checks if needed.

**Q: Downsides of squash merging?**
> Lose intermediate commits (fine-grained bisect and blame), stacked PRs need rebasing after the base is squashed, and a huge PR becomes one huge commit. Mitigate with small PRs.

**Q: How do you revert a feature that was merged with a merge commit?**
> `git revert -m 1 <merge-sha>`: keep parent 1 (main) and undo the changes the merge brought. Note re-merging the same branch later will not bring those changes back unless you revert the revert.

**Q: What does "require linear history" enforce?**
> No merge commits on the protected branch: only squash or rebase merges. Combine with "require branches to be up to date" or a merge queue so every commit on main was tested on top of the previous one.

```bash setup
export GIT_CONFIG_GLOBAL=/dev/null GIT_CONFIG_NOSYSTEM=1 GIT_EDITOR=true GIT_PAGER=cat
export GIT_AUTHOR_NAME=Learner GIT_AUTHOR_EMAIL=learner@example.com GIT_COMMITTER_NAME=Learner GIT_COMMITTER_EMAIL=learner@example.com
export GIT_CONFIG_COUNT=4 GIT_CONFIG_KEY_0=core.autocrlf GIT_CONFIG_VALUE_0=false GIT_CONFIG_KEY_1=advice.detachedHead GIT_CONFIG_VALUE_1=false GIT_CONFIG_KEY_2=gc.auto GIT_CONFIG_VALUE_2=0 GIT_CONFIG_KEY_3=init.defaultBranch GIT_CONFIG_VALUE_3=main
mk() { echo "$1" >> "${2:-notes.txt}"; git add -A; git commit -qm "$1"; }
mkdir -p work && cd work
```
