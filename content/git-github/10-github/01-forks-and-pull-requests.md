---
title: Repositories, forks, pull requests and code review
description: GitHub repositories and visibility, forks vs branches, the fork-and-PR workflow with an upstream remote, PR refs, draft PRs, reviews, suggested changes, and what good code review looks like.
minutes: 16
objectives:
  - Run the fork workflow with origin and upstream remotes
  - Explain what a PR is in Git terms (refs/pull/N/head, merge refs)
  - Give and receive code review effectively
---

## Explain it like I'm 10

GitHub hosts Git repositories online and adds teamwork tools. A fork is your own copy of someone else's repository on GitHub. A pull request is how you ask the owners to review and bring your changes in.

Imagine a community garden. You cannot dig in someone else's plot, so you copy the plan to your own plot (fork), try your idea there, and then show the owner: "Here is what I changed, would you like it in your garden?" (pull request). The owner and friends comment, suggest tweaks, and finally accept.

Tiny example: you fork acme/app to you/app, clone it, add an "upstream" remote pointing to acme/app, make a branch, push it to your fork and open a PR. A reviewer leaves a "suggested change" you accept with one click.

Words to know:
- **Visibility**: whether a repo is public, private or internal.
- **Fork**: your own server-side copy of another repository.
- **origin / upstream**: your fork / the original project.
- **Pull request (PR)**: a request to merge a branch, with review and discussion.
- **Draft PR**: a PR marked as not ready for review.
- **PR ref**: a hidden ref like refs/pull/12/head holding a PR's commits.
- **Suggested change**: a reviewer's proposed edit you can apply directly.

## Repositories

A GitHub repository is a bare Git repository plus platform features: issues, PRs, Actions, wiki, Pages, security
settings. Visibility: public, private, or **internal** (visible to the whole enterprise). Templates create new repos
from a skeleton; **organisations** own repos with teams and roles (read, triage, write, maintain, admin, plus custom
roles).

## Forks vs branches

* **Branch in the same repo**: for teams with write access. CI secrets are available, simple.
* **Fork**: a server-side copy under your account for contributing without write access (open source). PRs go from
  `you/repo:branch` to `org/repo:main`. Workflows triggered by fork PRs get no secrets and a read-only token by default.

## The fork workflow (simulated with bare repositories)

```bash run
git init -q --bare ../upstream.git
git clone -q ../upstream.git maint 2>/dev/null; cd maint
echo "lib v1" > lib.txt; git add lib.txt; git commit -qm "init"; git push -q -u origin main; cd ..
git clone -q --bare ../upstream.git ../fork.git            # "Fork" button = server-side clone
git clone -q ../fork.git contrib; cd contrib
git remote add upstream ../../upstream.git
git switch -q -c fix-typo; echo "lib v1 (typo fixed)" > lib.txt; git commit -qam "docs: fix typo"
# (normally: git push -u origin fix-typo, to your fork, then open the PR)
# GitHub stores each PR's head in the BASE repo as refs/pull/<n>/head:
git push -q ../../upstream.git fix-typo:refs/pull/1/head
cd ../maint
git fetch -q origin 'refs/pull/*/head:refs/remotes/origin/pr/*'
git log --format=%s origin/pr/1
git merge -q --no-ff --no-edit origin/pr/1 -m "Merge pull request #1 from contrib/fix-typo"
git log --format=%s
```

After the maintainer merges and pushes, the contributor syncs the fork: `git fetch upstream`,
`git merge --ff-only upstream/main`, `git push origin main`. That is what the **Sync fork** button or `gh repo sync` does.

## Pull requests

A PR is a request to merge a head branch into a base branch, with discussion, reviews and checks. GitHub keeps
`refs/pull/N/head` (the PR's commits) and `refs/pull/N/merge` (a test merge into base, what `pull_request` CI
checks out).

* **Draft PRs** signal work in progress; reviewers are not requested.
* Link issues with `Closes #12` in the description.
* Review states: **Comment**, **Approve**, **Request changes**. Suggested changes (```` ```suggestion ````) can be
  committed from the UI. Re-requesting review, dismissing stale approvals on new commits (a protection setting).
* **Auto-merge** merges once requirements pass; the **merge queue** serialises merges safely.
* PR templates: `.github/pull_request_template.md`.

```bash
gh pr create --fill --draft --base main
gh pr checkout 123
gh pr review 123 --approve -b "LGTM, nice tests"
gh pr merge 123 --squash --auto --delete-branch
```

## Good code review

Small PRs (under ~400 lines changed) get better reviews. Review for correctness, design, tests, security, and
readability; automate style with linters, not comments. Comment on code, not people; label nits (`nit:`), ask
questions, explain why. Authors: describe the change, the why, how it was tested, and screenshots for UI; respond to
every comment. As a lead, set SLAs (first review within a business day) and use CODEOWNERS to route reviews.

## Exercise

Create `upstream.git` with commit `init`, fork it to `fork.git`, clone the fork as `me`, add the `upstream` remote,
and print the remote names (sorted), then `origin`'s URL basename.

```bash exercise id=fork-remotes
git init -q --bare ../upstream.git
git clone -q ../upstream.git seed 2>/dev/null; (cd seed && echo 1 > f && git add f && git commit -qm init && git push -q origin main)
# TODO
```

```text expect id=fork-remotes
origin
upstream
fork.git
```

```bash solution id=fork-remotes
git init -q --bare ../upstream.git
git clone -q ../upstream.git seed 2>/dev/null; (cd seed && echo 1 > f && git add f && git commit -qm init && git push -q origin main)
git clone -q --bare ../upstream.git ../fork.git
git clone -q ../fork.git me; cd me
git remote add upstream ../../upstream.git
git remote | sort
basename "$(git remote get-url origin)"
```

## Interview check

**Q: Fork or branch?**
> Branch when contributors have write access (internal teams): simpler, secrets available to CI. Fork when they do not (open source, cross-org): isolation, but CI on fork PRs runs without secrets and needs care.

**Q: What does GitHub check out when CI runs on a `pull_request` event?**
> By default `refs/pull/N/merge`: a merge of the PR head into the current base, so tests see the result of merging. `github.event.pull_request.head.sha` is the head commit itself.

**Q: How do you keep a fork up to date?**
> Add the original as `upstream`, `git fetch upstream`, then merge or rebase `upstream/main` into your branches; or the Sync fork button / `gh repo sync`.

**Q: What makes a PR easy to review?**
> Small and single-purpose, a clear description (what, why, how tested), clean commits or a good squash title, passing CI, screenshots for UI, and no unrelated formatting changes.

**Q: How do you check out a colleague's PR locally?**
> `gh pr checkout 123`, or `git fetch origin pull/123/head:pr-123 && git switch pr-123`.

```bash setup
export GIT_CONFIG_GLOBAL=/dev/null GIT_CONFIG_NOSYSTEM=1 GIT_EDITOR=true GIT_PAGER=cat
export GIT_AUTHOR_NAME=Learner GIT_AUTHOR_EMAIL=learner@example.com GIT_COMMITTER_NAME=Learner GIT_COMMITTER_EMAIL=learner@example.com
export GIT_CONFIG_COUNT=4 GIT_CONFIG_KEY_0=core.autocrlf GIT_CONFIG_VALUE_0=false GIT_CONFIG_KEY_1=advice.detachedHead GIT_CONFIG_VALUE_1=false GIT_CONFIG_KEY_2=gc.auto GIT_CONFIG_VALUE_2=0 GIT_CONFIG_KEY_3=init.defaultBranch GIT_CONFIG_VALUE_3=main
mk() { echo "$1" >> "${2:-notes.txt}"; git add -A; git commit -qm "$1"; }
mkdir -p work && cd work
```
