---
title: Submodules vs subtrees
description: Embedding one repository in another, how submodules pin a commit through a gitlink, the commands and failure modes, git subtree as the alternative, and when to choose a monorepo or a package manager instead.
minutes: 15
objectives:
  - Add, clone and update submodules and explain the gitlink
  - Compare submodules and subtrees
  - Recommend an approach for sharing code across repositories
---

## Explain it like I'm 10

Sometimes one project needs to include another project's code. Git offers two ways: submodules, which keep a pointer to an exact commit of the other repository, and subtrees, which copy the other project's files and history right into yours.

Think of a school report that uses a map. A submodule is a sticky note saying "use the map from the library, edition 3, page 12": small, but everyone must fetch the map separately. A subtree is photocopying the map and gluing it into your report: bigger, but complete on its own.

Tiny example: your app uses a shared "ui-kit" repository. With a submodule, your repo stores "ui-kit at commit 4f2a"; new teammates must run "git submodule update --init". With a subtree, ui-kit files just sit in a folder of your repo.

Words to know:
- **Submodule**: a nested repository pinned to one commit.
- **Gitlink**: the special tree entry storing that pinned commit id.
- **.gitmodules**: the file listing submodule paths and URLs.
- **Subtree**: another project merged into a folder of your repo.
- **Monorepo**: one repository holding many projects.
- **Package manager**: a tool like npm that installs shared code as versioned packages.

## Submodules

A submodule records **a specific commit** of another repository at a path. The superproject stores:

* a **gitlink** tree entry (mode `160000`) at the path, containing the pinned commit id,
* `.gitmodules` with the path and URL.

```bash run
git init -q -b main lib; (cd lib && echo "v1" > lib.txt && git add . && git commit -qm "lib v1")
git init -q -b main app; cd app
echo app > app.txt; git add .; git commit -qm "app"
git -c protocol.file.allow=always submodule add -q ../lib vendor/lib 2>/dev/null
git commit -qm "add lib submodule"
cat .gitmodules
git ls-tree HEAD vendor/lib | awk '{print $1, $2, $4}'
git -C vendor/lib log -1 --format=%s     # the submodule is a full clone at the pinned commit
```

(`protocol.file.allow=always` is only needed because our "remote" is a local path; Git blocks file-protocol
submodules by default since 2.38.1 for security.)

When `lib` gets new commits, the superproject keeps pointing at the old one until someone runs
`git submodule update --remote vendor/lib` and **commits** the changed gitlink (`git status` shows ` M vendor/lib`).

Day-to-day commands:

```bash
git clone --recurse-submodules <url>        # or after a plain clone:
git submodule update --init --recursive     # check out the pinned commits
git submodule update --remote               # move to the latest of the tracked branch (then commit the bump)
git config --global submodule.recurse true  # make pull/switch update submodules
git submodule foreach 'git status --short'
```

Failure modes everyone hits: forgetting `--init` (empty folder), a submodule in **detached HEAD** (commits made there
are easy to lose), pushing the superproject before the submodule commit (others get "reference is not a tree"; use
`git push --recurse-submodules=check`), and CI needing credentials for each submodule URL.

## Subtrees

`git subtree` (a contrib command shipped with most Git builds) copies another repository's content **into a
subdirectory** of yours as normal files and commits. No special metadata; clones need nothing extra.

```bash
git subtree add  --prefix=vendor/lib https://github.com/acme/lib.git main --squash
git subtree pull --prefix=vendor/lib https://github.com/acme/lib.git main --squash
git subtree push --prefix=vendor/lib https://github.com/acme/lib.git feature-from-app   # contribute back
git subtree split --prefix=vendor/lib -b lib-only                                       # extract history
```

(Subtree is slow in our in-browser runner because it is a shell script that walks history, so it is shown statically.)

| | Submodule | Subtree |
|---|---|---|
| What is stored | a pointer (commit id) + URL | the actual files |
| Clone experience | extra step (`--recurse-submodules`) | nothing special |
| Updating | `update --remote` + commit the bump | `subtree pull` (merge) |
| Contributing back | commit inside the submodule, push it | `subtree push` / `split` |
| Repo size | small | grows with vendored code |
| Good for | large or independently released deps, strict pinning | small shared code, users who should not need to know |

## The usual senior answer

For shared application code, prefer **a package** (npm, Maven, PyPI, internal registry/GHCR) with semver, or a
**monorepo** with workspace tooling (Nx, Turborepo, pnpm workspaces, Bazel) so cross-cutting changes are one PR.
Submodules fit vendoring third-party sources pinned to exact commits, or very large independent components.

## Exercise

Create `lib` (commit `lib v1`) and `app` (commit `app`). Add `lib` as submodule at `deps/lib` and commit
`add lib`. Print the mode of the `deps/lib` tree entry, then the path line from `.gitmodules` (trimmed).

```bash exercise id=submodule
git init -q -b main lib; (cd lib && echo 1 > a && git add . && git commit -qm "lib v1")
git init -q -b main app; cd app
echo app > app.txt; git add .; git commit -qm app
# TODO: git -c protocol.file.allow=always submodule add -q ../lib deps/lib
```

```text expect id=submodule
160000
path = deps/lib
```

```bash solution id=submodule
git init -q -b main lib; (cd lib && echo 1 > a && git add . && git commit -qm "lib v1")
git init -q -b main app; cd app
echo app > app.txt; git add .; git commit -qm app
git -c protocol.file.allow=always submodule add -q ../lib deps/lib 2>/dev/null
git commit -qm "add lib"
git ls-tree HEAD deps/lib | awk '{print $1}'
grep path .gitmodules | sed 's/^[[:space:]]*//'
```

## Interview check

**Q: What does the superproject actually store for a submodule?**
> A gitlink: a tree entry with mode 160000 whose id is a commit in the other repository, plus the URL and path in `.gitmodules`. Not the files.

**Q: A teammate clones and the submodule folder is empty. Why?**
> Submodules are not checked out by plain `git clone`. Run `git submodule update --init --recursive`, or clone with `--recurse-submodules`.

**Q: Why are commits made inside a submodule easy to lose?**
> `submodule update` checks out the pinned commit as detached HEAD. Commits there belong to no branch; switching or updating moves away. Create a branch inside the submodule before working.

**Q: Submodule or subtree?**
> Submodule when you need strict pinning, the dependency is large or independently versioned, and contributors can handle the workflow. Subtree when consumers should get plain files with zero tooling and the vendored code is small. Often a package or a monorepo is better than either.

**Q: How do you make CI fetch submodules?**
> `actions/checkout` with `submodules: recursive` (and a token with access if they are private), or `git submodule update --init --recursive` in the job.

```bash setup
export GIT_CONFIG_GLOBAL=/dev/null GIT_CONFIG_NOSYSTEM=1 GIT_EDITOR=true GIT_PAGER=cat
export GIT_AUTHOR_NAME=Learner GIT_AUTHOR_EMAIL=learner@example.com GIT_COMMITTER_NAME=Learner GIT_COMMITTER_EMAIL=learner@example.com
export GIT_CONFIG_COUNT=4 GIT_CONFIG_KEY_0=core.autocrlf GIT_CONFIG_VALUE_0=false GIT_CONFIG_KEY_1=advice.detachedHead GIT_CONFIG_VALUE_1=false GIT_CONFIG_KEY_2=gc.auto GIT_CONFIG_VALUE_2=0 GIT_CONFIG_KEY_3=init.defaultBranch GIT_CONFIG_VALUE_3=main
mk() { echo "$1" >> "${2:-notes.txt}"; git add -A; git commit -qm "$1"; }
mkdir -p work && cd work
```
