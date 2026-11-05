---
title: Reading and writing files, and encodings
description: Get-Content, Set-Content, Add-Content, Out-File and redirection, -Raw and -ReadCount, streaming big files, and the encoding differences between 5.1 and 7.
minutes: 15
objectives:
  - Read files as lines, as one string, or in batches
  - Write and append text with the right cmdlet
  - Control encodings and BOMs across 5.1 and 7
---

## Explain it like I'm 10

These commands read and write text files. The tricky part is encoding, the rule that turns letters into bytes, which differs between Windows PowerShell 5.1 and PowerShell 7. Line endings also differ between Windows and other systems.

Think of writing a letter in a secret code. If you write in one code and your friend reads with another, the letters come out as gibberish. Encoding is choosing the code, and the two PowerShell versions picked different default codes.

Tiny example: Get-Content log.txt reads lines one by one. Get-Content log.txt -Raw reads the whole file as one string. Set-Content out.txt 'hi' -Encoding utf8 writes with a clear encoding. In 5.1, "utf8" adds a hidden marker at the start; in 7 it does not.

For big files, reading in batches with -ReadCount is much faster than one line at a time.

Words to know:
- **Get-Content / Set-Content / Add-Content**: read, replace or append file text.
- **Out-File / >**: write output to a file.
- **-Raw**: read the whole file as one string.
- **Encoding**: the rule mapping characters to bytes, like UTF-8.
- **BOM**: a byte order mark, a hidden marker at a file's start.
- **Line ending**: CRLF on Windows, LF on Linux and Mac.

## Reading

```powershell run
Set-Content -Path app.log -Value 'line one', 'line two', 'ERROR three', 'line four'
$lines = Get-Content -Path app.log
$lines.GetType().Name
$lines.Count
$lines[2]
(Get-Content app.log -Raw).GetType().Name           # one string, newlines included
Get-Content app.log -TotalCount 1                    # head
Get-Content app.log -Tail 1                          # tail (-Wait follows like tail -f)
(Get-Content app.log | Select-String ERROR).LineNumber
```

* Default `Get-Content` streams **one line per pipeline object**, and each line string carries extra NoteProperties (`PSPath`, `ReadCount`...), which makes it slow on big files.
* `-Raw` returns the whole file as one string: use it for JSON/XML/templates and regex across lines.
* `-ReadCount 1000` sends arrays of 1000 lines: much faster for big files. `-ReadCount 0` sends everything as one array.
* For really large files: `[IO.File]::ReadLines($fullPath)` (lazy enumerator) or `switch -File`.

## Writing

| Command | Behaviour |
|---|---|
| `Set-Content` | Writes the string form of each object; replaces the file |
| `Add-Content` | Appends |
| `Out-File` / `>` / `>>` | Writes what the **formatting system** would display (tables!), width-limited |
| `[IO.File]::WriteAllText/WriteAllLines` | Raw .NET, exact control of encoding |

```powershell run
Set-Content -Path out.txt -Value 'first'
Add-Content -Path out.txt -Value 'second'
(Get-Content out.txt) -join '|'
Set-Content -Path nonl.txt -Value 'no newline' -NoNewline
(Get-Item nonl.txt).Length
[pscustomobject]@{ A = 1 } | Set-Content obj.txt
Get-Content obj.txt                     # Set-Content writes ToString()
```

`Out-File` and `>` on an object write its **formatted table**, padded to the console width. For data files use `Set-Content`, `Export-Csv` or `ConvertTo-Json | Set-Content`.

## Encodings: the 5.1 vs 7 trap

| Cmdlet | Windows PowerShell 5.1 default | PowerShell 7 default |
|---|---|---|
| `Set-Content`, `Add-Content` | ANSI (system code page, e.g. Windows-1252) | UTF-8, no BOM |
| `Out-File`, `>`, `>>` | UTF-16 LE ("Unicode") with BOM | UTF-8, no BOM |
| `Export-Csv` | ASCII | UTF-8, no BOM |
| `-Encoding UTF8` means | UTF-8 **with** BOM | UTF-8 **without** BOM (`utf8BOM` adds one) |
| Reading a file without BOM | ANSI | UTF-8 |

So a 5.1 script that writes `>` output and hands it to a Linux tool produces UTF-16 garbage, and a UTF-8 file without BOM containing `é` is misread by 5.1 as ANSI. Rules:

* Always pass `-Encoding` explicitly in scripts that must run on both.
* Save `.ps1` files that contain non-ASCII characters as **UTF-8 with BOM**, or 5.1 misreads them.
* For exact bytes on both, use .NET with an explicit encoding object:

```powershell run
$full = Join-Path (Get-Location).ProviderPath 'enc.txt'
$text = 'caf' + [char]0xE9          # "cafe" with e-acute, built without non-ASCII source
[IO.File]::WriteAllText($full, $text, [Text.UTF8Encoding]::new($false))
"utf8 no BOM: $((Get-Item enc.txt).Length) bytes"
[IO.File]::WriteAllText($full, $text, [Text.UTF8Encoding]::new($true))
"utf8 with BOM: $((Get-Item enc.txt).Length) bytes"
[IO.File]::WriteAllText($full, $text, [Text.Encoding]::Unicode)
"utf16 LE: $((Get-Item enc.txt).Length) bytes"
$bytes = [IO.File]::ReadAllBytes($full)
'first bytes: ' + (($bytes[0..1] | ForEach-Object { '{0:X2}' -f $_ }) -join ' ')
$back = [IO.File]::ReadAllText($full)        # BOM detection
$back.Length
```

`é` is 2 bytes in UTF-8, so 5 bytes; the BOM adds `EF BB BF` (8); UTF-16 uses 2 bytes per char plus the `FF FE` BOM (10). `ReadAllText` detects the BOM and decodes back to 4 characters.

`Get-Content -AsByteStream` (7) vs `-Encoding Byte` (5.1) is another version split; `[IO.File]::ReadAllBytes` works on both.

## Line endings

`Set-Content` joins lines with the platform newline (`CRLF` on Windows, `LF` on Linux/macOS). To force LF (for shell scripts, YAML for Linux containers): `[IO.File]::WriteAllText($p, ($lines -join "`n") + "`n")`.

## Exercise: rewrite a config file in place

Replace `debug=true` with `debug=false` in `app.ini` keeping other lines, then print the file joined with `;`.

```powershell exercise id=inplace
Set-Content -Path app.ini -Value 'name=shop', 'debug=true', 'port=80'
# TODO: (Get-Content ...) -replace ... | Set-Content ...
```

```text expect id=inplace
name=shop;debug=false;port=80
```

```powershell solution id=inplace
Set-Content -Path app.ini -Value 'name=shop', 'debug=true', 'port=80'
(Get-Content -Path app.ini) -replace '^debug=true$', 'debug=false' | Set-Content -Path app.ini
(Get-Content -Path app.ini) -join ';'
```

The parentheses matter: `Get-Content app.ini | ... | Set-Content app.ini` without them can fail or truncate, because the file is still open for reading while `Set-Content` tries to write it. The parentheses read it fully first.

## Exercise: exact bytes

Write the lines `a` and `b` with LF line endings and a trailing LF, UTF-8 without BOM, to `unix.txt`, then print its byte length and its bytes in hex.

```powershell exercise id=lf
$full = Join-Path (Get-Location).ProviderPath 'unix.txt'
# TODO
```

```text expect id=lf
4
61 0A 62 0A
```

```powershell solution id=lf
$full = Join-Path (Get-Location).ProviderPath 'unix.txt'
[IO.File]::WriteAllText($full, (('a', 'b') -join "`n") + "`n", [Text.UTF8Encoding]::new($false))
(Get-Item unix.txt).Length
([IO.File]::ReadAllBytes($full) | ForEach-Object { '{0:X2}' -f $_ }) -join ' '
```

## Interview check

**Q: Why might a file written by Windows PowerShell 5.1 look like garbage to a Linux tool?**
> `Out-File` and `>` default to UTF-16 LE with BOM in 5.1, and `Set-Content` to ANSI. PowerShell 7 defaults to UTF-8 without BOM. Pass `-Encoding` explicitly, or use .NET with `UTF8Encoding($false)`.

**Q: Set-Content vs Out-File?**
> `Set-Content` writes each object's string value; `Out-File` writes the formatted display (tables, truncated to width). Use `Set-Content`/`Export-*` for data, `Out-File` only to save what you would see on screen.

**Q: How do you read a huge log efficiently?**
> Avoid default `Get-Content` per-line objects: use `-ReadCount`, `[IO.File]::ReadLines()`, `switch -File`, or `Select-String -Path`, all of which stream. Do not use `-Raw` on multi-GB files.

**Q: Why wrap `(Get-Content f)` in parentheses before writing back to the same file?**
> It forces the whole file to be read and closed before `Set-Content` opens it for writing; otherwise you read and write the same file concurrently.

**Q: Does `-Encoding UTF8` mean the same in 5.1 and 7?**
> No. In 5.1 it writes a BOM; in 7 it does not (use `utf8BOM` to get one). Code that needs exact bytes on both should use .NET encoding objects.
