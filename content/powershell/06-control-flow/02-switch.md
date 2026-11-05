---
title: The switch statement
description: switch on values, arrays, script-block conditions, -wildcard, -regex with $Matches, -exact, -casesensitive, -file, and the fall-through rule.
minutes: 13
objectives:
  - Use switch with values, conditions, -wildcard and -regex
  - Explain that every matching clause runs unless you break
  - Process arrays and files with switch
---

## Explain it like I'm 10

switch compares a value against many cases. PowerShell's switch is more powerful than most: every matching case runs, it can loop over a list, and it can match with wildcards, regular expressions, or even read a file line by line.

Think of a mail sorter where a letter can go into several trays if it fits more than one rule, unless you say "stop" after the first. If you drop a whole sack of letters in, the sorter handles each letter in turn.

Tiny example: switch (5) { {$_ -gt 3} { 'big' } 5 { 'five' } } prints both big and five. Adding break after 'big' stops at the first match. switch -Wildcard ('report.txt') { '*.txt' { 'text' } } prints text.

switch -File reads a file and checks each line, which is a fast way to parse logs.

Words to know:
- **switch**: a statement that matches a value against cases.
- **Case**: one condition and its block.
- **Fall-through**: every matching case runs unless you break.
- **-Wildcard / -Regex**: match using wildcards or regular expressions.
- **$Matches**: holds the regex match parts inside a -Regex case.
- **-File**: loop over the lines of a file.

## Basics, and "all matches run"

Unlike C#, PowerShell's `switch` does not stop at the first match: **every** matching clause runs. Use `break` to stop (or `continue` to move to the next input item).

```powershell run
switch (3) {
    1       { 'one' }
    3       { 'three' }
    { $_ -gt 2 } { 'greater than two' }
    default { 'other' }
}
'---'
switch (3) {
    3       { 'three'; break }
    { $_ -gt 2 } { 'not reached' }
}
```

String comparison is case-insensitive by default; `-CaseSensitive` changes that, and `-Exact` disables wildcard/regex interpretation.

## switch loops over arrays

If the input is a collection, `switch` processes each element, with `$_` set to the current one. `continue` moves to the next element, `break` stops the whole switch.

```powershell run
$counts = @{ ok = 0; fail = 0 }
switch ('ok', 'fail', 'ok', 'STOP', 'ok') {
    'ok'   { $counts.ok++ }
    'fail' { $counts.fail++ }
    'stop' { break }
}
"ok=$($counts.ok) fail=$($counts.fail)"
```

## -Wildcard and -Regex

```powershell run
foreach ($f in 'app.log', 'data.csv', 'readme') {
    switch -Wildcard ($f) {
        '*.log' { "$f -> logs"; break }
        '*.csv' { "$f -> data"; break }
        default { "$f -> misc" }
    }
}
'---'
switch -Regex ('GET /users/42', 'POST /orders', 'DELETE /users/7') {
    '^GET /users/(\d+)$'    { "fetch user $($Matches[1])" }
    '^POST /(\w+)$'         { "create in $($Matches[1])" }
    '^DELETE /users/(?<id>\d+)$' { "delete user $($Matches.id)" }
}
```

In `-Regex` mode `$Matches` is set for each matching clause.

## -File: a fast line parser

`switch -File path` reads the file line by line, streaming. Combined with `-Regex` it is one of the fastest ways to parse logs in PowerShell.

```powershell run
@'
2024-01-01 INFO start
2024-01-01 ERROR disk full
2024-01-02 WARN slow
2024-01-02 ERROR timeout
'@ | Set-Content -Path app.log
$errors = 0
switch -Regex -File app.log {
    ' ERROR (.+)$' { $errors++; "error: $($Matches[1])" }
}
"total errors: $errors"
```

## Exercise: HTTP status classes

Classify each code with one `switch` using script-block conditions: `2xx` success, `3xx` redirect, `4xx` client, `5xx` server. Print `code class`.

```powershell exercise id=status-class
$codes = 201, 301, 404, 500
# TODO: switch ($codes) { { $_ -ge 200 -and $_ -lt 300 } { ... } ... }
```

```text expect id=status-class
201 success
301 redirect
404 client
500 server
```

```powershell solution id=status-class
$codes = 201, 301, 404, 500
switch ($codes) {
    { $_ -ge 200 -and $_ -lt 300 } { "$_ success"; continue }
    { $_ -ge 300 -and $_ -lt 400 } { "$_ redirect"; continue }
    { $_ -ge 400 -and $_ -lt 500 } { "$_ client"; continue }
    { $_ -ge 500 }                 { "$_ server" }
}
```

## Exercise: parse key=value config with switch -Regex -File

Write `settings.ini` from the given text, then parse it with `switch -Regex -File`: skip comments (`#...`) and blank lines, collect `key=value` pairs (trimmed) into an `[ordered]` dictionary, and print `key:value` lines.

```powershell exercise id=ini
@'
# app settings
name = shop

port=8080
  debug = true
'@ | Set-Content -Path settings.ini
$cfg = [ordered]@{}
# TODO
```

```text expect id=ini
name:shop
port:8080
debug:true
```

```powershell solution id=ini
@'
# app settings
name = shop

port=8080
  debug = true
'@ | Set-Content -Path settings.ini
$cfg = [ordered]@{}
switch -Regex -File settings.ini {
    '^\s*#'                    { continue }
    '^\s*$'                    { continue }
    '^\s*([^=]+?)\s*=\s*(.*?)\s*$' { $cfg[$Matches[1]] = $Matches[2] }
}
foreach ($k in $cfg.Keys) { "${k}:$($cfg[$k])" }
```

## Interview check

**Q: Does PowerShell's switch fall through?**
> It does not "fall through" like C, but every clause whose condition matches runs, in order. Add `break` to stop after the first match, or `continue` to skip to the next input element.

**Q: What does `switch` do with an array?**
> It iterates: each element is tested against all clauses with `$_` as the element. `break` ends the whole switch; `continue` moves to the next element.

**Q: How do you use regex captures in switch?**
> `switch -Regex` sets `$Matches` for a matching clause, so `$Matches[1]` or `$Matches.name` work inside it.

**Q: Why is `switch -File` popular for log parsing?**
> It streams the file line by line without building an array and avoids pipeline overhead, which is much faster than `Get-Content | ForEach-Object` on large files.

**Q: How do you make switch case-sensitive or literal?**
> `-CaseSensitive` for case; `-Exact` to treat clause values as plain strings even if they look like wildcards. `-Wildcard` and `-Regex` choose the pattern language.
