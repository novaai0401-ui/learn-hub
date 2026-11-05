---
title: Functions
description: Defining functions, arguments, local and dynamic scoping, return status vs output, returning values via stdout, printf -v and namerefs, recursion, and functions in subshells.
minutes: 16
objectives:
  - Write functions that take arguments and use local variables
  - Return data correctly (stdout, nameref, globals) and status separately
  - Explain bash's dynamic scoping
---

## Explain it like I'm 10

A function is a named mini-script inside your script. You give it a name once and call it as often as you like, with its own arguments.

Think of a recipe card you keep in a drawer. "Make toast" can be used every morning. But the card can only hand back a small note: "worked" or "burnt". If you want the toast itself, it has to come out of the toaster slot (printed output), not on the note.

Tiny example: greet() { echo "Hi $1"; } then greet Ana prints Hi Ana. return 0 only says success; to get a value, use result=$(greet Ana).

Variables inside a function are shared with the whole script unless you mark them local.

Words to know:
- **Function**: a named block of commands you can call.
- **Arguments ($1, $2)**: values passed into the function.
- **return**: ends the function with a status number, not data.
- **local**: makes a variable private to this function call.
- **Dynamic scope**: a called function can see the caller's local variables.
- **Nameref**: a variable that refers to another variable by name.

## Defining and calling

```bash run
greet() {                 # POSIX form; 'function greet { }' is the ksh/bash form
  echo "hello, $1 (got $# args, all: $*)"
}
greet world extra
greet "two words"
```

Inside a function, `$1`, `$2`, `$#`, `"$@"` are the **function's** arguments; the script's are hidden until it
returns. `$0` stays the script name; `FUNCNAME[0]` is the function's name.

## return is a status, not a value

`return N` (0 to 255) sets `$?`. To give back **data**, print it and let the caller capture it:

```bash run
add() { echo $(( $1 + $2 )); }
is_even() { (( $1 % 2 == 0 )); }      # status of the last command is the return status
sum=$(add 40 2); echo "sum=$sum"
is_even 10 && echo "10 is even"
is_even 7 || echo "7 is odd"
bad() { return 300; }; bad; echo "return 300 -> $? (mod 256)"
```

Rule of thumb: **status for yes/no and errors, stdout for data, stderr for messages**. Never mix log lines into stdout
of a function whose output is captured: `log() { echo "$*" >&2; }`.

## Variables are global unless local

```bash run
counter=0
bump() { counter=$((counter + 1)); }
bump; bump; echo "global counter=$counter"

shadow() { local counter=100; echo "inside: $counter"; }
shadow; echo "outside still: $counter"
```

## Dynamic scope

Bash's `local` is **dynamic**, not lexical: a function sees the locals of whoever called it.

```bash run
inner() { echo "inner sees x=$x"; x=changed-by-inner; }
outer() { local x=outer-local; inner; echo "outer now has x=$x"; }
x=global
outer
echo "global x=$x (untouched: inner changed outer's local)"
```

This surprises people from Python/JS. It is also why helper functions should declare every variable they assign
`local`.

## Returning data without a subshell

`$(func)` forks a subshell: the function cannot change globals and it costs a fork. Two alternatives:

```bash run
# 1. printf -v into a caller-chosen variable name
to_upper() { printf -v "$1" '%s' "${2^^}"; }
to_upper result "quiet"; echo "printf -v: $result"

# 2. a nameref (bash 4.3+): 'ref' is an alias for the caller's variable
split_kv() {
  local -n _key=$1 _val=$2
  _key=${3%%=*}; _val=${3#*=}
}
split_kv k v "timeout=30s"; echo "nameref: key=$k val=$v"

# 3. fill an array
list_odds() { local -n _out=$1; _out=(); local i; for ((i=1; i<=$2; i+=2)); do _out+=("$i"); done; }
list_odds odds 9; echo "array: ${odds[*]}"
```

Prefix nameref locals (`_key`) so they do not collide with the caller's variable name (a nameref to a variable of the
same name is a circular reference).

## Recursion and the stack

```bash run
fact() { (( $1 <= 1 )) && { echo 1; return; }; echo $(( $1 * $(fact $(( $1 - 1 ))) )); }
echo "10! = $(fact 10)"
where() { echo "called from ${FUNCNAME[1]} (stack: ${FUNCNAME[*]})"; }
caller_fn() { where; }; caller_fn
```

## Exporting functions

`export -f fn` puts a function into the environment so child **bash** processes (`bash -c`, `xargs bash -c`,
`parallel`) can call it:

```bash run
shout() { echo "${1^^}!"; }
export -f shout
printf '%s\n' a b | xargs -I{} bash -c 'shout "$1"' _ {}
```

## Exercise

Write `parse_url URL` that, using namerefs, fills the caller's variables `scheme`, `host`, `port` (default 443 for
https, 80 for http) and `path` (default `/`). Do not use subshells.

```bash exercise id=url
parse_url() {
  # TODO: local -n ... ; use parameter expansion
  :
}
for u in https://api.example.com/v1/users http://localhost:8080 https://x.io:8443/a/b?c=1; do
  parse_url "$u" scheme host port path
  echo "$scheme|$host|$port|$path"
done
```

```text expect id=url
https|api.example.com|443|/v1/users
http|localhost|8080|/
https|x.io|8443|/a/b?c=1
```

```bash solution id=url
parse_url() {
  local url=$1
  local -n _s=$2 _h=$3 _p=$4 _path=$5
  _s=${url%%://*}
  local rest=${url#*://}
  local hostport=${rest%%/*}
  if [[ $rest == */* ]]; then _path=/${rest#*/}; else _path=/; fi
  if [[ $hostport == *:* ]]; then
    _h=${hostport%%:*}; _p=${hostport##*:}
  else
    _h=$hostport
    if [[ $_s == https ]]; then _p=443; else _p=80; fi
  fi
}
for u in https://api.example.com/v1/users http://localhost:8080 https://x.io:8443/a/b?c=1; do
  parse_url "$u" scheme host port path
  echo "$scheme|$host|$port|$path"
done
```

## Interview check

**Q: How do you return a string from a bash function?**
> Print it to stdout and capture with `$(f)`, or write into a caller-named variable with `printf -v "$1"` or a nameref (`local -n out=$1`). `return` only sets a 0-255 status.

**Q: What is dynamic scoping in bash?**
> A function sees variables of its callers, including their `local`s, resolved at run time by the call stack. So an unqualified assignment in a helper modifies the nearest caller's local of that name, or the global. Declare variables `local`.

**Q: Why should functions log to stderr?**
> Because callers capture stdout as data. Logging to stdout corrupts the returned value (`id=$(get_id)` would contain the log line).

**Q: What is the cost of `$(myfunc)`?**
> A fork of the shell for the subshell. Changes made inside are lost, and in a tight loop forks dominate run time. Use `printf -v` or namerefs for hot paths.

**Q: How do you use a function with `xargs` or `find -exec`?**
> Those run external processes, which don't know shell functions. `export -f fn` and call it via `bash -c 'fn "$@"' _ args`.
