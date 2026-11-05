---
title: Backups, archives and rotation
description: tar create/list/extract with compression, excluding files, verifying archives, timestamped names, keeping the last N, atomic publish of a backup, checksums, and the restore test that makes it a backup.
minutes: 15
objectives:
  - Create, list and extract tar archives correctly
  - Implement retention (keep last N) safely
  - Make backups atomic, verified and restorable
---

## Explain it like I'm 10

A backup is a saved copy of your data that you can restore if something goes wrong. This lesson covers making archives, giving them clear names, keeping only the latest few, and checking they really work.

Think of photographing your Lego castle each evening and keeping the photos in a box. You label each one with the date, keep the last seven, and throw older ones away. But a photo only counts if you have once tried rebuilding the castle from it.

Tiny example: tar -czf backup-2026-11-05.tar.gz data/ makes a compressed archive. tar -tzf lists what is inside. Keeping the last 7 means sorting names by date and deleting the rest.

Words to know:
- **Archive**: one file holding many files.
- **tar**: the classic tool to create and unpack archives.
- **Compression**: making files smaller, like gzip (.gz).
- **Rotation**: keeping only the newest N backups.
- **Checksum**: a short fingerprint used to check a file did not change.
- **Atomic publish**: making a finished backup visible only once complete.
- **Restore test**: actually recovering data to prove the backup works.

## tar in one table

| Command | |
|---|---|
| `tar -czf out.tgz dir/` | create, gzip (`-j` bzip2, `-J` xz, `--zstd`) |
| `tar -tzf out.tgz` | list |
| `tar -xzf out.tgz -C dest/` | extract into dest |
| `tar -czf out.tgz -C /srv app` | store paths relative to /srv (no leading `/srv`) |
| `--exclude='*.log' --exclude=node_modules` | skip files |
| `tar -cf - dir \| ssh host 'tar -xf - -C /dst'` | stream copy |

```bash run
mkdir -p site/{html,logs,cache} && printf 'hi\n' > site/html/index.html && printf 'x\n' > site/logs/a.log && printf 'c\n' > site/cache/c
tar -czf site.tgz --exclude='site/logs' --exclude='site/cache' site
tar -tzf site.tgz | LC_ALL=C sort
mkdir restore && tar -xzf site.tgz -C restore
diff -r site/html restore/site/html && echo "restored html matches the source"
gzip -t site.tgz && echo "gzip integrity ok"
```

## Naming and rotation

Name backups so that **lexical order = chronological order**: `app-2024-05-01T0300.tgz` (`date +%Y-%m-%dT%H%M`, UTC
via `date -u`). Then "the newest N" is just the last N in sorted order.

```bash run
mkdir -p backups
for d in 01 02 03 04 05 06 07 08 09 10; do touch "backups/app-2024-05-${d}.tgz"; done
touch backups/notes.txt                      # unrelated file: must survive
keep=3
mapfile -t all < <(find backups -maxdepth 1 -name 'app-*.tgz' | LC_ALL=C sort)
if (( ${#all[@]} > keep )); then
  rm -f -- "${all[@]:0:${#all[@]}-keep}"     # everything except the last 3
fi
ls backups | LC_ALL=C sort
```

A one-liner you'll see often is `ls -1t | tail -n +4 | xargs rm`: it breaks on spaces, depends on mtimes (which
`cp`/`rsync` may reset) and with an empty list runs `rm` with no arguments. The sorted-array version above is
explicit and safe. Retention by age: `find backups -name 'app-*.tgz' -mtime +14 -delete`.

## Making it a real backup

```bash
#!/usr/bin/env bash
set -Eeuo pipefail
src=/srv/app/data dest=/backups keep=14
stamp=$(date -u +%Y-%m-%dT%H%M)
exec 9>"$dest/.lock"; flock -n 9 || { echo "backup already running" >&2; exit 0; }
tmp=$(mktemp "$dest/.partial.XXXXXX")
trap 'rm -f -- "$tmp"' EXIT

# consistent source: dump the DB instead of copying live files
pg_dump --format=custom "$DB_URL" > "$tmp"           # or: tar -C "$src" -czf "$tmp" .
sha256sum "$tmp" | sed "s#$tmp#app-$stamp.dump#" > "$dest/app-$stamp.dump.sha256"
mv -- "$tmp" "$dest/app-$stamp.dump"                 # atomic publish: no half-written "latest"
# retention, off-site copy, and a test restore
find "$dest" -name 'app-*.dump' -mtime +"$keep" -delete
rclone copy "$dest/app-$stamp.dump" remote:backups/  # or aws s3 cp, restic, borg
```

The 3-2-1 rule: 3 copies, 2 different media, 1 off-site. And an untested backup is a hope, not a backup: schedule an
automatic restore into a scratch environment and check row counts or checksums.

```bash run
printf 'important data\n' > db.dump
sha256sum db.dump > db.dump.sha256
sha256sum -c db.dump.sha256
printf 'corrupted\n' > db.dump
sha256sum -c db.dump.sha256 2>/dev/null || echo "checksum mismatch detected"
```

## Exercise

Implement `rotate DIR PREFIX KEEP` that deletes all but the newest KEEP files named `PREFIX*.tgz` (lexical order is
chronological), leaves other files alone, handles names with spaces, and prints what remains sorted.

```bash exercise id=rotate
mkdir -p b
for d in 2024-01-01 2024-01-02 2024-01-03 2024-01-04; do touch "b/db $d.tgz"; done
touch b/web-2024-01-01.tgz
rotate() {
  # TODO
  :
}
rotate b "db " 2
ls b | LC_ALL=C sort
```

```text expect id=rotate
db 2024-01-03.tgz
db 2024-01-04.tgz
web-2024-01-01.tgz
```

```bash solution id=rotate
mkdir -p b
for d in 2024-01-01 2024-01-02 2024-01-03 2024-01-04; do touch "b/db $d.tgz"; done
touch b/web-2024-01-01.tgz
rotate() {
  local dir=$1 prefix=$2 keep=$3 files=()
  shopt -s nullglob
  files=("$dir/$prefix"*.tgz)          # globs are already sorted
  shopt -u nullglob
  local n=${#files[@]}
  (( n > keep )) && rm -f -- "${files[@]:0:n-keep}"
  return 0
}
rotate b "db " 2
ls b | LC_ALL=C sort
```

Glob results are sorted by the current locale's collation; for names that are pure ASCII digits and dashes that order
is chronological. Set `LC_ALL=C` in the script to make it independent of locale.

## Interview check

**Q: How do you keep only the last N backups?**
> Use sortable timestamped names, list them sorted (glob or `find | sort`), and delete all but the last N with an array slice; or by age with `find -mtime +N -delete`. Avoid parsing `ls -t`.

**Q: How do you avoid a half-written backup being treated as the latest?**
> Write to a temp name in the destination directory, verify it, then `mv` it to the final name (atomic rename). Clean up the temp file with a trap.

**Q: Why not just `tar` the database's data directory?**
> The files change while you copy them, so the archive is inconsistent. Use the database's dump tool or a snapshot (LVM/ZFS/EBS, `pg_basebackup`), or stop writes.

**Q: What does `tar -C` do and why use it?**
> Changes directory before adding or extracting, so archives store relative paths (`app/...` instead of `/srv/app/...`) and extract where you choose.

**Q: How do you know a backup works?**
> Checksums detect corruption, but only a restore proves it. Automate periodic restores to a scratch environment and validate the data; monitor backup age and size.
