---
title: Regular expressions and Select-String
description: .NET regex in PowerShell, [regex] methods, Matches with all captures, options, Select-String as grep, and parsing logs into objects.
minutes: 14
objectives:
  - Use [regex]::Matches for all matches and groups
  - Use Select-String like grep, with context and captures
  - Turn unstructured text into objects
---

## Explain it like I'm 10

A regular expression is a pattern that describes text, like "three digits after a dash". PowerShell uses the .NET regex engine, and Select-String is its tool for searching files, like grep but returning objects.

Think of a treasure hunt with a clue card: "find a word that starts with a capital letter and ends in a number". Regex is the clue card. Select-String reads every page of a book with that card and hands you sticky notes saying page, line and the exact match.

Tiny example: 'id=42' -match 'id=(\d+)' puts 42 into $Matches[1]. [regex]::Matches('a1 b2', '\d') finds 1 and 2. Select-String -Path app.log -Pattern 'ERROR' returns objects with LineNumber and Line.

You can turn messy log lines into neat objects by capturing named parts.

Words to know:
- **Regex**: a pattern language for matching text.
- **[regex]**: the .NET class with methods like Matches and Replace.
- **Capture group**: part of a pattern in ( ) whose text you can reuse.
- **Named group**: a group with a name, like (?<id>\d+).
- **Regex options**: settings like IgnoreCase or Multiline.
- **Select-String**: searches text or files and returns MatchInfo objects.

## The regex toolbox

| Tool | Returns | Notes |
|---|---|---|
| `-match` | bool, fills `$Matches` with the **first** match | case-insensitive |
| `-replace`, `-split` | strings | regex, case-insensitive |
| `switch -Regex` | per-clause `$Matches` | see module 06 |
| `[regex]::Matches($s, $p)` | **all** matches with groups | case-sensitive by default |
| `[regex]::new($p, 'IgnoreCase, Multiline')` | reusable compiled pattern | |
| `Select-String` | `MatchInfo` objects | grep for files and pipelines |

```powershell run
$log = 'GET /a 200 12ms; POST /b 500 340ms; GET /c 404 7ms'
$ms = [regex]::Matches($log, '(?<verb>GET|POST) (?<path>\S+) (?<code>\d{3}) (?<ms>\d+)ms')
$ms.Count
foreach ($m in $ms) { '{0} {1} -> {2} in {3}' -f $m.Groups['verb'].Value, $m.Groups['path'].Value, $m.Groups['code'].Value, $m.Groups['ms'].Value }
[regex]::Matches('a1b22c333', '\d+') | ForEach-Object { $_.Value.Length }
[regex]::IsMatch('ABC', 'abc')
[regex]::IsMatch('ABC', 'abc', 'IgnoreCase')
[regex]::Escape('1.5*(x)')
```

### Syntax reminders

`\d \w \s` (and `\D \W \S`), `.` any char, `[a-z]`, `^ $` anchors (per line with `(?m)`), `\b` word boundary, `* + ? {n,m}` greedy and `*? +?` lazy, `(...)` group, `(?<name>...)` named group, `(?:...)` non-capturing, `(?=...)` / `(?!...)` lookahead, `(?<=...)` lookbehind, `(?i)` inline ignore-case, `(?s)` dot matches newline.

```powershell run
$html = '<b>one</b> and <b>two</b>'
[regex]::Match($html, '<b>(.+)</b>').Groups[1].Value      # greedy
[regex]::Match($html, '<b>(.+?)</b>').Groups[1].Value     # lazy
$text = "first line`nsecond line"
[regex]::Matches($text, '^\w+').Count
[regex]::Matches($text, '(?m)^\w+').Count
'price 100 USD, 200 EUR' -replace '\d+(?= EUR)', 'X'
```

## Select-String: grep with objects

```powershell run
@'
2024-01-01 10:00:01 INFO  service started
2024-01-01 10:00:05 WARN  disk 85%
2024-01-01 10:01:00 ERROR db timeout after 30s
2024-01-01 10:02:00 INFO  retry ok
2024-01-01 10:03:00 ERROR db timeout after 31s
'@ | Set-Content app.log
$hits = Select-String -Path app.log -Pattern 'ERROR'
$hits.Count
$hits | ForEach-Object { "line $($_.LineNumber): $($_.Line.Substring(20))" }
(Select-String -Path app.log -Pattern 'warn' -CaseSensitive).Count
(Select-String -Path app.log -Pattern 'ERROR' -NotMatch).Count
$ctx = Select-String -Path app.log -Pattern 'WARN' -Context 1, 1
"$($ctx.Context.PreContext) || $($ctx.Context.PostContext)"
```

Options: `-SimpleMatch` (literal), `-AllMatches` (every match per line), `-List` (first match per file), `-Context before,after`, `-Quiet` (bool), `-Raw` (7: strings only), `-Include`/`-Recurse` via `Get-ChildItem | Select-String`.

## Parsing text into objects

The senior move is to turn text into objects once, then use the normal pipeline. (Each cell runs in a fresh folder, so this one writes the same log again.)

```powershell run
@'
2024-01-01 10:00:01 INFO  service started
2024-01-01 10:00:05 WARN  disk 85%
2024-01-01 10:01:00 ERROR db timeout after 30s
2024-01-01 10:02:00 INFO  retry ok
2024-01-01 10:03:00 ERROR db timeout after 31s
'@ | Set-Content app.log
$events = Select-String -Path app.log -Pattern '^(\S+ \S+) (\w+)\s+(.*)$' | ForEach-Object {
    $g = $_.Matches[0].Groups
    [pscustomobject]@{ Time = [datetime]$g[1].Value; Level = $g[2].Value; Message = $g[3].Value }
}
$events | Group-Object Level | Sort-Object Name | ForEach-Object { "$($_.Name)=$($_.Count)" }
($events | Where-Object Level -eq ERROR | Sort-Object Time -Descending | Select-Object -First 1).Message
```

## Exercise: extract emails

Print all unique email addresses (lower-cased), sorted, using `[regex]::Matches`. Careful: the last address is followed by a sentence-ending period that must not be part of the match.

```powershell exercise id=emails
$text = 'Contact Ana@Example.com or bo.smith+ops@corp.io; cc ana@example.com.'
# TODO
```

```text expect id=emails
ana@example.com
bo.smith+ops@corp.io
```

```powershell solution id=emails
$text = 'Contact Ana@Example.com or bo.smith+ops@corp.io; cc ana@example.com.'
[regex]::Matches($text, '[\w.+-]+@[\w-]+\.[\w]+(\.[\w]+)*') | ForEach-Object { $_.Value.ToLower() } | Sort-Object -Unique
```

A naive `[\w.]+` after the `@` part would also swallow the trailing `.`; requiring each dot to be followed by word characters (`(\.\w+)*`) avoids it. Real email validation is not a regex problem; use `[mailaddress]` casting or send a confirmation mail.

## Exercise: slowest requests

Parse the access log into objects with `Path` and `Ms` (int), then print the two slowest as `path ms`, slowest first.

```powershell exercise id=slowest
@'
GET /home 200 120ms
GET /api/cart 200 340ms
POST /api/pay 502 1200ms
GET /about 200 15ms
'@ | Set-Content access.log
# TODO: Select-String with groups, [pscustomobject], Sort-Object
```

```text expect id=slowest
/api/pay 1200
/api/cart 340
```

```powershell solution id=slowest
@'
GET /home 200 120ms
GET /api/cart 200 340ms
POST /api/pay 502 1200ms
GET /about 200 15ms
'@ | Set-Content access.log
Select-String -Path access.log -Pattern '^\w+ (\S+) \d{3} (\d+)ms$' | ForEach-Object {
    [pscustomobject]@{ Path = $_.Matches[0].Groups[1].Value; Ms = [int]$_.Matches[0].Groups[2].Value }
} | Sort-Object Ms -Descending | Select-Object -First 2 | ForEach-Object { "$($_.Path) $($_.Ms)" }
```

## Interview check

**Q: How do you get all regex matches, not just the first?**
> `[regex]::Matches($text, $pattern)` or `Select-String -AllMatches`. `-match` only gives the first match in `$Matches`.

**Q: Is `[regex]::Matches` case-sensitive?**
> Yes, unlike the PowerShell operators. Pass `'IgnoreCase'` as the options argument or use `(?i)`.

**Q: What does Select-String return?**
> `MatchInfo` objects with `Path`, `LineNumber`, `Line`, `Matches` (the regex matches with groups) and `Context`. Use `-Quiet` for a boolean and `-SimpleMatch` for literal text.

**Q: Greedy vs lazy quantifiers?**
> `.+` matches as much as possible and backtracks; `.+?` matches as little as possible. For delimited content like tags or quotes, lazy (or a negated class like `[^<]+`) avoids spanning multiple items.

**Q: How do you escape user input for a regex?**
> `[regex]::Escape($input)`. For `-replace` replacement strings, also double any `$` (`$input.Replace('$','$$')`).
