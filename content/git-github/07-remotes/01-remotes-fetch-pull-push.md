---
title: Remotes, fetch, pull and push
description: Remotes and URLs (HTTPS vs SSH), remote-tracking branches, refspecs, what fetch, pull and push really do, push rejection, and simulating a server with a local bare repository.
minutes: 18
objectives:
  - Explain remote-tracking branches and refspecs
  - Describe fetch, pull (fetch + merge or rebase) and push precisely
  - Handle a rejected push without creating a mess
---

## Explain it like I'm 10

A remote is another copy of your repository somewhere else, usually on a server like GitHub. Fetch downloads new commits from it, pull downloads and combines them into your branch, and push uploads your commits.

Imagine a shared library and your own bookshelf. Fetch is checking what new books arrived at the library and bringing home copies, without mixing them into your shelf yet. Pull is fetching plus putting them into your shelf. Push is giving your new books to the library. The librarian refuses your push if the library has books you have not seen yet, so nobody's books get lost.

Tiny example: origin/main has commit D that you do not. Your push is rejected. You run "git pull", get D, combine it, then push again.

Words to know:
- **Remote**: a named link to another repository, often called origin.
- **HTTPS / SSH**: two ways to connect, by token or by key.
- **Remote-tracking branch**: your local record of a remote branch, like origin/main.
- **Refspec**: a rule mapping remote branch names to local ones.
- **Bare repository**: a repository with history only and no working files, like a server copy.
- **Upstream remote**: in a fork, the original project you copied.

## Remotes

A remote is a named URL plus refspecs in `.git/config`:

```ini
[remote "origin"]
    url = git@github.com:acme/shop.git
    fetch = +refs/heads/*:refs/remotes/origin/*
```

* **HTTPS** (`https://github.com/acme/shop.git`): authenticates with a token via a credential helper (Git Credential
  Manager on Windows/macOS). Works through most proxies.
* **SSH** (`git@github.com:acme/shop.git`): key-based (`ssh-keygen -t ed25519`), no token prompts.
* A **bare** repository (`git init --bare`) has no working tree: it is what a server stores. We use one as our
  "GitHub" in these cells.

The refspec `+refs/heads/*:refs/remotes/origin/*` means: copy the remote's branches into my
**remote-tracking refs** `origin/<name>` (the `+` allows non-fast-forward updates). Remote-tracking refs are your
local, read-only cache of where the remote's branches were at the last fetch.

## fetch, pull, push

| Command | What happens |
|---|---|
| `git fetch origin` | download new objects, update `origin/*`. Never touches your branches or working tree. Always safe. |
| `git pull` | `git fetch` + integrate the upstream into the current branch: merge (default), rebase (`--rebase` / `pull.rebase`), or fast-forward only (`--ff-only` / `pull.ff only`) |
| `git push origin main` | upload objects, ask the remote to move its `main` to your commit. Rejected unless it is a fast-forward (or forced). |
| `git push -u origin feat` | push and set upstream tracking |
| `git push origin --delete feat` | delete the remote branch |
| `git fetch --prune` | drop `origin/*` refs whose branch was deleted on the remote |

```bash run
git init -q --bare ../server.git
git clone -q ../server.git alice 2>/dev/null
cd alice
echo "v1" > app.txt; git add app.txt; git commit -qm "alice: v1"
git push -q -u origin main
cd ..; git clone -q ../server.git bob; cd bob
echo "bob" > bob.txt; git add bob.txt; git commit -qm "bob: add file"
git push -q
cd ../alice
echo "v2" > app.txt; git commit -qam "alice: v2"
git push -q 2>/dev/null || echo "alice's push rejected: remote has work she does not have"
git fetch -q
git log --format=%s origin/main
git pull -q --rebase
git push -q
git log --format=%s
```

## Why the push was rejected

Bob's commit was on the server; Alice's `main` did not contain it, so moving the server's `main` to Alice's commit
would have **discarded** Bob's work. Git only allows fast-forward updates by default. The fix is to integrate first:
`git pull --rebase` (replay local commits on top, linear) or `git pull` (merge commit). Never "fix" it with
`git push --force` on a shared branch.

## Multiple remotes: the fork setup

```bash
git remote add upstream https://github.com/original/project.git
git fetch upstream
git rebase upstream/main          # keep your fork's branch current
git push origin my-feature        # your fork
git remote -v                     # list
git remote set-url origin git@github.com:me/project.git
```

## Exercise

Set up a bare server, clone it as `dev1`, commit `init` and push. Clone it again as `dev2`, commit `feature` there
and push. In `dev1`, **fetch only** and print: the local main history, then `origin/main`'s history.

```bash exercise id=fetch-vs-pull
git init -q --bare ../server.git
# TODO
```

```text expect id=fetch-vs-pull
init
feature
init
```

```bash solution id=fetch-vs-pull
git init -q --bare ../server.git
git clone -q ../server.git dev1 2>/dev/null; cd dev1
echo 1 > f; git add f; git commit -qm init; git push -q -u origin main
cd ..; git clone -q ../server.git dev2; cd dev2
echo 2 >> f; git commit -qam feature; git push -q
cd ../dev1; git fetch -q
git log --format=%s main
git log --format=%s origin/main
```

## Interview check

**Q: Difference between `git fetch` and `git pull`?**
> Fetch downloads objects and updates remote-tracking refs only; your branches and files are untouched. Pull is fetch plus integrating the upstream into your current branch by merge, rebase, or fast-forward depending on config.

**Q: What is `origin/main`?**
> A remote-tracking ref in your repository: a snapshot of where `main` was on `origin` at your last fetch. It is not live and you cannot commit to it.

**Q: Your push is rejected as non-fast-forward. What do you do?**
> Fetch and integrate (`git pull --rebase` or merge), rerun tests, push again. Only on a personal branch whose rewrite you intend would you use `--force-with-lease`.

**Q: What is a refspec?**
> `[+]<src>:<dst>` mapping refs between repositories. Fetch default `+refs/heads/*:refs/remotes/origin/*`. Push `refs/heads/feat:refs/heads/feat`; `:refs/heads/x` (empty source) deletes x. You can fetch PR refs on GitHub with `+refs/pull/*/head:refs/remotes/origin/pr/*`.

**Q: HTTPS or SSH?**
> Both are fine. HTTPS with a credential manager and a fine-grained token works through proxies and with SSO easily; SSH keys avoid token handling and can also sign commits. Organisations may enforce SSO authorisation of either.

```bash setup
export GIT_CONFIG_GLOBAL=/dev/null GIT_CONFIG_NOSYSTEM=1 GIT_EDITOR=true GIT_PAGER=cat
export GIT_AUTHOR_NAME=Learner GIT_AUTHOR_EMAIL=learner@example.com GIT_COMMITTER_NAME=Learner GIT_COMMITTER_EMAIL=learner@example.com
export GIT_CONFIG_COUNT=4 GIT_CONFIG_KEY_0=core.autocrlf GIT_CONFIG_VALUE_0=false GIT_CONFIG_KEY_1=advice.detachedHead GIT_CONFIG_VALUE_1=false GIT_CONFIG_KEY_2=gc.auto GIT_CONFIG_VALUE_2=0 GIT_CONFIG_KEY_3=init.defaultBranch GIT_CONFIG_VALUE_3=main
mk() { echo "$1" >> "${2:-notes.txt}"; git add -A; git commit -qm "$1"; }
mkdir -p work && cd work
```
