---
title: Script structure and best practice
description: A production script template - header, strict mode, constants, logging to stderr, die, usage, dependency checks, main "$@", mktemp and trap cleanup, flock locking, atomic writes, idempotency, security (eval, --, PATH, umask), and when to stop using bash.
minutes: 16
objectives:
  - Lay out a script so it is readable, testable and safe
  - Use temp files, locks and atomic writes correctly
  - Apply the security checklist for shell scripts
---

## Explain it like I'm 10

A production script should follow a familiar shape so anyone can read it, run it safely twice, and trust it to clean up after itself. This lesson gives a template and the habits behind it.

Think of a well-run school trip. There is a plan at the top, a clear list of rules, a register of who came, a clean-up at the end no matter what happens, and a lock so two buses do not leave for the same trip at once.

Tiny example: a backup script that starts with strict mode, prints logs to the error channel, checks that tar exists, makes a temp file with mktemp, removes it with a trap, writes the result to a new file and then renames it so readers never see half a file.

Words to know:
- **Template**: a standard skeleton to start every script from.
- **die / usage**: helpers that print an error or help text and stop.
- **mktemp**: makes a unique temp file safely.
- **flock**: a lock so only one copy runs at a time.
- **Atomic write**: write to a temp file, then rename, so readers see all or nothing.
- **Idempotent**: safe to run twice with the same result.

## The template

```bash
#!/usr/bin/env bash
# deploy.sh - deploy SERVICE to ENV. See usage().
set -Eeuo pipefail
shopt -s inherit_errexit nullglob 2>/dev/null || true

readonly SCRIPT_NAME=${0##*/}
readonly SCRIPT_DIR=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)

log()  { printf '%s %s\n' "[$SCRIPT_NAME]" "$*" >&2; }
die()  { log "ERROR: $*"; exit 1; }
usage() { cat <<EOF
Usage: $SCRIPT_NAME [-n] -e ENV SERVICE
  -e ENV   target environment (dev|staging|prod)
  -n       dry run
EOF
}

need() { command -v "$1" >/dev/null || die "missing dependency: $1"; }

cleanup() { [[ -n ${tmpdir:-} ]] && rm -rf -- "$tmpdir"; }
trap cleanup EXIT

main() {
  local env="" dry_run=0 opt
  while getopts ':ne:h' opt; do
    case $opt in
      e) env=$OPTARG ;; n) dry_run=1 ;; h) usage; exit 0 ;;
      *) usage >&2; exit 2 ;;
    esac
  done
  shift $((OPTIND - 1))
  [[ $env =~ ^(dev|staging|prod)$ ]] || { usage >&2; exit 2; }
  (( $# == 1 )) || { usage >&2; exit 2; }
  need kubectl; need jq

  tmpdir=$(mktemp -d)
  log "deploying $1 to $env (dry_run=$dry_run)"
  # ... real work in small functions ...
}

main "$@"
```

Why each piece:
- `main "$@"` at the bottom: the whole file is parsed before anything runs (editing a running script can otherwise
  change what executes), functions can be defined in any order, and tests can `source` the file without running it if
  you guard with `[[ ${BASH_SOURCE[0]} == "$0" ]] && main "$@"`.
- Logs to **stderr**, data to stdout.
- `SCRIPT_DIR` lets the script find its own files regardless of the caller's cwd.
- Validate inputs early with allowlists (`^(dev|staging|prod)$`).

## Temp files, locks and atomic writes

```bash run
cat > safe.sh <<'EOF'
set -euo pipefail
tmp=$(mktemp)                       # unique, mode 600; never "/tmp/myscript.$$"
trap 'rm -f -- "$tmp"' EXIT
printf 'version=2\n' > "$tmp"
mv -- "$tmp" config.txt              # atomic replace within one filesystem
echo "config: $(cat config.txt)"
EOF
bash safe.sh
[[ -z $(find . -maxdepth 1 -name 'tmp.*') ]] && echo "no temp files left in cwd"
```

Create the temp file in the **same directory** as the target (`mktemp config.txt.XXXXXX`) so `mv` stays on one
filesystem and is a true atomic `rename()`.

Locking so two cron runs don't overlap (Linux `flock`, util-linux):

```bash
exec 9> /var/lock/backup.lock
flock -n 9 || { echo "another run is in progress" >&2; exit 0; }
# ... critical section; the lock is released when the process exits
```

A portable fallback is `mkdir lockdir` (atomic: fails if it exists) plus a trap that removes it:

```bash run
lock() { mkdir -- "$1.lock" 2>/dev/null; }
unlock() { rmdir -- "$1.lock"; }
lock job && echo "first: got the lock"
lock job || echo "second: lock busy, skipping"
unlock job
lock job && echo "third: got it after release"
```

## Idempotency

Scripts get re-run (retries, CI re-runs, cron overlaps). Make each step safe to repeat:

| Instead of | Use |
|---|---|
| `mkdir dir` | `mkdir -p dir` |
| `ln -s a b` | `ln -sfn a b` |
| `echo line >> file` | `grep -qxF line file \|\| echo line >> file` |
| `useradd x` | `id x >/dev/null 2>&1 \|\| useradd x` |
| `kubectl create` | `kubectl apply` |

```bash run
add_line() { grep -qxF -- "$1" "$2" 2>/dev/null || printf '%s\n' "$1" >> "$2"; }
for run in 1 2 3; do add_line 'export PATH="$HOME/bin:$PATH"' profile.txt; done
echo "lines after 3 runs: $(wc -l < profile.txt)"
```

## Security checklist

- **Quote everything**; pass `--` before user-controlled operands.
- **Never `eval` input**; build commands as arrays.
- Validate input with allowlists; reject path traversal (`*..*`) when building paths.
- Set `PATH` explicitly in privileged scripts and cron jobs (`PATH=/usr/sbin:/usr/bin:/sbin:/bin`); use absolute
  paths for sudo rules.
- `umask 077` before creating secrets; `mktemp`, not predictable names in `/tmp` (symlink attacks).
- Secrets from files or env, never on command lines (visible in `ps` and shell history); keep `set -x` off around
  them.
- Don't parse untrusted data with `source`; parse it (`while IFS='=' read -r k v`).

## When not to use bash

Switch to Python/Go when you need: data structures beyond flat arrays, JSON/YAML manipulation beyond a `jq` call,
real error handling and retries across many steps, concurrency with shared state, unit tests of logic, Windows
support, or the script passes ~200 lines. Bash is excellent glue: orchestrating other programs.

## Exercise

Write `ensure_kv FILE KEY VALUE` that makes FILE contain exactly one `KEY=VALUE` line: replace an existing `KEY=...`
line, or append if missing, writing atomically via a temp file in the same directory. Run it so the final file
matches.

```bash exercise id=ensure
printf 'host=a\nport=80\n' > app.conf
ensure_kv() {
  # TODO
  :
}
ensure_kv app.conf port 8080
ensure_kv app.conf debug false
ensure_kv app.conf debug false
cat app.conf
```

```text expect id=ensure
host=a
port=8080
debug=false
```

```bash solution id=ensure
printf 'host=a\nport=80\n' > app.conf
ensure_kv() {
  local file=$1 key=$2 val=$3 tmp
  tmp=$(mktemp "$file.XXXXXX")
  awk -v k="$key" -v v="$val" -F= '
    $1 == k { if (!done) print k "=" v; done = 1; next }
    { print }
    END { if (!done) print k "=" v }' "$file" > "$tmp"
  mv -- "$tmp" "$file"
}
ensure_kv app.conf port 8080
ensure_kv app.conf debug false
ensure_kv app.conf debug false
cat app.conf
```

## Interview check

**Q: Why put everything in functions and call `main "$@"` at the end?**
> The file is fully parsed before anything executes, so a half-downloaded or edited-while-running script can't execute partial code; functions are readable and testable; locals stay local; the script can be sourced by tests without running.

**Q: How do you create temp files safely?**
> `mktemp` / `mktemp -d` (unique, 0600), plus `trap 'rm -rf -- "$tmp"' EXIT` immediately after. Never `/tmp/name.$$`: predictable names allow symlink attacks and collide between runs.

**Q: How do you stop two instances running at once?**
> `flock -n` on a lock file descriptor (`exec 9>lock; flock -n 9 || exit`), which the kernel releases automatically when the process dies, or an atomic `mkdir` lock with a cleanup trap (stale locks need handling).

**Q: How do you update a config file safely?**
> Write the new content to a temp file in the same directory, `fsync` if it matters, then `mv` over the original: rename is atomic, so readers see either the old or the new file.

**Q: What makes a script idempotent?**
> Each step checks or converges state instead of assuming it: `mkdir -p`, `ln -sfn`, append-if-missing, `apply` instead of `create`, and "already done" checks. Re-running produces the same result without errors.
