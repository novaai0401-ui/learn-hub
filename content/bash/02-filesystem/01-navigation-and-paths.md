---
title: Navigation and the filesystem
description: The single-rooted tree, absolute vs relative paths, . and .., cd -, pushd/popd, creating, copying, moving and removing files safely, and hidden files.
minutes: 12
objectives:
  - Move around with cd, pwd, pushd and popd
  - Create, copy, move and delete files and directories, including the dangerous cases
  - Know the standard Linux directories and what Git Bash maps them to
---

## Explain it like I'm 10

All the files on a Linux or Mac computer live in one big tree that starts at a single root, written "/". Moving around and naming files is the first skill you need.

Think of a giant building. The front door is "/". A full address like "/home/ana/notes.txt" is like "front door, then hall home, then room ana, then the drawer notes". A short address like "notes.txt" means "from the room I am standing in now". Two dots means "the room just outside this one".

Tiny example: you are in /home/ana. Typing cd .. takes you to /home. Typing cd - jumps back to where you just were, like a "go back" button.

Copying, moving and deleting are easy, but deleting has no recycle bin here, so care matters.

Words to know:
- **Root**: the top of the tree, written /.
- **Absolute path**: a full address starting from /.
- **Relative path**: an address starting from where you are now.
- **Working directory**: the folder you are currently "in".
- **pushd / popd**: commands that remember folders on a stack so you can return to them.
- **Hidden file**: a file whose name starts with a dot, not shown by default.

## One tree

Unix has a single root `/`. Disks are **mounted** somewhere inside it. Paths:

- **Absolute**: starts with `/` (`/etc/hosts`). Same meaning from anywhere.
- **Relative**: resolved against the current directory (`logs/app.log`, `../shared`).
- `.` is "this directory", `..` the parent, `~` your home (expanded by the shell, not by the kernel).
- Names starting with `.` are **hidden** from `ls` and from `*` by convention only.

| Dir | Holds |
|---|---|
| `/bin`, `/usr/bin` | programs (merged on modern distros) |
| `/etc` | system configuration |
| `/home/<user>` (`/Users` on macOS) | home directories |
| `/var/log`, `/var/lib` | logs, service state |
| `/tmp` | temporary files, often cleared on boot |
| `/proc`, `/sys` | kernel views (Linux only) |
| `/dev` | devices: `/dev/null`, `/dev/stdin`, disks |

Git Bash maps Windows drives to `/c/`, `/d/`, and its own files to `/usr`, `/etc` under the Git install folder.

```bash run
mkdir -p project/src/utils project/docs     # -p: create parents, no error if they exist
touch project/src/main.sh project/src/utils/log.sh project/.env
cd project/src/utils
echo "here: ${PWD#"${PWD%/project/*}"}"     # strip the random temp prefix for display
cd ../..                                     # up two levels
echo "now:  ${PWD##*/}"
cd - >/dev/null && echo "cd - went back to: ${PWD##*/}"
echo "OLDPWD ends in: ${OLDPWD##*/}"            # OLDPWD holds the previous dir
```

`cd -` swaps to `$OLDPWD`. `cd` with no args goes to `$HOME`.

## pushd / popd

A directory stack, handy in scripts that visit several places:

```bash run
mkdir -p a b
pushd a >/dev/null; echo "in ${PWD##*/}"
pushd ../b >/dev/null; echo "in ${PWD##*/}"
popd >/dev/null; echo "back in ${PWD##*/}"
popd >/dev/null; echo "stack empty, back to start: $([[ -d a && -d b ]] && echo yes)"
```

In scripts, a subshell `( cd dir && do_stuff )` is often cleaner: the directory change cannot leak.

## Listing

```bash run
mkdir -p demo && cd demo
touch b.txt a.txt .hidden "with space.txt"
mkdir dir1
LC_ALL=C ls            # names only; LC_ALL=C gives byte order (stable across machines)
echo ---
LC_ALL=C ls -A         # include dotfiles except . and ..
echo ---
LC_ALL=C ls -p | grep /    # -p marks directories with a trailing /
```

Never parse `ls -l` output in scripts: names can contain spaces and newlines, and the format varies. Use globs,
`find`, or `stat`.

## Copy, move, remove

```bash
cp file dest/                 # copy
cp -r dir/ backup/            # recursive
cp -a src/ dst/               # archive: recursive + keep modes, owners, times, symlinks
mv old new                    # rename (atomic within one filesystem)
mv -n a b                     # do not overwrite
rm file; rm -r dir; rm -rf dir    # -f: no prompts, no error if missing
rmdir emptydir                # only removes empty directories (a safe choice)
ln -s target linkname         # symbolic link (a file holding a path)
ln target hardlink            # hard link (another name for the same inode)
```

> Production rule: never `rm -rf "$DIR/"*` without checking `DIR` is non-empty. If `DIR` is unset, that is
> `rm -rf /*`. Use `"${DIR:?}"` (fails when empty) or `set -u`. Steam's Linux client famously shipped exactly this bug.

```bash run
DIR=""
( rm -rf "${DIR:?DIR is empty, refusing}/"* ) 2>&1 | sed 's/^.*DIR is empty/error: DIR is empty/'
echo "the rm never ran"
```

## Exercise

Create this layout and then print every **file** path under `app`, sorted, one per line (use `find`; directories
excluded): `app/bin/run`, `app/conf/app.conf`, `app/conf/.secret`, and an empty directory `app/logs`.

```bash exercise id=tree
# TODO: create the layout, then list files
```

```text expect id=tree
app/bin/run
app/conf/.secret
app/conf/app.conf
```

```bash solution id=tree
mkdir -p app/bin app/conf app/logs
touch app/bin/run app/conf/app.conf app/conf/.secret
find app -type f | LC_ALL=C sort
```

In C collation `.` (0x2E) sorts before letters, so `.secret` comes first.

## Interview check

**Q: Absolute vs relative path, and who expands `~`?**
> Absolute starts at `/` and is independent of the current directory; relative is resolved against the process's cwd. `~` is expanded by the shell (tilde expansion) only when unquoted at the start of a word; the kernel never sees it, so `"~/file"` in quotes is a literal tilde.

**Q: Hard link vs symbolic link?**
> A hard link is a second directory entry pointing to the same inode; it survives deleting the original name, cannot cross filesystems and usually cannot point to directories. A symlink is a small file that stores a path; it can dangle, cross filesystems and point to directories.

**Q: Why is `mv` within a filesystem atomic and why does that matter?**
> It is a `rename()` of a directory entry, so readers see either the old or the new file, never half of it. Write to a temp file in the same directory, then `mv` it over the target: that is how you update config files safely.

**Q: How do you make `rm -rf "$dir"/*` safe?**
> Validate `dir`: `"${dir:?}"` aborts when it is unset or empty, `set -u` catches unset, and check it is the directory you expect (`[[ -d $dir && $dir != / ]]`). Prefer deleting a specific subdirectory rather than globbing its contents.

**Q: Why not parse `ls`?**
> Its output is for humans: filenames with spaces, newlines or non-printable chars are mangled or ambiguous, and columns differ across systems. Use globs (`for f in *`), `find -print0`, or `stat`.
