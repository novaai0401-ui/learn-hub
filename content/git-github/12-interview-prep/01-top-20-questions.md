---
title: Top 20 Git and GitHub interview questions, answered in depth
description: The twenty questions that come up most in senior and lead interviews, with model answers that survive follow-ups, and a few cells that prove the trickiest claims.
minutes: 25
objectives:
  - Answer the 20 most common Git/GitHub questions crisply and correctly
  - Back answers with mechanism (objects, refs, index), not folklore
  - Handle the standard follow-up for each
---

## Explain it like I'm 10

This lesson collects the twenty Git and GitHub questions interviewers ask most, with answers that hold up when they push further. It reuses everything from the track, so think of it as a review.

Imagine preparing for a spelling bee. You do not learn new words the night before; you practise the twenty trickiest ones until you can spell them and also explain where they come from. A good interview answer is the same: say it simply, then show you know why.

Tiny example: question "fetch versus pull?" Short answer: fetch downloads new commits and updates origin/main only; pull is fetch plus a merge or rebase into your branch. Follow-up ready: "That is why I fetch first and look before I combine."

Words to know (quick reminders):
- **Object model**: blobs, trees, commits and tags, all named by hashes.
- **Working tree / index / HEAD**: your files / next commit's content / where you are.
- **Merge / rebase**: join histories / replay commits.
- **Reset / revert**: move a branch / add an undo commit.
- **Reflog**: local record used to recover lost commits.
- **Bisect**: binary search for the commit that broke something.
- **Force-with-lease**: a force push that checks first.

Use these as a script: answer in 2-3 sentences, then go one level deeper when asked "how does that work?".

## 1. What is Git and how is it different from SVN?
Distributed: every clone holds the full history, commits are local, and history is a DAG of snapshot commits named
by content hashes. SVN is centralized with per-file revision deltas on a server. *Follow-up: "So where is the
truth?"* By convention the hosted repo (GitHub) with protected branches.

## 2. Explain the object model.
Blobs (content), trees (directory listings of mode/name/id), commits (tree + parents + author/committer + message),
annotated tags. Ids are SHA-1 (or SHA-256) of `type size\0content`. Branches and tags are refs pointing at ids;
HEAD points at a branch.

## 3. Working tree, index, HEAD?
Working tree = files on disk; index = the next commit's snapshot (path, mode, blob id, stat cache); HEAD = the
current commit via the current branch. `diff` = worktree vs index, `diff --staged` = index vs HEAD.

## 4. `git fetch` vs `git pull`?
Fetch updates remote-tracking refs only; pull = fetch + merge/rebase/ff into the current branch.

## 5. Merge vs rebase?
Merge creates a commit with two parents and preserves history; rebase replays commits on a new base, creating new
ids and a linear history. Rebase private branches only (golden rule).

## 6. What is a fast-forward merge?
When the current branch is an ancestor of the merged commit: the pointer just moves. `--no-ff` forces a merge
commit; `--ff-only` refuses otherwise.

## 7. How do you resolve a merge conflict?
Inspect `git status` (UU paths), edit markers (with `zdiff3` to see the base), or take a side with
`--ours/--theirs`; `git add`; `git commit` / `--continue`; run tests; `--abort` to bail out. Remember ours/theirs
flip during rebase.

## 8. `reset --soft / --mixed / --hard`?
All move the branch; soft keeps index and worktree, mixed resets the index, hard resets both (uncommitted work lost).

## 9. Revert vs reset?
Revert adds an inverse commit (safe on shared branches); reset rewrites the branch (local only). Merges: `revert -m 1`.

## 10. How do you recover a lost commit?
`git reflog`, find the entry, `git branch rescue <id>` or `git reset --hard HEAD@{n}`; `fsck --lost-found` if the
reflog cannot help.

## 11. What is `git stash`?
Commits of the index and working tree (and untracked with `-u`) on `refs/stash`; `pop` applies and drops,
`apply` keeps.

## 12. What does `cherry-pick` do and when is it appropriate?
Applies one commit's diff as a new commit elsewhere; backports with `-x`; avoid as a substitute for merging.

## 13. Interactive rebase uses?
Squash/fixup, reorder, reword, drop, split (`edit` + `reset HEAD~`), `exec` tests; `--autosquash` with
`commit --fixup`.

## 14. How do you find the commit that introduced a bug?
`git bisect start bad good`, then `git bisect run <test>`; exit 0 good, 125 skip, 1-127 bad; `--first-parent` for
"which PR".

## 15. Detached HEAD?
HEAD points directly at a commit (checkout of a tag/commit, during rebase). Commits made there are lost on switch
unless you create a branch.

## 16. `.gitignore` is not working for a file. Why?
The file is already tracked: `git rm --cached`, commit. Or a parent directory is ignored, so negation cannot
re-include it. Debug with `check-ignore -v`.

## 17. `--force` vs `--force-with-lease`?
Lease refuses to overwrite if the remote moved since your last fetch; add `--force-if-includes` against background
fetches. Protect shared branches server-side.

## 18. What is a pull request, and what makes a good review process?
A request to merge head into base with discussion, reviews and checks. Small PRs, CODEOWNERS, required checks and
approvals, rulesets, merge queue, review SLAs.

## 19. GitHub Actions basics and security?
Workflows (YAML) triggered by events; jobs on runners; steps with actions or shell. Least-privilege
`GITHUB_TOKEN`, SHA-pinned actions, no untrusted `${{ }}` in `run:`, OIDC instead of keys, environments with
approvals, careful with `pull_request_target`.

## 20. Which branching strategy would you choose?
Depends on release model: trunk-based or GitHub Flow with feature flags for continuous delivery; release branches
for supported versions; Git Flow only for scheduled multi-version releases.

## Prove three claims

Claim: a branch is just a pointer, and the reflog survives deleting it.

```bash run
git init -q -b main
echo a > f; git add f; git commit -qm base
git switch -q -c tmp; echo b >> f; git commit -qam "on tmp"
git switch -q main; git branch -q -D tmp
git branch tmp-restored 'HEAD@{1}'
git log -1 --format=%s tmp-restored
```

Claim: a squash-merged branch is not "merged" in Git's eyes.

```bash run
git init -q -b main
echo a > f; git add f; git commit -qm base
git switch -q -c feat; echo b >> f; git commit -qam "feat work"
git switch -q main; git merge --squash -q feat >/dev/null 2>&1; git commit -qm "feat (squashed)"
git branch --merged | grep -c feat || true
git diff --quiet main feat && echo "...even though the trees are identical"
```

## Exercise

Prove claim 15: from a detached HEAD at the first commit, make a commit `detached work`, switch back to main, and
rescue it into a branch `rescued` using the reflog. Print `rescued`'s tip subject and the branch list.

```bash exercise id=detached-rescue
git init -q -b main
echo 1 > f; git add f; git commit -qm one
echo 2 >> f; git commit -qam two
# TODO
```

```text expect id=detached-rescue
detached work
main
rescued
```

```bash solution id=detached-rescue
git init -q -b main
echo 1 > f; git add f; git commit -qm one
echo 2 >> f; git commit -qam two
git switch -q --detach HEAD~1
echo x > x.txt; git add x.txt; git commit -qm "detached work"
git switch -q main
git branch rescued 'HEAD@{1}'
git log -1 --format=%s rescued
git branch --format='%(refname:short)'
```

## Interview check

**Q: In one sentence, why is Git fast?**
> Almost everything is local, objects are content-addressed and compressed in packfiles with indexes, and branching is writing a pointer.

**Q: What happens if two people push to the same branch at the same time?**
> The ref update is atomic on the server; the second push is rejected as non-fast-forward, and that person must fetch and integrate before pushing again.

**Q: Why would `git log` show different history on two machines for the same branch?**
> One of them has not fetched, or someone force-pushed and the other still has the old commits; compare `git rev-parse origin/main` after a fetch.

**Q: How would you explain HEAD, branch and tag to a junior?**
> A tag is a sticky note on a commit that never moves; a branch is a sticky note that moves forward when you commit on it; HEAD says which sticky note you are holding right now.

**Q: What Git setting would you standardise for a team, and how?**
> `.gitattributes` for line endings, `.gitignore`, hooks via `core.hooksPath` or pre-commit, and server-side rulesets; personal config suggestions (pull.rebase, rerere, zdiff3) in onboarding docs, since client config cannot be enforced.

```bash setup
export GIT_CONFIG_GLOBAL=/dev/null GIT_CONFIG_NOSYSTEM=1 GIT_EDITOR=true GIT_PAGER=cat
export GIT_AUTHOR_NAME=Learner GIT_AUTHOR_EMAIL=learner@example.com GIT_COMMITTER_NAME=Learner GIT_COMMITTER_EMAIL=learner@example.com
export GIT_CONFIG_COUNT=4 GIT_CONFIG_KEY_0=core.autocrlf GIT_CONFIG_VALUE_0=false GIT_CONFIG_KEY_1=advice.detachedHead GIT_CONFIG_VALUE_1=false GIT_CONFIG_KEY_2=gc.auto GIT_CONFIG_VALUE_2=0 GIT_CONFIG_KEY_3=init.defaultBranch GIT_CONFIG_VALUE_3=main
mk() { echo "$1" >> "${2:-notes.txt}"; git add -A; git commit -qm "$1"; }
mkdir -p work && cd work
```
