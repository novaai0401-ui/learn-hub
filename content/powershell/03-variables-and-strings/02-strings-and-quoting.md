---
title: Strings, quoting and here-strings
description: Single vs double quotes, variable and subexpression expansion, the backtick escape, here-strings and the classic interpolation traps.
minutes: 13
objectives:
  - Choose single or double quotes deliberately
  - Expand properties and expressions with $()
  - Write multi-line text with here-strings
---

## Explain it like I'm 10

Strings are pieces of text. In single quotes, text is kept exactly as written. In double quotes, PowerShell fills in variable values and small expressions. The backtick ` is the escape character.

Think of two kinds of envelopes. A single-quoted envelope is sealed: what you wrote is what arrives. A double-quoted envelope lets the post office fill in blanks like your name. But the post office only fills in the name itself, not a part of it, unless you put the part inside $( ).

Tiny example: $n = 'Ana'. 'Hi $n' prints Hi $n. "Hi $n" prints Hi Ana. "Name: $user.Name" prints the whole user object followed by .Name; you need "$($user.Name)".

Here-strings let you write many lines of text at once.

Words to know:
- **String**: a piece of text.
- **Expansion (interpolation)**: replacing $variables in double-quoted text.
- **Subexpression $( )**: runs code inside a string and inserts the result.
- **Backtick (`)**: the escape character, as in `n for a new line.
- **Here-string**: multi-line text between @" and "@ or @' and '@.
- **String method**: a built-in action on text, like .ToUpper().

## Single vs double quotes

| | `'single'` | `"double"` |
|---|---|---|
| Variables expanded | No, verbatim | Yes, `$name` |
| Escapes (`` `n ``, `` `t ``) | No | Yes, backtick escapes |
| Embed the same quote | Double it: `'it''s'` | Double it `""` or escape `` `" `` |

Rule of thumb: use single quotes unless you need expansion. It removes a whole class of bugs with `$` in passwords, regexes and JSON.

```powershell run
$name = 'Ada'
'Hello $name'
"Hello $name"
'it''s'
"She said ""hi"" and `"bye`""
"tab:`tseparated"
"cost: `$5"
```

## Expansion only reaches the variable name

Inside double quotes, `$obj.Prop` expands **`$obj`** and then appends the literal text `.Prop`. For properties, indexes, method calls and any expression, use the **subexpression** operator `$( )`.

```powershell run
$user = [pscustomobject]@{ Name = 'Ada'; Roles = @('admin', 'dev') }
"Wrong: $user.Name"
"Right: $($user.Name)"
"Roles: $($user.Roles -join ', ')"
"Count: $($user.Roles.Count), first: $($user.Roles[0])"
$file = 'log'
"${file}_2024.txt"         # braces delimit the variable name
"$file_2024.txt"           # looks for a variable called file_2024
```

When an array expands inside a string, elements are joined with the value of `$OFS` (a space by default).

```powershell run
$list = 1, 2, 3
"list: $list"
$OFS = '-'
"list: $list"
Remove-Variable OFS
```

## Here-strings

Multi-line literals start with `@'` or `@"` at the **end** of a line and end with `'@` / `"@` at the **start** of a line (column 0). The single-quoted form is verbatim; the double-quoted form expands.

```powershell run
$service = 'api'
$verbatim = @'
No $expansion here.
Quotes ' and " are fine.
'@
$template = @"
service: $service
replicas: $(1 + 2)
"@
$verbatim
$template
```

Here-strings are the right way to embed JSON, SQL, YAML or a script block's text. Use the single-quoted form for JSON so `$` and backticks survive.

## Useful string methods

`.ToUpper()`, `.ToLower()`, `.Trim()`, `.TrimEnd('/')`, `.StartsWith()`, `.EndsWith()`, `.Contains()` (case-**sensitive**), `.Replace()` (literal, case-sensitive), `.Substring(i, n)`, `.IndexOf()`, `.PadLeft(n, '0')`, `.Split()`. The PowerShell operators `-like`, `-replace`, `-split` (module 04) are case-**insensitive** by default and regex-based.

```powershell run
$s = '  /api/v1/users/  '
$s.Trim().Trim('/')
'Report'.PadLeft(10, '.')
'abc'.Contains('B')
'abc' -like '*B*'
'a.b.c'.Replace('.', '-')
'42'.PadLeft(5, '0')
```

## Exercise: interpolation

Print exactly `Server web01 has 3 disks: C, D, E` using the object below and one double-quoted string.

```powershell exercise id=interp
$srv = [pscustomobject]@{ Name = 'web01'; Disks = @('C', 'D', 'E') }
# TODO: one double-quoted string
```

```text expect id=interp
Server web01 has 3 disks: C, D, E
```

```powershell solution id=interp
$srv = [pscustomobject]@{ Name = 'web01'; Disks = @('C', 'D', 'E') }
"Server $($srv.Name) has $($srv.Disks.Count) disks: $($srv.Disks -join ', ')"
```

## Exercise: here-string template

Build the two-line text below from `$app = 'shop'` and `$port = 8080` using a double-quoted here-string, where the second line shows `port + 1`.

```powershell exercise id=heredoc
$app = 'shop'; $port = 8080
# TODO
```

```text expect id=heredoc
app=shop
health=http://localhost:8081/health
```

```powershell solution id=heredoc
$app = 'shop'; $port = 8080
@"
app=$app
health=http://localhost:$($port + 1)/health
"@
```

## Interview check

**Q: What prints for `"Name: $user.Name"`?**
> The object `$user` converted to a string (for a pscustomobject something like `@{Name=...}`) followed by the literal `.Name`. Only the variable name expands; use `"$($user.Name)"`.

**Q: When would you use a single-quoted here-string?**
> For verbatim multi-line text such as JSON, regexes or code, where `$` and backticks must not be interpreted. Remember the closing `'@` must be at the start of a line.

**Q: What is the escape character and why not backslash?**
> The backtick. Backslash is the Windows path separator, so it cannot be an escape. Backtick also works as a line-continuation character, but a trailing space after it breaks the continuation, so prefer splatting or natural line breaks after `|`, `,` or `{`.

**Q: How are arrays rendered in a string?**
> Joined by `$OFS`, a space by default. Use `-join` explicitly for clarity.

**Q: Is `.Contains()` case-sensitive?**
> Yes, it is the .NET method. `-like`, `-match`, `-eq` and `-contains` are case-insensitive by default; use the `c`-prefixed forms (`-ceq`, `-clike`) for case-sensitive comparison.
