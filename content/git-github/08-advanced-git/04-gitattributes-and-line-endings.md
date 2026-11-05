---
title: .gitattributes and line endings (CRLF)
description: Why CRLF vs LF breaks teams, core.autocrlf vs text/eol attributes, normalizing a repository with --renormalize, inspecting with ls-files --eol, binary files, diff and merge drivers, linguist and export-ignore.
minutes: 16
objectives:
  - Explain how Git converts line endings and which setting wins
  - Write a .gitattributes that makes line endings deterministic
  - Use attributes for binary files, diffs, merges and archives
---

## Explain it like I'm 10

Different computers end lines of text differently: Windows uses two invisible characters (CRLF), Mac and Linux use one (LF). If a team mixes them, every line can look "changed" even when nobody changed it. A .gitattributes file tells Git exactly how to handle each kind of file.

Imagine pen pals in two countries, one writing dates as day/month and the other month/day. Without an agreed rule, every letter seems to contain wrong dates. .gitattributes is the agreed rule written in the shared folder, so it applies to everyone.

Tiny example: you add "* text=auto" and "*.sh text eol=lf" and "*.png binary". Now Git stores text with LF, shell scripts always check out with LF so they run on Linux, and images are never altered.

Words to know:
- **CRLF / LF**: two-character Windows line ending / one-character Unix ending.
- **core.autocrlf**: a personal setting for converting line endings.
- **text / eol attributes**: per-file rules saved in the repo.
- **--renormalize**: re-store existing files using the new rules.
- **ls-files --eol**: show the line endings of each file.
- **Diff / merge driver**: custom programs for comparing or merging a file type.
- **export-ignore**: leave a file out of generated archives.

## The problem

Windows tools traditionally write `CRLF` (`\r\n`), macOS/Linux write `LF`. If both get committed, diffs show every
line changed, shell scripts break with `/bin/sh^M: bad interpreter`, and checksums differ between machines.

Git's model: the **repository stores LF** for text files ("normalized"); conversion happens at the boundary:

* on `add` (clean): CRLF to LF,
* on checkout (smudge): LF to the platform's ending, if configured.

`core.safecrlf` (used in the cells to keep output quiet) controls the "CRLF will be replaced by LF" warnings
(`true` refuses irreversible conversions, `warn` is the default).

## Who decides

| Setting | Where | Effect |
|---|---|---|
| `core.autocrlf=true` | per machine (Git for Windows default) | add: CRLF to LF; checkout: LF to CRLF |
| `core.autocrlf=input` | per machine (macOS/Linux) | add: CRLF to LF; checkout: unchanged |
| `core.autocrlf=false` | per machine | no conversion |
| `* text=auto` in `.gitattributes` | **in the repo, for everyone** | Git detects text files and normalizes them to LF |
| `*.sh text eol=lf` | repo | always LF in the working tree, even on Windows |
| `*.bat text eol=crlf` | repo | always CRLF in the working tree |
| `*.png binary` | repo | never convert, never diff or merge as text |

**`.gitattributes` beats `core.autocrlf`**, and it travels with the repository. That is the fix for teams: commit a
`.gitattributes`, do not rely on everyone's machine config.

```bash run
git init -q -b main
git config core.safecrlf false     # silence 'CRLF will be replaced' warnings
printf 'line1\r\nline2\r\n' > win.txt          # a file saved with CRLF
printf 'echo hi\n' > run.sh
printf '* text=auto\n*.sh text eol=lf\n*.png binary\n' > .gitattributes
git add -A
git ls-files --eol | awk '{print $1, $2, $NF}' | sort -k3     # i/<index eol> w/<worktree eol> path
git commit -qm "normalized"
git cat-file -p HEAD:win.txt | od -c | head -1 | tr -s ' '
```

`i/lf w/crlf win.txt`: the index (repository) holds LF, the working file still has CRLF. Everyone who clones gets
consistent content.

## Normalizing an existing repository

After adding `.gitattributes` to a repo that already contains CRLF files:

```bash
git add --renormalize .
git commit -m "chore: normalize line endings"
# add this commit to .git-blame-ignore-revs
```

```bash run
git init -q -b main
git config core.safecrlf false     # silence 'CRLF will be replaced' warnings
printf 'a\r\nb\r\n' > legacy.txt; git add legacy.txt; git commit -qm "legacy CRLF committed"
git ls-files --eol legacy.txt | awk '{print $1}'
echo '* text=auto' > .gitattributes
git add .gitattributes; git add --renormalize .
git commit -qm "chore: normalize line endings"
git ls-files --eol legacy.txt | awk '{print $1}'
```

Inspect any repo with `git ls-files --eol`: `i/crlf` entries mean CRLF was committed.

## Other attributes

```gitattributes
*.png           binary                 # = -text -diff -merge
*.lock          -diff linguist-generated=true merge=ours   # collapse in PR diffs; keep ours on merge (needs merge.ours.driver=true)
*.py            diff=python            # better hunk headers and log -L :func:
*.md            diff=markdown
docs/**         linguist-documentation
tests/fixtures/** -text
.github/        export-ignore          # excluded from git archive / release tarballs
*.psd           filter=lfs diff=lfs merge=lfs -text      # Git LFS (next lesson)
```

* `diff=<driver>` + `diff.<driver>.textconv` lets you diff binaries through a converter (e.g. `exiftool`, `pdftotext`).
* `merge=<driver>` chooses a merge driver; `merge=union` keeps both sides' lines (changelogs).
* `linguist-*` attributes are read by GitHub to classify languages and collapse generated files in PRs.
* `git check-attr -a path` shows the attributes that apply to a path.

## Exercise

With CRLF content in `script.sh` and `notes.txt`, write a `.gitattributes` so that all text is normalized and `.sh`
files are always LF in the working tree. Stage both files and print `git ls-files --eol` as `<index-eol> <path>`
sorted by path, then the attributes Git applies to `script.sh` (`git check-attr text eol -- script.sh`).

```bash exercise id=attributes
git init -q -b main
git config core.safecrlf false     # silence 'CRLF will be replaced' warnings
printf 'echo hi\r\n' > script.sh
printf 'hello\r\n' > notes.txt
# TODO
```

```text expect id=attributes
i/lf notes.txt
i/lf script.sh
script.sh: text: set
script.sh: eol: lf
```

```bash solution id=attributes
git init -q -b main
git config core.safecrlf false     # silence 'CRLF will be replaced' warnings
printf 'echo hi\r\n' > script.sh
printf 'hello\r\n' > notes.txt
printf '* text=auto\n*.sh text eol=lf\n' > .gitattributes
git add notes.txt script.sh
git ls-files --eol | awk '{print $1, $NF}' | sort -k2
git check-attr text eol -- script.sh
```

## Interview check

**Q: Half the team is on Windows and every PR shows whole-file diffs. Fix it.**
> Commit a `.gitattributes` with `* text=auto` (plus `eol=lf` for scripts, `binary` for assets), run `git add --renormalize .` once, commit, add that commit to `.git-blame-ignore-revs`, and ask people to re-checkout. Do not rely on `core.autocrlf` per machine.

**Q: Which wins, `core.autocrlf` or `.gitattributes`?**
> `.gitattributes` `text`/`eol` attributes. `core.autocrlf` only applies to files without explicit attributes (and is a per-machine setting).

**Q: What does `* text=auto` do?**
> Lets Git detect text files and store them with LF in the repository; on checkout, files use `core.eol` (or CRLF if `core.autocrlf=true`). Binary files are left untouched.

**Q: Why must shell scripts be `eol=lf`?**
> With CRLF, the kernel reads the interpreter line as `/bin/sh\r`, and bash treats `\r` as part of commands. Containers built on Windows hit this often.

**Q: How can you see the line endings of files in the index vs working tree?**
> `git ls-files --eol` prints `i/<index>` `w/<worktree>` and the attributes for each file.

```bash setup
export GIT_CONFIG_GLOBAL=/dev/null GIT_CONFIG_NOSYSTEM=1 GIT_EDITOR=true GIT_PAGER=cat
export GIT_AUTHOR_NAME=Learner GIT_AUTHOR_EMAIL=learner@example.com GIT_COMMITTER_NAME=Learner GIT_COMMITTER_EMAIL=learner@example.com
export GIT_CONFIG_COUNT=4 GIT_CONFIG_KEY_0=core.autocrlf GIT_CONFIG_VALUE_0=false GIT_CONFIG_KEY_1=advice.detachedHead GIT_CONFIG_VALUE_1=false GIT_CONFIG_KEY_2=gc.auto GIT_CONFIG_VALUE_2=0 GIT_CONFIG_KEY_3=init.defaultBranch GIT_CONFIG_VALUE_3=main
mk() { echo "$1" >> "${2:-notes.txt}"; git add -A; git commit -qm "$1"; }
mkdir -p work && cd work
```
