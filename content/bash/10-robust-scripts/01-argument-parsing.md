---
title: Argument parsing with getopts and long options
description: getopts option strings, OPTARG and OPTIND, silent error mode, shift, the -- convention, a manual while/case loop for long options, and why GNU getopt(1) is not portable.
minutes: 15
objectives:
  - Parse short options with getopts, including required arguments and errors
  - Parse long options with a while/case loop
  - Follow CLI conventions (--, usage, exit code 2)
---

## Explain it like I'm 10

Most scripts accept options, like -v for "verbose" or -o out.txt for "write output here". Argument parsing is reading those options in a reliable way.

Think of ordering at a café. "Large, extra milk, to go: latte." The barista first handles the little choices, then the drink name at the end. getopts is a trained barista for short choices like -v; for long ones like --verbose you write your own simple checklist.

Tiny example: myscript -v -o out.txt input.txt. getopts sees -v (set verbose), then -o with the value out.txt. Then shift removes the handled options, leaving input.txt as $1. A bare -- means "no more options after this".

Words to know:
- **Option / flag**: a setting like -v that changes behaviour.
- **getopts**: a builtin that reads short options one at a time.
- **OPTARG**: the value given with an option, like out.txt.
- **OPTIND**: the position of the next argument to read.
- **shift**: drops the first arguments so the rest move up.
- **--**: marks the end of options.
- **getopt(1)**: a separate program for long options that differs between systems.

## getopts

`getopts OPTSTRING VAR` is a POSIX builtin. Each call handles one option and returns 1 when options end.

- Letters in OPTSTRING are valid options; a letter followed by `:` takes an argument (in `OPTARG`).
- A **leading `:`** turns on silent mode: you handle errors yourself (`VAR` is `?` for unknown options, `:` for a
  missing argument, and `OPTARG` holds the offending letter).
- `OPTIND` is the index of the next argument to process; `shift $((OPTIND - 1))` leaves the operands in `"$@"`.

```bash run
cat > deploy.sh <<'EOF'
usage() { echo "usage: deploy.sh [-v] [-n] -e ENV [-r REPLICAS] SERVICE..." >&2; exit 2; }
verbose=0 dry_run=0 env="" replicas=1
while getopts ':vne:r:h' opt; do
  case $opt in
    v) verbose=1 ;;
    n) dry_run=1 ;;
    e) env=$OPTARG ;;
    r) [[ $OPTARG =~ ^[0-9]+$ ]] || { echo "-r needs a number" >&2; exit 2; }; replicas=$OPTARG ;;
    h) usage ;;
    :) echo "option -$OPTARG needs an argument" >&2; exit 2 ;;
    \?) echo "unknown option -$OPTARG" >&2; exit 2 ;;
  esac
done
shift $((OPTIND - 1))
[[ -n $env ]] || { echo "-e ENV is required" >&2; exit 2; }
(( $# > 0 )) || usage
echo "env=$env replicas=$replicas verbose=$verbose dry_run=$dry_run services=$*"
EOF
bash deploy.sh -v -e prod -r 3 api web
bash deploy.sh -vn -eprod api          # bundled flags and attached argument both work
bash deploy.sh -e staging -- -weird-name   # -- ends options
bash deploy.sh -x api 2>&1; echo "rc=$?"
bash deploy.sh -e 2>&1; echo "rc=$?"
bash deploy.sh -e dev 2>&1; echo "rc=$?"
```

getopts limitations: short options only, options must come before operands (it stops at the first non-option), no
optional arguments.

## Long options: a while/case loop

```bash run
parse() {
  local verbose=0 output="" files=()
  while (( $# )); do
    case $1 in
      -v|--verbose) verbose=1 ;;
      -o|--output)  [[ -n ${2:-} ]] || { echo "error: $1 needs a value" >&2; return 2; }; output=$2; shift ;;
      --output=*)   output=${1#*=} ;;
      -h|--help)    echo "usage: tool [-v] [-o FILE] FILES..."; return 0 ;;
      --)           shift; files+=("$@"); break ;;
      -*)           echo "error: unknown option $1" >&2; return 2 ;;
      *)            files+=("$1") ;;
    esac
    shift
  done
  echo "verbose=$verbose output=${output:-<stdout>} files=${files[*]}"
}
parse --verbose --output=out.txt a.txt b.txt
parse a.txt -o report.csv c.txt          # options can be interleaved with operands
parse -- --not-an-option
parse --bogus 2>&1; echo "rc=$?"
```

This is what most production scripts use. Validate after the loop (required options, mutually exclusive ones).

## GNU getopt(1)

The external `getopt` (not `getopts`) from util-linux supports long options and reordering:
`eval set -- "$(getopt -o vo: --long verbose,output: -- "$@")"`. macOS ships an old BSD `getopt` that cannot do this
and mangles arguments with spaces, so avoid it in portable scripts.

## Conventions

- `-h/--help` prints usage to stdout and exits 0; usage errors print to stderr and exit **2**.
- `--` ends options. Pass it on too: `rm -- "$file"`, `grep -- "$pattern"`.
- Environment variables as defaults, flags override: `env=${DEPLOY_ENV:-dev}` before parsing.
- Print what you will do in `--dry-run` mode, then do nothing destructive.

## Exercise

Write `backup.sh` that accepts `-d DIR` (required), `-k KEEP` (default 7, must be a number) and `-q` (quiet), using
getopts in silent mode, and prints `dir=DIR keep=K quiet=Q`. Unknown options print `bad option: -X` to stderr and
exit 2. Run the four cases shown.

```bash exercise id=getopts
cat > backup.sh <<'EOF'
# TODO
EOF
bash backup.sh -d /data
bash backup.sh -q -k 30 -d /srv
bash backup.sh -z 2>&1; echo "rc=$?"
bash backup.sh -k 2>&1; echo "rc=$?"
```

```text expect id=getopts
dir=/data keep=7 quiet=0
dir=/srv keep=30 quiet=1
bad option: -z
rc=2
-k needs a value
rc=2
```

```bash solution id=getopts
cat > backup.sh <<'EOF'
dir="" keep=7 quiet=0
while getopts ':d:k:q' opt; do
  case $opt in
    d) dir=$OPTARG ;;
    k) [[ $OPTARG =~ ^[0-9]+$ ]] || { echo "-k must be a number" >&2; exit 2; }; keep=$OPTARG ;;
    q) quiet=1 ;;
    :) echo "-$OPTARG needs a value" >&2; exit 2 ;;
    \?) echo "bad option: -$OPTARG" >&2; exit 2 ;;
  esac
done
shift $((OPTIND - 1))
[[ -n $dir ]] || { echo "-d DIR is required" >&2; exit 2; }
echo "dir=$dir keep=$keep quiet=$quiet"
EOF
bash backup.sh -d /data
bash backup.sh -q -k 30 -d /srv
bash backup.sh -z 2>&1; echo "rc=$?"
bash backup.sh -k 2>&1; echo "rc=$?"
```

## Interview check

**Q: What does the leading colon in `getopts ':ab:'` do?**
> Silent error reporting: getopts doesn't print its own messages. An unknown option sets the variable to `?` and a missing argument sets it to `:`, with the letter in `OPTARG`, so you print your own errors.

**Q: Why `shift $((OPTIND - 1))` after the loop?**
> `OPTIND` points at the first unprocessed argument. Shifting removes the parsed options so `"$@"` holds only the operands.

**Q: Can getopts parse `--verbose`?**
> No, only single-letter options. Use a `while (( $# )); case $1 in` loop for long options, or GNU getopt(1) on Linux only.

**Q: What is `--` for?**
> It marks the end of options, so following arguments starting with `-` are treated as operands. Important when passing user data to commands (`rm -- "$f"`).

**Q: What exit code should usage errors return?**
> 2 by convention (like most coreutils and bash builtins), distinct from 1 for runtime failures. `--help` returns 0.
