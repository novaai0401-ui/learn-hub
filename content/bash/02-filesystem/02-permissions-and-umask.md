---
title: Permissions, owners and umask
description: The rwx model for user/group/other, what x means on a directory, octal and symbolic chmod, chown, umask arithmetic, and setuid/setgid/sticky bits.
minutes: 15
objectives:
  - Read and write permission strings and octal modes
  - Compute what umask does to new files and directories
  - Explain directory permissions and the special bits
---

## Explain it like I'm 10

Every file has rules about who may read it, change it, or run it. These rules keep your files safe from other users and keep programs from being run by accident.

Think of a diary with three groups of people: you, your family, and everyone else. For each group you decide: can they read it, can they write in it, can they use it as instructions? A folder works a little differently: "use" for a folder means "may walk into it".

Tiny example: read is worth 4, write 2, run 1. You get read and write (4+2=6), family gets read (4), others get read (4). That is written 644.

New files start from a default and then a "mask" takes some permissions away, like a stencil that blocks certain letters.

Words to know:
- **Permission (rwx)**: read, write and execute rights.
- **Owner / group / other**: the three audiences a file's rules cover.
- **Octal mode**: writing permissions as digits, like 644.
- **chmod / chown**: commands that change permissions or owner.
- **umask**: the bits removed from new files' default permissions.
- **setuid, setgid, sticky**: special extra bits that change who a program runs as or who may delete files in a shared folder.

## The model

Every file has an **owner** (user), a **group**, and three sets of bits, for **u**ser, **g**roup and **o**ther:

```text
-rwxr-x---  1 deploy  web  4096  app.sh
│└┬┘└┬┘└┬┘
│ u  g  o
└ type: - file, d directory, l symlink, c/b device, p fifo, s socket
```

The kernel checks exactly **one** set: if you are the owner it uses `u` (even if `g` would allow more), else if you are
in the group it uses `g`, else `o`. Root bypasses read/write checks.

| Bit | On a file | On a directory |
|---|---|---|
| `r` (4) | read contents | list names (`ls`) |
| `w` (2) | modify contents | create, delete, rename entries **inside** it |
| `x` (1) | execute | enter / traverse (`cd`, access `dir/file` by name) |

Consequences interviewers love:
- Deleting a file needs `w` on the **directory**, not on the file. A read-only file in your writable dir can be deleted.
- `r` without `x` on a directory: you can list names but not open anything inside.
- `x` without `r`: you can open `dir/known-name` but cannot list.

## Octal

Each set is a 3-bit number: r=4, w=2, x=1. `rwxr-x---` = 7 5 0 = `750`.

```bash run
to_rwx() {   # convert an octal mode like 750 into rwxr-x---
  local mode=$((8#$1)) out="" shift bits
  for shift in 6 3 0; do
    bits=$(( (mode >> shift) & 7 ))
    out+=$([[ $((bits & 4)) -ne 0 ]] && echo r || echo -)
    out+=$([[ $((bits & 2)) -ne 0 ]] && echo w || echo -)
    out+=$([[ $((bits & 1)) -ne 0 ]] && echo x || echo -)
  done
  echo "$1 -> $out"
}
for m in 755 644 600 750 777 400; do to_rwx "$m"; done
```

`8#750` is bash's syntax for "750 in base 8". `$(( ... ))` does integer arithmetic including bit operations.

## chmod and chown

```bash
chmod 755 deploy.sh            # absolute, octal
chmod u+x deploy.sh            # symbolic: add x for the user
chmod go-w file                # remove w for group and other
chmod u=rw,go=r file           # set exactly: 644
chmod -R g+rX shared/          # capital X: x only on dirs (and files already executable for someone)
chown deploy:web app.sh        # owner and group (usually needs root)
chgrp web app.sh
stat -c '%a %U:%G %n' file     # GNU: octal, owner:group, name   (macOS: stat -f '%Lp %Su:%Sg %N')
```

> Git Bash note: on NTFS, `chmod` cannot really change bits; Git Bash fakes `x` from the file's shebang/extension. The
> arithmetic below is exactly what the kernel does on Linux and macOS.

## umask: what new files get

Programs ask for a mode when they create a file (normally `666` for files, `777` for directories). The kernel removes
the bits set in the process's **umask**: `final = requested & ~umask`. It is a mask, not a subtraction.

```bash run
umask_result() {   # $1 = umask (octal), prints what files and dirs get
  printf 'umask %s -> file %03o, dir %03o\n' "$1" $(( 0666 & ~8#$1 )) $(( 0777 & ~8#$1 ))
}
umask_result 022     # common default
umask_result 002     # shared-group workflows
umask_result 077     # private: only the owner
umask_result 027
umask_result 033     # why "subtract" is wrong: 666-033 would be 633, the mask gives 644
```

The real shell builtin: `umask` prints it, `umask 027` sets it for this shell and its children, `umask -S` prints
symbolic `u=rwx,g=rx,o=`. Put it at the top of scripts that create secrets, or use `install -m 600`.

```bash run
( umask 077; touch secret.txt; stat -c '%a' secret.txt )
```

## Special bits (the fourth octal digit)

| Bit | Octal | On files | On directories |
|---|---|---|---|
| setuid | 4000 | run as the file's **owner** (`/usr/bin/passwd`), shown as `s` in user x | ignored on Linux |
| setgid | 2000 | run as the file's group | new files inherit the directory's **group** (team folders) |
| sticky | 1000 | ignored | only the owner can delete their files (`/tmp` is `1777`, shown `drwxrwxrwt`) |

Linux ignores setuid on scripts (`#!`) for security; only binaries honour it. Use `sudo` rules instead.

## Exercise

Write `mode_of` that takes a 9-character permission string like `rwxr-x---` and prints its octal mode (`750`).
Test it on the three strings given.

```bash exercise id=mode
mode_of() {
  # TODO: walk the 9 characters; r=4 w=2 x=1 per triplet
  :
}
mode_of rwxr-x---
mode_of rw-r--r--
mode_of rwx------
```

```text expect id=mode
750
644
700
```

```bash solution id=mode
mode_of() {
  local s=$1 out="" i j c d
  for i in 0 3 6; do
    d=0
    for j in 0 1 2; do
      c=${s:i+j:1}
      case $c in r) ((d+=4));; w) ((d+=2));; x) ((d+=1));; esac
    done
    out+=$d
  done
  echo "$out"
}
mode_of rwxr-x---
mode_of rw-r--r--
mode_of rwx------
```

## Interview check

**Q: What does `x` mean on a directory?**
> Permission to traverse it: to `cd` into it and to access entries by name. Without `x`, even a readable file inside cannot be opened. `r` on a directory only lets you list names.

**Q: Can you delete a file you have no write permission on?**
> Yes, if you have write and execute on the containing directory. Deletion modifies the directory, not the file. The sticky bit (as on `/tmp`) restricts this to the file's owner.

**Q: With umask 027, what mode does a new file and a new directory get?**
> Files: `666 & ~027` = `640`. Directories: `777 & ~027` = `750`. It is a bitwise mask, so umask 033 on a file gives 644, not 633.

**Q: What is setgid on a directory for?**
> Files created inside inherit the directory's group instead of the creator's primary group. Combined with umask 002 it makes shared team directories work.

**Q: Why doesn't setuid work on shell scripts?**
> Linux ignores it for interpreted scripts because of race conditions between the kernel opening the script and the interpreter reading it, and because the environment (PATH, IFS) can be controlled by the caller. Use `sudo` with a specific rule, or a small compiled wrapper.
