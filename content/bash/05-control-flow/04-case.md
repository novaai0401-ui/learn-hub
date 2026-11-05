---
title: case statements
description: case with glob patterns and alternatives, fall-through with ;& and ;;&, matching options and file types, and case as the portable substitute for [[ == ]].
minutes: 10
objectives:
  - Write case statements with alternatives, character classes and a default
  - Use ;& and ;;& when you need fall-through
  - Use case for portable pattern matching
---

## Explain it like I'm 10

A case statement compares one value against several patterns and runs the block for the first one that matches. It is a tidy way to replace a long chain of "if this, else if that".

Think of a sorting machine at the post office. A letter comes in and the machine checks the label: "starts with London? box 1. Paris or Rome? box 2. Anything else? box 3." It stops at the first box that fits.

Tiny example: case $answer in y|yes) echo ok ;; n|no) echo bye ;; *) echo what? ;; esac. If answer is yes, it prints ok.

The patterns are file-style patterns, not regular expressions. Newer bash can also "fall through" to the next block on purpose.

Words to know:
- **case / esac**: the start and end of a case statement.
- **Pattern**: a glob like *.txt or y|yes that the value is checked against.
- **;;**: end of a block; stop checking.
- **;& and ;;&**: fall into the next block, or keep testing further patterns.
- **\***: a catch-all pattern that matches anything.
- **Portable**: works in plain POSIX sh, not only bash.

## Syntax

```bash
case WORD in
  pattern1|pattern2) commands ;;
  pattern3)          commands ;;
  *)                 default ;;
esac
```

`WORD` is expanded (no splitting, no globbing), then compared against each **glob pattern** in order. The first match
runs and `;;` ends the case. Patterns are globs: `*`, `?`, `[...]`, and extglob forms if enabled.

```bash run
kind() {
  case $1 in
    *.tar.gz|*.tgz) echo "$1: gzip tarball" ;;
    *.zip)          echo "$1: zip" ;;
    *.[ch])         echo "$1: C source" ;;
    [Mm]akefile)    echo "$1: makefile" ;;
    "")             echo "(empty)" ;;
    *)              echo "$1: unknown" ;;
  esac
}
for f in a.tgz b.zip main.c Makefile notes.txt ""; do kind "$f"; done
```

## Typical uses

```bash run
answer() {
  case ${1,,} in
    y|yes) echo yes ;;
    n|no)  echo no ;;
    *)     echo "please answer yes or no" ;;
  esac
}
answer YES; answer n; answer maybe

# A subcommand dispatcher, the shape of most CLI wrappers:
main() {
  local cmd=${1:-help}; shift || true
  case $cmd in
    start|stop) echo "service $cmd $*" ;;
    deploy)     echo "deploying to ${1:?env required}" ;;
    help|-h|--help) echo "usage: app {start|stop|deploy ENV}" ;;
    *) echo "unknown command: $cmd" >&2; return 2 ;;
  esac
}
main start --fast; main deploy prod; main; main frobnicate 2>/dev/null; echo "status $?"
```

## Fall-through (bash 4)

- `;;` stop.
- `;&` run the **next** clause's commands without testing its pattern.
- `;;&` keep **testing** the following patterns.

```bash run
tags() {
  case $1 in
    *admin*) printf 'admin ' ;;&
    *dev*)   printf 'dev ' ;;&
    *)       printf 'user\n' ;;
  esac
}
tags admin-dev; tags dev; tags guest
```

## case is portable

`[[ $x == foo* ]]` is bash-only. In POSIX sh, pattern matching is done with `case`:

```bash
is_number() { case $1 in ''|*[!0-9]*) return 1 ;; *) return 0 ;; esac; }
```

## Exercise

Write `http_class` that prints `success`, `redirect`, `client error`, `server error` or `invalid` for an HTTP status
code using a single `case` with character-class patterns.

```bash exercise id=http
http_class() {
  # TODO
  :
}
for c in 200 204 301 404 418 500 503 99 abc; do echo "$c $(http_class "$c")"; done
```

```text expect id=http
200 success
204 success
301 redirect
404 client error
418 client error
500 server error
503 server error
99 invalid
abc invalid
```

```bash solution id=http
http_class() {
  case $1 in
    2[0-9][0-9]) echo success ;;
    3[0-9][0-9]) echo redirect ;;
    4[0-9][0-9]) echo "client error" ;;
    5[0-9][0-9]) echo "server error" ;;
    *) echo invalid ;;
  esac
}
for c in 200 204 301 404 418 500 503 99 abc; do echo "$c $(http_class "$c")"; done
```

## Interview check

**Q: Are `case` patterns regexes?**
> No, they are glob patterns, the same as filename matching. `*` is any string, `?` one character, `[...]` a class, `|` separates alternatives.

**Q: Do you need to quote the word in `case $x in`?**
> No, the word is not split or globbed. But quoting parts of a *pattern* makes them literal: `"*")` matches only a literal asterisk.

**Q: What do `;&` and `;;&` do?**
> `;&` falls through into the next clause's body unconditionally; `;;&` continues testing subsequent patterns. Both are bash 4+.

**Q: How do you check "is this a number" in POSIX sh?**
> `case $x in ''|*[!0-9]*) not a number ;; *) number ;; esac`. Empty strings and anything containing a non-digit fail.

**Q: Why is `case` common in option parsing?**
> A `while (( $# )); do case $1 in -v|--verbose) ...;; --) shift; break;; -*) error;; *) break;; esac; shift; done` loop handles long options, alternatives and defaults readably, which `getopts` cannot do for long options.
