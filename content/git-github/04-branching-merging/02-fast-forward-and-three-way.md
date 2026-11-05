---
title: Fast-forward and three-way merges
description: When a merge is a fast-forward, how a three-way merge uses the merge base, --no-ff and --ff-only, the ort strategy, -X ours/theirs vs -s ours, and octopus merges. Includes a from-scratch three-way merge in Python.
minutes: 18
objectives:
  - Predict whether a merge fast-forwards
  - Find the merge base and explain the three-way algorithm
  - Choose between --ff, --no-ff, --ff-only and merge strategy options
---

## Explain it like I'm 10

Merging combines the work of two branches. If only one side moved, Git can just slide the pointer forward: a fast-forward. If both sides changed, Git compares each side to the place they split from and builds a new merge commit: a three-way merge.

Imagine two friends copy the same drawing. If only Ava added a sun, the "merge" is just taking Ava's picture. If Ava added a sun and Ben added a tree, you look at the original, Ava's and Ben's to combine both changes into one new picture. The original is the third view, which is why it is called three-way.

Tiny example: base line says "colour = red". Ava keeps red, Ben changes to blue. Compared to base, only Ben changed it, so the result is blue. If both changed it differently, that is a conflict.

Words to know:
- **Fast-forward**: moving a branch pointer ahead with no new commit.
- **Merge base**: the most recent shared ancestor of both branches.
- **Merge commit**: a commit with two (or more) parents.
- **--no-ff / --ff-only**: always make a merge commit / only allow fast-forward.
- **ort**: Git's default merge strategy.
- **-X ours / -s ours**: prefer our side in conflicts / ignore the other side entirely.
- **Octopus merge**: merging more than two branches at once.

## Fast-forward

If the branch you are on is an **ancestor** of the one you merge, there is nothing to combine: Git just moves your
branch pointer forward. No merge commit.

```text
main:    A---B                      main:    A---B---C---D
              \          merge             (pointer moved)
feature:       C---D      ==>
```

`--no-ff` forces a merge commit anyway (keeps "this was a feature" visible, easy to revert as a unit).
`--ff-only` refuses unless it can fast-forward (great for `pull`).

## Three-way merge

If both sides have new commits, Git finds the **merge base** (best common ancestor) and compares three versions per
file: base, ours, theirs. For each region: changed on one side only, take that side; changed identically, take it;
changed differently, **conflict**. The result is a commit with **two parents**.

```bash run
git init -q -b main
mk base
git switch -q -c feature; mk f1 feature.txt
git switch -q main
git merge -q feature
echo "after ff merge: $(git rev-list --count HEAD) commits, parents of tip: $(git log -1 --format=%p | wc -w)"
git switch -q feature; mk f2 feature.txt
git switch -q main; mk m1 main.txt
echo "merge base: $(git log -1 --format=%s $(git merge-base main feature))"
git merge -q --no-edit feature
echo "tip: $(git log -1 --format=%s), parents: $(git log -1 --format=%p | wc -w)"
git log --graph --format=%s | sed 's/ *$//'
```

## A three-way merge from scratch

Here is the algorithm on lines, simplified (real Git diffs ours and theirs against base with Myers/histogram and
merges hunks; this version assumes the line count is unchanged, which keeps it short):

```python run
def merge3(base, ours, theirs):
    out, conflicts = [], 0
    for b, o, t in zip(base, ours, theirs):
        if o == t:            out.append(o)      # same on both sides (or untouched)
        elif o == b:          out.append(t)      # only theirs changed
        elif t == b:          out.append(o)      # only ours changed
        else:
            conflicts += 1
            out += ["<<<<<<< ours", o, "||||||| base", b, "=======", t, ">>>>>>> theirs"]
    return out, conflicts

base   = ["host=localhost", "port=80", "debug=false"]
ours   = ["host=localhost", "port=8080", "debug=false"]
theirs = ["host=db.internal", "port=80", "debug=true"]
merged, n = merge3(base, ours, theirs)
print("\n".join(merged)); print("conflicts:", n)
merged, n = merge3(base, ours, ["host=localhost", "port=9090", "debug=false"])
print("\n".join(merged)); print("conflicts:", n)
```

Without the base you could not tell "ours changed port" from "theirs changed port": that is why it is *three*-way.

## Merge base edge cases

* **Criss-cross merges** can produce several best common ancestors. Git's `ort` strategy (default since 2.34,
  replacing `recursive`) merges those bases into a virtual base first. Git 2.50 removed the old `recursive` backend
  entirely: `-s recursive` is still accepted but now runs `ort`.
* `git merge-base --all A B` lists them; `git merge-base --is-ancestor A B` is a scriptable ancestry test;
  `git merge-base --fork-point` uses the reflog to find where a branch forked from an upstream that was rewritten.

## Strategies and options

| Command | Effect |
|---|---|
| `git merge -X ours other` | three-way merge, but **conflicting hunks** resolve to our side; non-conflicting changes from other still come in |
| `git merge -X theirs other` | the same, preferring theirs |
| `git merge -s ours other` | records a merge but **ignores all of other's changes** (marks it merged) |
| `git merge a b c` | octopus merge of several branches (refuses if there are conflicts) |
| `git merge --squash other` | applies the combined changes to the index, no merge commit, no second parent |

```bash run
git init -q -b main
printf 'a\nb\nc\n' > f.txt; git add -A; git commit -qm base
git switch -q -c other; printf 'A\nb\nc\nother-only\n' > f.txt; git commit -qam other
git switch -q main; printf 'a-main\nb\nc\n' > f.txt; git commit -qam main
git merge -q -X ours --no-edit other >/dev/null; cat f.txt
git reset -q --hard HEAD~1
git merge -q -s ours --no-edit other >/dev/null; cat f.txt
```

`-X ours` kept our conflicting first line but still took `other-only`; `-s ours` ignored the other side completely.

## Exercise

On `main` commit `base`. Create `feat` with `feat1`. Back on main, merge `feat` so that a merge commit is created even
though a fast-forward is possible. Print the number of parents of the tip, then the first-parent history subjects.

```bash exercise id=no-ff
git init -q -b main
# TODO
```

```text expect id=no-ff
2
Merge branch 'feat'
base
```

```bash solution id=no-ff
git init -q -b main
mk base
git switch -q -c feat; mk feat1; git switch -q main
git merge -q --no-ff --no-edit feat
git log -1 --format=%p | wc -w | tr -d ' '
git log --first-parent --format=%s
```

## Interview check

**Q: When does Git fast-forward?**
> When the current branch tip is an ancestor of the commit being merged. Git moves the pointer; no new commit. `--no-ff` forces a merge commit; `--ff-only` refuses otherwise.

**Q: What is the merge base and why does it matter?**
> The best common ancestor of the two tips. Three-way merge compares each side to it to know who changed what; changes on only one side apply cleanly, and only regions changed differently on both sides conflict.

**Q: `-X ours` vs `-s ours`?**
> `-X ours` is an option to the normal strategy: real three-way merge, conflicts auto-resolved in our favour. `-s ours` is a strategy that keeps our tree exactly and only records the other branch as a parent, discarding its changes.

**Q: What is `ort`?**
> "Ostensibly Recursive's Twin", the default merge strategy since Git 2.34 (and, since Git 2.50, the only implementation: `-s recursive` is an alias for it). Same semantics as `recursive` (including virtual merge bases for criss-cross histories) but much faster, with better rename handling, and it does not touch the working tree until the result is known.

**Q: Why prefer `--no-ff` for feature branches in some teams?**
> The merge commit groups the feature's commits, `--first-parent` gives a clean mainline, and one `git revert -m 1 <merge>` undoes the whole feature. The cost is a noisier graph; squash merging is the other common choice.

```bash setup
export GIT_CONFIG_GLOBAL=/dev/null GIT_CONFIG_NOSYSTEM=1 GIT_EDITOR=true GIT_PAGER=cat
export GIT_AUTHOR_NAME=Learner GIT_AUTHOR_EMAIL=learner@example.com GIT_COMMITTER_NAME=Learner GIT_COMMITTER_EMAIL=learner@example.com
export GIT_CONFIG_COUNT=4 GIT_CONFIG_KEY_0=core.autocrlf GIT_CONFIG_VALUE_0=false GIT_CONFIG_KEY_1=advice.detachedHead GIT_CONFIG_VALUE_1=false GIT_CONFIG_KEY_2=gc.auto GIT_CONFIG_VALUE_2=0 GIT_CONFIG_KEY_3=init.defaultBranch GIT_CONFIG_VALUE_3=main
mk() { echo "$1" >> "${2:-notes.txt}"; git add -A; git commit -qm "$1"; }
mkdir -p work && cd work
```
