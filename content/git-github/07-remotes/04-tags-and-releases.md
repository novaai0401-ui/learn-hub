---
title: Tags and releases
description: Semantic versioning, creating and pushing annotated and signed tags, git describe, moving or deleting tags, and GitHub Releases with generated notes.
minutes: 12
objectives:
  - Tag releases with annotated tags and push them
  - Use git describe to name builds
  - Explain why moving a published tag is harmful
---

## Explain it like I'm 10

A release is a named version of your software that people can download. In Git you mark it with a tag, and version numbers usually follow semantic versioning so the number itself tells people what kind of change it is.

Think of book editions. Edition 2.0.0 means "big changes, old bookmarks may not work". 2.1.0 means "new chapters added, nothing removed". 2.1.1 means "only typos fixed". Once an edition is printed and sold, you never secretly change it; you print a new one.

Tiny example: you fixed a bug after v1.4.0, so you tag "v1.4.1" with "git tag -a v1.4.1 -m 'fix login'" and "git push origin v1.4.1". On GitHub you then create a Release from that tag with auto-generated notes.

Words to know:
- **Semantic versioning**: MAJOR.MINOR.PATCH for breaking / feature / fix changes.
- **Annotated tag**: a tag with author, date and message.
- **Signed tag**: an annotated tag with a cryptographic signature.
- **git describe**: names a commit by the nearest tag, like v1.4.1-3-gabc.
- **GitHub Release**: a page tied to a tag, with notes and download files.

## Semantic versioning

`MAJOR.MINOR.PATCH`: breaking change, backwards-compatible feature, bug fix. Pre-releases `1.4.0-rc.1`, build
metadata `+build.7`. Conventional Commits map onto it (`fix:` = patch, `feat:` = minor, `!`/`BREAKING CHANGE:` =
major), which tools like semantic-release and release-please automate.

## Tags in practice

```bash
git tag -a v1.4.0 -m "Release 1.4.0"     # annotated
git tag -s v1.4.0 -m "Release 1.4.0"     # signed (GPG/SSH), verify with git tag -v
git tag v1.4.0 <commit>                  # tag an older commit
git push origin v1.4.0                   # tags are NOT pushed by plain git push
git push --follow-tags                   # push commits + annotated tags reachable from them
git tag -d v1.4.0; git push origin :refs/tags/v1.4.0     # delete locally and remotely
git tag --list 'v1.*' --sort=-v:refname  # newest first, version-aware sort
```

```bash run
git init -q --bare ../server.git
git clone -q ../server.git app 2>/dev/null; cd app
echo 1 > f; git add f; git commit -qm "feat: first"; git tag -a v1.0.0 -m "1.0.0"
echo 2 >> f; git commit -qam "fix: bug"; git tag -a v1.0.1 -m "1.0.1"
echo 3 >> f; git commit -qam "feat: more"
echo 4 >> f; git commit -qam "feat: even more"
git describe                      | sed 's/-g[0-9a-f]*$/-g<id>/'
git describe --abbrev=0
git tag --list --sort=-v:refname
git push -q --follow-tags -u origin main
git ls-remote --tags ../../server.git | grep -c 'refs/tags/v[0-9.]*$'
```

`git describe` = nearest annotated tag, number of commits since, and abbreviated id: `v1.0.1-2-g<id>`. Great for
build version strings. `--tags` includes lightweight tags; `--dirty` appends `-dirty` for uncommitted changes.

## Never move a published tag

Tags are expected to be immutable. If you re-point `v1.4.0`, clones that already fetched it keep the old one (fetch
does not overwrite existing tags without `--force`), so two people have different "1.4.0". Publish `v1.4.1` instead.
GitHub rulesets can protect tags (`refs/tags/v*`) from update and deletion, and **immutable releases** prevent
release assets and tags from changing after publication.

## GitHub Releases

A Release is a GitHub object attached to a tag: notes, binaries/assets, pre-release and latest flags.

```bash
gh release create v1.4.0 --generate-notes dist/*.tar.gz      # notes from merged PRs since the last release
gh release create v2.0.0-rc.1 --prerelease --notes-file NOTES.md
gh release list
```

`.github/release.yml` groups generated notes by PR labels (Features, Fixes, exclude `dependencies`).

## Exercise

Make commits `a`, `b` (tag `v0.1.0` annotated on `b`), `c`, `d`, `e`. Print `git describe` with the id masked to
`<id>`, then the latest tag name only.

```bash exercise id=describe
git init -q -b main
# TODO
```

```text expect id=describe
v0.1.0-3-g<id>
v0.1.0
```

```bash solution id=describe
git init -q -b main
echo a > f; git add f; git commit -qm a
echo b >> f; git commit -qam b; git tag -a v0.1.0 -m "0.1.0"
for m in c d e; do echo $m >> f; git commit -qam $m; done
git describe | sed 's/-g[0-9a-f]*$/-g<id>/'
git describe --abbrev=0
```

## Interview check

**Q: Are tags pushed with `git push`?**
> No. Push them explicitly (`git push origin v1.2.0`, `git push --tags`) or use `--follow-tags` (annotated tags reachable from pushed commits). `push.followTags=true` makes that default.

**Q: Annotated vs lightweight for releases?**
> Annotated (or signed): they carry tagger, date and message, can be verified, and are what `describe` and `--follow-tags` use. Lightweight tags are private bookmarks.

**Q: You tagged the wrong commit and already pushed. What now?**
> If nobody could have consumed it (minutes, no CI release), delete and recreate it, and tell people. Otherwise leave it and publish a new patch version. Moving tags breaks reproducibility and caches.

**Q: What does `git describe` print?**
> `<nearest annotated tag>-<commits since>-g<abbrev id>`, or just the tag when HEAD is exactly on it. Used for version strings in builds.

**Q: How would you automate releases?**
> Conventional Commits plus release-please or semantic-release in GitHub Actions: on merge to main, compute the next version, update the changelog, tag, create the GitHub Release with notes, and publish artifacts. Protect tags with rulesets.

```bash setup
export GIT_CONFIG_GLOBAL=/dev/null GIT_CONFIG_NOSYSTEM=1 GIT_EDITOR=true GIT_PAGER=cat
export GIT_AUTHOR_NAME=Learner GIT_AUTHOR_EMAIL=learner@example.com GIT_COMMITTER_NAME=Learner GIT_COMMITTER_EMAIL=learner@example.com
export GIT_CONFIG_COUNT=4 GIT_CONFIG_KEY_0=core.autocrlf GIT_CONFIG_VALUE_0=false GIT_CONFIG_KEY_1=advice.detachedHead GIT_CONFIG_VALUE_1=false GIT_CONFIG_KEY_2=gc.auto GIT_CONFIG_VALUE_2=0 GIT_CONFIG_KEY_3=init.defaultBranch GIT_CONFIG_VALUE_3=main
mk() { echo "$1" >> "${2:-notes.txt}"; git add -A; git commit -qm "$1"; }
mkdir -p work && cd work
```
