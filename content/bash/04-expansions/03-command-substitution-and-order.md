---
title: Command substitution, brace and tilde expansion, and expansion order
description: $(cmd) vs backticks, trailing newline stripping, the exit status of a substitution, brace expansion, tilde expansion, the exact order of the seven expansions, and bash 5.3's ${ cmd; }.
minutes: 15
objectives:
  - Capture command output safely with $( )
  - Use brace expansion for sequences and combinations
  - List the expansion order and use it to predict tricky cases
---

## Explain it like I'm 10

Command substitution runs a command and pastes its output into your line. Bash also has other expansions, like making lists from braces or turning ~ into your home folder, and they always happen in a fixed order.

Think of filling in a form in steps: first copy the template (braces make several copies), then write your home address where it says ~, then fill in names and answers, then split, then match file names. Doing the steps in another order would give a different form.

Tiny example: today=$(date +%A) stores the day, like Monday. file{1,2,3}.txt becomes file1.txt file2.txt file3.txt. Trailing new lines from the command are removed.

Words to know:
- **Command substitution, $(cmd)**: replace with the output of cmd.
- **Backticks**: an older way to write the same thing.
- **Brace expansion**: making several words from a pattern like {a,b}.
- **Tilde expansion**: turning ~ into a home folder path.
- **Expansion order**: the fixed sequence bash uses for all these steps.
- **eval**: feed text back through the shell's reader again, which can be dangerous.

## Command substitution

`$(cmd)` runs `cmd` in a **subshell** and is replaced by its stdout, with **all trailing newlines removed**.

```bash run
today_files=$(printf 'a\nb\n\n\n')
echo "captured: [$today_files] (trailing newlines gone)"
nested=$(echo "outer $(echo "inner $(echo deepest)")")
echo "$nested"
old=`echo backticks`; echo "$old (legacy: hard to nest, backslash rules differ)"
out=$(false); echo "status of assignment with failing substitution: $?"
x=$(exit 3); echo "and with exit 3: $?"
```

- Prefer `$( )` over backticks: it nests cleanly and quoting inside it is independent.
- A plain assignment `x=$(cmd)` returns cmd's status, so `if out=$(cmd); then` works.
  But `local x=$(cmd)` returns `local`'s status (0), hiding the failure (ShellCheck SC2155). Declare and assign
  separately: `local x; x=$(cmd)`.
- To keep trailing newlines: `x=$(cmd; printf x); x=${x%x}`.
- Command substitution forks. In a hot loop, prefer parameter expansion or `printf -v var`.

```bash run
printf -v padded '%05d' 42      # assigns without a subshell
echo "$padded"
```

## Bash 5.3: substitution without a fork

Bash 5.3 (July 2025) added `${ cmd; }`, which runs `cmd` in the **current** shell and captures its output, and
`${| cmd; }`, which runs `cmd` and expands to the value of `REPLY`. Variable changes inside persist. Most servers still
run bash 5.1/5.2, so treat these as "know they exist":

```bash
# bash >= 5.3 only
count=0
out=${ count=5; echo hi; }    # out=hi and count is now 5 in this shell
val=${| REPLY=computed; }      # val=computed
```

## Brace expansion

Brace expansion is purely textual and happens **first**, before variables are expanded:

```bash run
echo file{1..4}.txt
echo {a,b,c}-{x,y}
echo {01..10..3}       # zero padded, step 3
echo {z..u}
mkdir -p proj/{src,test}/{main,util} && find proj -type d | LC_ALL=C sort | tr '\n' ' '; echo
cp_backup() { echo "cp $1{,.bak}  ->  cp" $1{,.bak}; }; cp_backup app.conf
n=3; echo {1..$n} "(no: braces run before variables)"; echo "use seq or a C-style loop: $(seq -s ' ' 1 "$n")"
```

## Tilde expansion

`~` at the start of an unquoted word becomes `$HOME`; `~user` becomes that user's home; `~+` is `$PWD` and `~-` is
`$OLDPWD`. It does **not** happen inside quotes: `"~/x"` is literal, so write `"$HOME/x"`.

```bash run
[[ ~ == "$HOME" ]] && echo "~ is \$HOME"
echo "quoted stays literal: " "~/notes"
```

## The order of expansions

From the Bash manual ("Shell Expansions"), applied to each word:

1. **Brace** expansion
2. **Tilde**, **parameter and variable**, **arithmetic** expansion and **command substitution**, done in a single
   left-to-right pass (process substitution runs at the same time where supported)
3. **Word splitting** (only on unquoted results of step 2)
4. **Pathname** expansion (globbing)
5. **Quote removal**

Many references list tilde as its own step 2; the manual groups it with the left-to-right pass. What matters in
practice: tilde expansion only looks at a `~` written literally (unquoted) in the source word, never at a `~` that
appeared as the *result* of another expansion.

Use it to predict odd cases:

```bash run
mkdir o && cd o && touch a1 a2
p='a*'; echo $p           # step 3 gives a*, step 5 globs it -> a1 a2
b='{x,y}'; echo $b        # brace ran BEFORE the variable, so no brace expansion
t='~'; echo $t            # a ~ produced by expansion is never tilde-expanded: literal ~
w="1 2"; set -- $w; echo "split into $# words"
```

## eval: run the result through the parser again

`eval "$string"` re-parses its argument, so every expansion happens twice. It is the main injection risk in shell
code: if any part of the string comes from input, an attacker can run commands. Prefer arrays, namerefs and
`printf -v`.

```bash run
user_input='x; echo INJECTED'
eval "echo hello $user_input"                  # runs the injected command
printf -v safe 'echo hello %q' "$user_input"
eval "$safe"                                   # %q quoted it into one literal argument
```

## Exercise

Using brace expansion, create the directories `logs/2024-01` through `logs/2024-03` and `logs/2025-01` through
`logs/2025-03` in one `mkdir`, then print them sorted.

```bash exercise id=braces
# TODO: one mkdir -p with braces
find logs -mindepth 1 -type d | LC_ALL=C sort
```

```text expect id=braces
logs/2024-01
logs/2024-02
logs/2024-03
logs/2025-01
logs/2025-02
logs/2025-03
```

```bash solution id=braces
mkdir -p logs/{2024,2025}-{01..03}
find logs -mindepth 1 -type d | LC_ALL=C sort
```

## Interview check

**Q: `$(cmd)` vs backticks?**
> Same meaning; `$( )` nests without escaping and treats backslashes and quotes inside normally. Backticks are legacy.

**Q: Why does `local out=$(cmd)` hide errors?**
> The exit status of the line is that of the `local` builtin, which succeeds, so `$?` and `set -e` never see cmd's failure. Split it: `local out; out=$(cmd)`.

**Q: Why doesn't `{1..$n}` work?**
> Brace expansion happens before parameter expansion, so the shell sees the literal `$n` when deciding about braces. Use `seq 1 "$n"` or `for ((i=1; i<=n; i++))`.

**Q: In what order are expansions performed?**
> Brace first; then tilde, parameter, arithmetic and command substitution in one left-to-right pass; then word splitting, then pathname expansion, then quote removal.

**Q: Why is `eval` dangerous and what do you use instead?**
> It re-parses data as code, so any metacharacters in input become commands. Use arrays to build commands (`cmd=(ls -l "$dir"); "${cmd[@]}"`), namerefs or `printf -v` for dynamic variable names, and `printf %q` if you must build a string.
