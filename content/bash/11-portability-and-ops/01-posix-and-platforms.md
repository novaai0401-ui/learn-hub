---
title: POSIX sh vs bash, macOS and Git Bash
description: What is and isn't POSIX, dash as /bin/sh, the bashisms that break, macOS's bash 3.2 and BSD tools (sed -i, date, readlink, grep -P), Git Bash path conversion and CRLF, and writing scripts that run everywhere.
minutes: 15
objectives:
  - Recognise bashisms and their POSIX equivalents
  - Know the GNU vs BSD tool differences that break CI on macOS
  - Handle Git Bash specifics (paths, CRLF, chmod)
---

## Explain it like I'm 10

Not every computer runs the same shell or the same tools. A script that works on your Linux laptop might break on a Mac, on Windows Git Bash, or where /bin/sh is a smaller shell. Portability means writing scripts that work everywhere you need.

Think of sharing a recipe with friends abroad. Some kitchens have different ovens and measuring cups. If your recipe says "use my special mixer", it fails in their kitchen. POSIX is the common set of tools everyone is promised to have.

Tiny example: [[ $a == b ]] works in bash but not in dash, which is /bin/sh on Ubuntu. sed -i works one way on Linux and needs an extra argument on Mac. Windows files may end lines with an extra hidden character that breaks scripts.

Words to know:
- **POSIX**: a standard describing a common shell and tools.
- **dash**: a small, fast shell often used as /bin/sh.
- **Bashism**: a feature only bash has.
- **GNU vs BSD tools**: Linux and Mac versions of commands that behave differently.
- **Git Bash**: bash for Windows, which converts paths.
- **CRLF**: the Windows line ending, carriage return plus line feed.

## Which shell is /bin/sh?

| System | `/bin/sh` | `bash` |
|---|---|---|
| Debian / Ubuntu | **dash** (small, fast, strict POSIX) | 5.x |
| RHEL / Fedora | bash in POSIX mode | 5.x |
| Alpine (containers) | **busybox ash** | not installed by default |
| macOS | bash 3.2 in POSIX mode (zsh is the login shell since 10.15) | **3.2** (GPLv2-era); Homebrew gives 5.x |
| Git for Windows | bash | 5.2 |

So a `#!/bin/sh` script with `[[` works on your Mac and fails in a Debian Docker image with
`[[: not found`. Decide: either write POSIX sh, or say `#!/usr/bin/env bash` and use bash freely.

## Bashisms and POSIX equivalents

| Bash | POSIX sh |
|---|---|
| `[[ $a == b* ]]` | `case $a in b*) ...;; esac` |
| `[[ $s =~ re ]]` | `printf '%s\n' "$s" \| grep -Eq 're'` |
| `arr=(a b)`, `${arr[@]}` | `set -- a b` and `"$@"` (one array only) |
| `declare -A` | none (use awk or files) |
| `$(( i++ ))` | `i=$((i + 1))` |
| `function f { }` | `f() { }` |
| `local x` | not POSIX (but dash/ash support it) |
| `source file` | `. file` |
| `echo -e`, `echo -n` | `printf` |
| `&> file` | `> file 2>&1` |
| `<<< "$s"` | `printf '%s\n' "$s" \|` |
| `<(cmd)` | temp file or named pipe (`mkfifo`) |
| `${var,,}`, `${var//a/b}`, `${var:1:2}` | `tr`, `sed`, `cut`/`expr` |
| `{1..5}` | `seq 1 5` (not POSIX either) or a while loop |
| `read -a`, `read -d`, `mapfile` | `while IFS= read -r` |
| `$RANDOM`, `$SECONDS`, `pipefail` | not POSIX (`set -o pipefail` was added in POSIX.1-2024; dash implemented it in April 2024, first released in 0.5.13; test with `(set -o pipefail) 2>/dev/null`) |

```bash run
cat > portable.sh <<'EOF'
#!/bin/sh
# POSIX only: works in dash, ash, bash --posix, zsh in sh mode.
is_int() { case $1 in ''|*[!0-9]*) return 1 ;; esac; }
lower() { printf '%s\n' "$1" | tr '[:upper:]' '[:lower:]'; }
count=0
for x in 10 abc 7; do
  if is_int "$x"; then count=$((count + 1)); fi
done
printf 'ints=%s lower=%s\n' "$count" "$(lower HeLLo)"
set -- "a b" c
printf 'args=%s first=[%s]\n' "$#" "$1"
EOF
sh portable.sh
bash --posix portable.sh
```

Test with the strictest shell: `dash -n script.sh` / `checkbashisms` / `shellcheck -s sh`.

## GNU vs BSD tools (macOS CI breakage)

| Task | GNU (Linux) | BSD (macOS) |
|---|---|---|
| in-place sed | `sed -i 's/a/b/' f` | `sed -i '' 's/a/b/' f` (portable: `sed -i.bak`) |
| date arithmetic | `date -d '1 day ago' +%F` | `date -v-1d +%F` |
| epoch to date | `date -d @1700000000` | `date -r 1700000000` |
| canonical path | `readlink -f p` / `realpath` | `realpath` (macOS 13+) or `cd "$(dirname p)" && pwd -P` |
| file size | `stat -c %s f` | `stat -f %z f` (portable: `wc -c < f`) |
| perl regex | `grep -P` | absent (use `grep -E` or perl) |
| `xargs` empty input | runs once unless `-r` | doesn't run |
| `sort -V`, `head -n -3` | yes | `sort -V` yes (recent); `head -n -3` no |
| `find -printf` | yes | no |

Fixes: install GNU tools on macOS (`brew install coreutils gnu-sed` gives `gsed`, `gdate`), or stick to the POSIX
subset, or detect: `if sed --version >/dev/null 2>&1; then GNU; else BSD; fi`.

```bash run
file_size() { wc -c < "$1" | tr -d ' '; }    # portable: BSD wc pads with spaces
printf 'hello' > h.txt; echo "size: $(file_size h.txt)"
if sed --version >/dev/null 2>&1; then echo "this sed is GNU"; else echo "this sed is BSD"; fi
abs_dir() { (cd -- "$1" && pwd -P); }        # portable "realpath" for directories
mkdir -p a/b; [[ $(abs_dir a/b) == */a/b ]] && echo "abs_dir works"
```

## Git Bash on Windows

- It is MSYS2 bash: Windows drives appear as `/c/...`. `cygpath -w /c/Users` converts to `C:\Users`, `cygpath -u`
  back.
- **Path conversion**: arguments that look like paths are auto-converted when calling Windows programs:
  `docker run -v /data:/data` may become `C:/Program Files/Git/data`. Disable with `MSYS_NO_PATHCONV=1` or write
  `//data`.
- **CRLF**: a script saved with Windows line endings fails with `$'\r': command not found` or `bad interpreter`.
  Use `.gitattributes`: `*.sh text eol=lf`.
- `chmod` has little effect on NTFS; Git tracks the executable bit separately: `git update-index --chmod=+x x.sh`.
- No real `fork()`: process creation is emulated and slow, so loops calling external commands are much slower than
  on Linux; prefer builtins.
- Signals, `ps`, `/proc`, symlinks (need Developer Mode) are emulated or limited.

## Exercise

Rewrite this bash-only function as POSIX sh (no `[[`, no `${x,,}`, no arrays, no `==`) and run it with `sh`. It must
print the same output as the bash version.

```bash exercise id=posix
cat > check.sh <<'EOF'
#!/bin/sh
# TODO: POSIX version of:
# check() { local e=${1,,}; [[ $e == prod* ]] && echo "$1: production" || echo "$1: other"; }
check() { :; }
check PROD-eu
check staging
check prod
EOF
sh check.sh
```

```text expect id=posix
PROD-eu: production
staging: other
prod: production
```

```bash solution id=posix
cat > check.sh <<'EOF'
#!/bin/sh
check() {
  e=$(printf '%s' "$1" | tr '[:upper:]' '[:lower:]')
  case $e in
    prod*) echo "$1: production" ;;
    *)     echo "$1: other" ;;
  esac
}
check PROD-eu
check staging
check prod
EOF
sh check.sh
```

## Interview check

**Q: What is the difference between sh and bash?**
> `sh` is the POSIX shell specification, implemented by dash, ash, bash in POSIX mode and others. Bash is a superset with arrays, `[[ ]]`, `(( ))`, process substitution, brace expansion, `local`, more parameter expansions. A `#!/bin/sh` script must avoid those because `/bin/sh` may be dash or busybox.

**Q: Why does my script work on my Mac but fail in the Docker image?**
> Typical causes: `#!/bin/sh` is dash (Debian) or ash (Alpine), so bashisms fail; or bash is missing in Alpine; or GNU vs BSD tool flags differ (`sed -i`, `date -d`). Use `#!/usr/bin/env bash` and install bash, or write POSIX.

**Q: What breaks with macOS's default bash 3.2?**
> No associative arrays, `mapfile`, `${var,,}`/`^^`, `;&`, `**` globstar, `wait -n`, negative array indices, `|&`, `&>>`, `declare -n`. Empty arrays under `set -u` error out.

**Q: How do you write a portable `sed -i`?**
> `sed -i.bak 's/a/b/' file && rm file.bak`, or write to a temp file and `mv`, or use `perl -pi -e`.

**Q: What is `$'\r': command not found`?**
> The script has CRLF line endings, so bash sees a carriage return at the end of each line. Convert to LF (`dos2unix`, `sed -i 's/\r$//'`) and enforce with `.gitattributes`.
