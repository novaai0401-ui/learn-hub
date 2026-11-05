---
title: Large files, LFS, shallow and partial clones, sparse checkout
description: Why binaries hurt Git, Git LFS pointers and locking, shallow clones vs blobless/treeless partial clones, sparse-checkout cone mode, scalar and maintenance for monorepos.
minutes: 18
objectives:
  - Explain why large binaries bloat a repository forever
  - Configure Git LFS and describe its pointer files
  - Pick between shallow clone, partial clone and sparse checkout
---

## Explain it like I'm 10

Git keeps every version of every file forever, so big files like videos or huge datasets make a repository slow and heavy. This lesson covers tools to keep big repositories fast.

Think of a library where every old edition of every book stays on the shelves. For thin books, fine. For giant picture atlases, the shelves overflow. Solutions: keep a card saying "the atlas is in the basement" (LFS), only borrow the latest editions (shallow clone), borrow catalog cards and fetch books when needed (partial clone), or only open the aisles you need (sparse checkout).

Tiny example: a 2 GB game repo. With LFS, the 300 MB video becomes a tiny pointer file in Git. "git clone --filter=blob:none" downloads history without file contents until you need them.

Words to know:
- **Git LFS**: stores big files elsewhere, keeping small pointers in Git.
- **File locking**: LFS feature so two people do not edit the same binary.
- **Shallow clone**: only the most recent commits.
- **Partial clone (blobless / treeless)**: skip file contents or folder lists until needed.
- **Sparse checkout**: only some folders appear on disk.
- **Cone mode**: the fast, folder-based sparse rule style.
- **scalar / maintenance**: tools that keep huge repos tuned in the background.

## Why large files hurt

Every version of every file lives in history, and a normal clone downloads **all of history**. A 200 MB video edited
ten times is ~2 GB in every clone, forever (deleting it later does not shrink history). Binaries also do not delta
or merge well. GitHub warns at 50 MB and blocks files over 100 MB.

## Git LFS

Git LFS replaces large files in Git with small **pointer files**; the real content goes to an LFS server (GitHub
provides one) and is downloaded on checkout, only for the commits you check out.

```bash
git lfs install                      # once per machine: sets up filters and hooks
git lfs track "*.psd" "*.mp4"        # writes .gitattributes: *.psd filter=lfs diff=lfs merge=lfs -text
git add .gitattributes design.psd
git commit -m "add design"
git lfs ls-files
git lfs lock design.psd              # exclusive editing for unmergeable files (with lockable attribute)
git lfs migrate import --include="*.psd" --everything   # rewrite history to move existing files into LFS
```

What Git actually stores is a text pointer:

```text
version https://git-lfs.github.com/spec/v1
oid sha256:4d7a214614ab2935c943f9e0ff69d22eadbb8f32b1258daaa5e2ca24d17e2393
size 12345
```

Costs: LFS bandwidth and storage quotas, CI must fetch LFS objects (`actions/checkout` with `lfs: true`), and
forgetting `git lfs install` leaves pointer files in your working tree.

## Shallow clones

`git clone --depth 1` fetches only the latest commit(s). Fast for CI, but history operations (`log`, `blame`,
`merge-base`, `describe`) are incomplete. `git fetch --deepen=50` or `--unshallow` to get more.

## Partial clones

`--filter` keeps the full commit history but omits objects until needed (requires server support; GitHub supports it):

* `--filter=blob:none` (**blobless**): all commits and trees, blobs on demand. Best for developers.
* `--filter=tree:0` (**treeless**): commits only, trees and blobs on demand. Good for CI that builds one commit.
* `--filter=blob:limit=1m`: skip only big blobs.

```bash run
git init -q -b main src; cd src
for i in 1 2 3 4 5; do echo "version $i" > data.txt; git add data.txt; git commit -qm "v$i"; done
git config uploadpack.allowFilter true
cd ..
git clone -q --depth 1 "file://$PWD/src" shallow
git clone -q --filter=blob:none --no-checkout "file://$PWD/src" partial
echo "shallow commits visible: $(git -C shallow rev-list --count HEAD)"
echo "partial commits visible: $(git -C partial rev-list --count HEAD)"
echo "partial: missing blobs before checkout: $(git -C partial rev-list --objects --all --missing=print | grep -c '^?')"
git -C partial checkout -q main
echo "after checkout, missing blobs: $(git -C partial rev-list --objects --all --missing=print | grep -c '^?')"
```

The partial clone has all 5 commits but fetched blobs lazily: after checking out main only the old versions
are still missing.

## Sparse checkout

A monorepo may have thousands of directories you never touch. `git sparse-checkout` limits the **working tree** to
the directories you choose (cone mode, fast pattern matching on directories). Combine with a blobless clone so you
also do not download what you do not check out.

```bash run
git init -q -b main mono; cd mono
mkdir -p apps/web apps/mobile libs/ui tools
for d in apps/web apps/mobile libs/ui tools; do echo x > $d/file.txt; done
echo root > README.md
git add -A; git commit -qm "monorepo"
git sparse-checkout set apps/web libs/ui
find . -name file.txt -not -path './.git/*' | sort
ls README.md
git sparse-checkout list
git sparse-checkout disable; find . -name file.txt -not -path './.git/*' | wc -l | tr -d ' '
```

Cone mode always includes files at the root and in parent directories of the selected ones.

## Big-repo toolkit

```bash
git clone --filter=blob:none --sparse https://github.com/acme/mono.git
git sparse-checkout set apps/web libs/ui
scalar clone https://github.com/acme/mono.git    # sets partial clone, sparse cone, fsmonitor, maintenance
git maintenance start                             # background prefetch, commit-graph, incremental repack
git config core.fsmonitor true                    # built-in file system monitor (Windows/macOS)
git config core.untrackedCache true
git commit-graph write --reachable                # faster log/merge-base on huge histories
```

## Exercise

In a repo with `services/api`, `services/billing` and `docs`, each holding a `file.txt`, restrict the working tree to
`services/api` only. Print the paths of `file.txt` files present, then the sparse-checkout list.

```bash exercise id=sparse
git init -q -b main r; cd r
for d in services/api services/billing docs; do mkdir -p $d; echo x > $d/file.txt; done
git add -A; git commit -qm init
# TODO
```

```text expect id=sparse
./services/api/file.txt
services/api
```

```bash solution id=sparse
git init -q -b main r; cd r
for d in services/api services/billing docs; do mkdir -p $d; echo x > $d/file.txt; done
git add -A; git commit -qm init
git sparse-checkout set services/api
find . -name file.txt -not -path './.git/*' | sort
git sparse-checkout list
```

## Interview check

**Q: Shallow clone vs partial clone?**
> Shallow truncates history (fewer commits); partial keeps all commits but defers downloading blobs (and optionally trees) until needed. Partial clones support normal history commands, fetching objects lazily; shallow clones break or limit them.

**Q: What does Git LFS store in the repository?**
> A small pointer file (spec version, sha256 oid, size). The content lives on the LFS server and is fetched by the smudge filter on checkout.

**Q: Someone committed a 1 GB file last year. Does deleting it shrink the repo?**
> No; it is still in history. Rewrite history with `git filter-repo --strip-blobs-bigger-than 100M` (or migrate to LFS with `git lfs migrate import`), force-push, and have everyone re-clone. Then add `check-added-large-files` hooks and rulesets with file size limits.

**Q: How do you make a 50 GB monorepo usable?**
> Blobless partial clone, sparse-checkout in cone mode for the team's directories, fsmonitor and untracked cache, background maintenance and commit-graph (or `scalar`), CI with treeless or shallow clones, plus build tooling that only builds affected projects.

**Q: What is cone mode in sparse-checkout?**
> Patterns restricted to directories (include a directory recursively, plus files in its parents), which lets Git match with hash lookups instead of evaluating gitignore-style patterns on every path. It is the default since Git 2.37.

```bash setup
export GIT_CONFIG_GLOBAL=/dev/null GIT_CONFIG_NOSYSTEM=1 GIT_EDITOR=true GIT_PAGER=cat
export GIT_AUTHOR_NAME=Learner GIT_AUTHOR_EMAIL=learner@example.com GIT_COMMITTER_NAME=Learner GIT_COMMITTER_EMAIL=learner@example.com
export GIT_CONFIG_COUNT=4 GIT_CONFIG_KEY_0=core.autocrlf GIT_CONFIG_VALUE_0=false GIT_CONFIG_KEY_1=advice.detachedHead GIT_CONFIG_VALUE_1=false GIT_CONFIG_KEY_2=gc.auto GIT_CONFIG_VALUE_2=0 GIT_CONFIG_KEY_3=init.defaultBranch GIT_CONFIG_VALUE_3=main
mk() { echo "$1" >> "${2:-notes.txt}"; git add -A; git commit -qm "$1"; }
mkdir -p work && cd work
```
