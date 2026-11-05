---
title: Conditionals and loops
description: if/elseif/else, for, foreach, while, do-while and do-until, break/continue with labels, and the ForEach-Object return trap.
minutes: 13
objectives:
  - Write if/elseif/else and all loop forms
  - Use break and continue, including labelled loops
  - Avoid the "return inside ForEach-Object" trap
---

## Explain it like I'm 10

Control flow means deciding what runs and how many times. PowerShell has if, elseif and else for choices, and several loops: for, foreach, while, do-while and do-until. break and continue change a loop's path.

Think of a board game. "If you land on red, go back two" is an if. "Roll again until you get a six" is a do-until. "For each player, take a card" is a foreach. "Skip your turn" is continue, and "game over" is break.

Tiny example: foreach ($n in 1..5) { if ($n -eq 3) { continue }; $n } prints 1, 2, 4, 5. A label lets break leave an outer loop, not just the inner one.

A common trap: inside ForEach-Object, "return" only skips the current item; it does not stop the whole loop.

Words to know:
- **if / elseif / else**: run one block depending on a test.
- **for**: a counting loop with start, test and step.
- **foreach**: loop over each item in a collection.
- **while / do-while / do-until**: loop while or until a test holds.
- **break / continue**: leave the loop, or skip to the next round.
- **Label**: a name on a loop so break can target it.

## if / elseif / else

```powershell run
foreach ($code in 200, 302, 404, 503) {
    if ($code -lt 300) { "$code ok" }
    elseif ($code -lt 400) { "$code redirect" }
    elseif ($code -lt 500) { "$code client error" }
    else { "$code server error" }
}
```

`if` is an expression in PowerShell, so you can assign its output: `$label = if ($x) { 'a' } else { 'b' }`. That is the portable ternary.

## Loops

```powershell run
for ($i = 0; $i -lt 3; $i++) { "for $i" }

foreach ($name in 'a', 'b') { "foreach $name" }

$n = 3
while ($n -gt 0) { "while $n"; $n-- }

$tries = 0
do { $tries++ } while ($tries -lt 2)
"do-while ran $tries times"

$tries = 0
do { $tries++ } until ($tries -ge 4)
"do-until ran $tries times"
```

`do { } while/until` always runs the body at least once. `until` loops while the condition is **false**.

## break, continue and labels

```powershell run
foreach ($i in 1..10) {
    if ($i % 2) { continue }
    if ($i -gt 6) { break }
    "even $i"
}
:outer foreach ($row in 1..3) {
    foreach ($col in 1..3) {
        if ($col -eq 2 -and $row -eq 2) { break outer }
        "$row,$col"
    }
}
```

## The ForEach-Object trap

Inside `ForEach-Object` the block is a **script block** called once per item, not a loop body.

* `return` only ends the current item (like `continue`).
* `break` and `continue` are looked up the call stack for an enclosing **loop**. If there is none, `break` stops the whole script, silently.

```powershell run
1..5 | ForEach-Object { if ($_ -eq 3) { return }; "item $_" }
'after: return acted like continue'
foreach ($outer in 1) {
    1..5 | ForEach-Object { if ($_ -eq 3) { break }; "piped $_" }
    'never printed: break exited the enclosing foreach'
}
'script continues after the foreach'
```

Use the `foreach` statement when you need `break`, or `Select-Object -First` to stop a pipeline early.

## Exercise: FizzBuzz, PowerShell style

Print FizzBuzz for 1 to 15, one per line, assigning each line from an `if` expression.

```powershell exercise id=fizz
# TODO
```

```text expect id=fizz
1
2
Fizz
4
Buzz
Fizz
7
8
Fizz
Buzz
11
Fizz
13
14
FizzBuzz
```

```powershell solution id=fizz
foreach ($i in 1..15) {
    $line = if ($i % 15 -eq 0) { 'FizzBuzz' } elseif ($i % 3 -eq 0) { 'Fizz' } elseif ($i % 5 -eq 0) { 'Buzz' } else { $i }
    $line
}
```

## Exercise: retry loop

Simulate a flaky call that succeeds on the 3rd attempt. Use `do`/`until` with a maximum of 5 attempts and print `attempt N failed` for failures, then `succeeded after N attempts`.

```powershell exercise id=retry
$script:calls = 0
function Invoke-Flaky { $script:calls++; $script:calls -ge 3 }
# TODO
```

```text expect id=retry
attempt 1 failed
attempt 2 failed
succeeded after 3 attempts
```

```powershell solution id=retry
$script:calls = 0
function Invoke-Flaky { $script:calls++; $script:calls -ge 3 }
$attempt = 0
do {
    $attempt++
    $ok = Invoke-Flaky
    if (-not $ok) { "attempt $attempt failed" }
} until ($ok -or $attempt -ge 5)
if ($ok) { "succeeded after $attempt attempts" }
```

## Interview check

**Q: What does `return` do inside `ForEach-Object`?**
> It returns from the script block for the current item only, so the pipeline moves on to the next item, like `continue`. It does not exit the enclosing function.

**Q: What happens with `break` inside `ForEach-Object` and no loop around it?**
> `break` searches up for an enclosing loop or switch; finding none, it terminates the script (or the runspace's current pipeline) silently. Use a `foreach` statement or `Select-Object -First`.

**Q: `do-while` vs `do-until`?**
> Both run at least once. `while` repeats while the condition is true; `until` repeats until it becomes true.

**Q: How do you write a ternary in 5.1?**
> `$x = if ($c) { 'a' } else { 'b' }`; `if` is an expression. In 7 you can write `$c ? 'a' : 'b'`.

**Q: How do you break out of a nested loop?**
> Label the outer loop (`:outer foreach (...)`) and call `break outer` (or `continue outer`).
