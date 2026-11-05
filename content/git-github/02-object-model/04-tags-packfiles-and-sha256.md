---
title: Tag objects, packfiles, gc and SHA-256
description: Lightweight vs annotated tags at the object level, loose objects vs packfiles and delta compression, garbage collection and reachability, and SHA-256 repositories.
minutes: 15
objectives:
  - Tell lightweight and annotated tags apart at the object level
  - Explain packfiles, deltas, gc and when unreachable objects disappear
  - Create a SHA-256 repository and know the interoperability limits
---

## Explain it like I'm 10

This lesson covers four behind-the-scenes ideas: tags that label releases, packfiles that squeeze many objects together, garbage collection that throws away things nothing points to, and the newer SHA-256 hash.

Tags: a sticky note on a commit is a lightweight tag. A signed, dated certificate with a message is an annotated tag; it is a real object of its own.

Packfiles: instead of keeping thousands of separate jars on a shelf, Git packs them into one box and, for similar files, stores one full copy plus small "what changed" notes.

Garbage collection: like cleaning your room, Git removes objects no branch, tag or recent history can reach, after a safety waiting period.

Tiny example: v1.0 is an annotated tag saying "first release, by Ana". Later, 500 loose objects become one packfile, and an abandoned experiment nobody points to is eventually cleaned up.

Words to know:
- **Lightweight tag**: just a name pointing at a commit.
- **Annotated tag**: a tag object with tagger, date and message.
- **Loose object**: one object stored in its own file.
- **Packfile**: many objects compressed together into one file.
- **Delta compression**: storing a file as changes from a similar file.
- **Reachable**: findable by following pointers from a branch, tag or reflog.
- **gc**: Git's clean-up and repacking command.

## Tag objects

A **lightweight** tag is just a ref (`refs/tags/v1`) pointing at a commit. An **annotated** tag (`git tag -a`) is a
ref pointing at a **tag object**, which records the target, its type, the tag name, the tagger, a date and a message,
and can be signed. Releases should use annotated (or signed) tags; `git describe` ignores lightweight tags by default.

```bash run
git init -q -b main
mk one
git tag light
git tag -a v1.0.0 -m "Release 1.0.0"
git cat-file -t light
git cat-file -t v1.0.0
git cat-file -p v1.0.0 | sed -n '2,3p;6p'      # type, tag name, message
git cat-file -t 'v1.0.0^{commit}'              # peel the tag to its commit
```

## Loose objects vs packfiles

New objects are written **loose** (one zlib file each). Periodically (or on `git gc`, `git maintenance run`,
push and fetch), Git writes **packfiles**: one `.pack` with many objects plus a `.idx` for lookup. Inside a pack,
objects can be stored as **deltas** against similar objects (often a newer version is stored whole and older ones as
deltas, since recent versions are read more). `git verify-pack -v` shows the chains.

```bash run
git init -q -b main
for i in 1 2 3 4 5; do seq 1 200 > big.txt; echo "change $i" >> big.txt; git add big.txt; git commit -qm "v$i"; done
git count-objects -v | grep -E '^(count|in-pack):'
git gc -q
git count-objects -v | grep -E '^(count|in-pack):'
ls .git/objects/pack | sed 's/pack-[0-9a-f]*/pack-ID/' | sort
```

15 objects (5 commits, 5 trees, 5 blobs) move from loose into one pack. Besides `.pack` and `.idx`, Git 2.41+
also writes a `.rev` reverse index by default (`pack.writeReverseIndex`), which speeds up some lookups.

## Reachability and garbage collection

An object is **reachable** if it can be reached from any ref, the reflogs, the index, or worktrees' HEADs. `git gc`
packs reachable objects and **prunes** unreachable loose objects older than `gc.pruneExpire` (default 2 weeks).
Reflog entries for unreachable commits expire after `gc.reflogExpireUnreachable` (30 days); reachable ones after
`gc.reflogExpire` (90 days). So a commit you "lost" with `reset --hard` typically survives for weeks. `git fsck
--unreachable` / `--lost-found` lists dangling objects.

## SHA-256 repositories

```bash run
git init -q -b main --object-format=sha256 repo256
cd repo256
git rev-parse --show-object-format
printf 'hello\n' | git hash-object --stdin | awk '{print length($0)}'
```

SHA-256 ids are 64 hex characters. Caveats (as of Git 2.5x): a SHA-256 repository cannot exchange objects with a
SHA-1 repository without the interoperability work that is still in progress, and hosting support is limited (GitHub
does not yet accept SHA-256 repositories), so almost everyone is still on SHA-1 with collision detection. Git 3.0 (no
release date fixed yet; see git-scm.com/docs/BreakingChanges) is planned to make SHA-256 the default for new
repositories, reftable the default ref backend and `main` the default initial branch; existing SHA-1 repositories
keep working.

## Exercise

Create commit `base`, then a lightweight tag `wip` and an annotated tag `v2.0.0` (message `two`). Print the object
type each tag name resolves to, then the subject of the commit `v2.0.0` points to.

```bash exercise id=tag-types
git init -q -b main
# TODO
```

```text expect id=tag-types
commit
tag
base
```

```bash solution id=tag-types
git init -q -b main
mk base
git tag wip
git tag -a v2.0.0 -m two
git cat-file -t wip
git cat-file -t v2.0.0
git log -1 --format=%s 'v2.0.0^{commit}'
```

## Interview check

**Q: Lightweight vs annotated tag?**
> A lightweight tag is a ref directly to a commit. An annotated tag is a ref to a tag object with tagger, date, message and optional signature. Use annotated or signed tags for releases; `git describe` and `push --follow-tags` only consider annotated tags by default.

**Q: What is a packfile and why do deltas not contradict the snapshot model?**
> A packfile stores many objects compressed together, some as deltas against similar objects. Deltas are a storage encoding chosen by similarity; every object still logically is a full blob, tree or commit, and reading it reconstructs it.

**Q: When is a commit actually deleted?**
> Only when it is unreachable from refs, reflogs, the index and worktrees, and older than the prune expiry when `gc` (or `maintenance`) runs. Reflog entries for unreachable commits default to 30 days, so recovery is usually possible for a while.

**Q: What does `git gc` do?**
> Packs refs and objects, removes redundant packs, expires old reflog entries, prunes old unreachable loose objects and can write the commit-graph. `git maintenance start` schedules incremental versions (prefetch, loose-objects, incremental-repack, commit-graph) in the background.

**Q: Should a team migrate to SHA-256 now?**
> Usually not yet: hosting providers and tooling largely do not support it, and SHA-1 to SHA-256 interop is incomplete. SHA-1DC mitigates known collision attacks. Track Git 3.0 plans and your host's support.

```bash setup
export GIT_CONFIG_GLOBAL=/dev/null GIT_CONFIG_NOSYSTEM=1 GIT_EDITOR=true GIT_PAGER=cat
export GIT_AUTHOR_NAME=Learner GIT_AUTHOR_EMAIL=learner@example.com GIT_COMMITTER_NAME=Learner GIT_COMMITTER_EMAIL=learner@example.com
export GIT_CONFIG_COUNT=4 GIT_CONFIG_KEY_0=core.autocrlf GIT_CONFIG_VALUE_0=false GIT_CONFIG_KEY_1=advice.detachedHead GIT_CONFIG_VALUE_1=false GIT_CONFIG_KEY_2=gc.auto GIT_CONFIG_VALUE_2=0 GIT_CONFIG_KEY_3=init.defaultBranch GIT_CONFIG_VALUE_3=main
mk() { echo "$1" >> "${2:-notes.txt}"; git add -A; git commit -qm "$1"; }
mkdir -p work && cd work
```
