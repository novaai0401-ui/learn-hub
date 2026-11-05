---
title: Here-documents and here-strings
description: Unquoted vs quoted here-doc delimiters, <<- tab stripping, generating config files and remote scripts, sudo tee for privileged writes, and <<< here-strings.
minutes: 11
objectives:
  - Choose quoted or unquoted delimiters on purpose
  - Generate files and feed multi-line input with here-docs
  - Use here-strings instead of echo pipes
---

## Explain it like I'm 10

A here-document lets you write a block of text right inside your script and feed it to a command as its input. A here-string does the same for one short line.

Think of slipping a whole letter under a door instead of reading it aloud line by line. You write "the letter ends at the word END", then the letter, then END. Whoever is behind the door reads it as their input.

Tiny example: cat <<EOF, then "Hello $USER", then EOF prints Hello and your name. If you quote the marker, like <<'EOF', the $USER stays as plain text, which is useful when the text is a script for another machine.

To write a protected file you can pipe a here-doc into sudo tee, because sudo does not apply to the > part.

Words to know:
- **Here-document (<<)**: inline text used as a command's input.
- **Delimiter**: the word that marks the end of the block.
- **Quoted delimiter**: stops $ and other expansions inside the block.
- **<<-**: strips leading tab characters so you can indent.
- **Here-string (<<<)**: one string used as input.
- **tee**: copies input to a file and to output.

## Here-doc

`cmd <<DELIM` feeds the following lines, up to a line containing exactly `DELIM`, to cmd's stdin.

```bash run
name=web port=8080
cat <<EOF
server $name listens on $port
today's math: $((2 + 2))
escaped: \$name
EOF
echo ---
cat <<'EOF'
quoted delimiter: $name $((2+2)) $(whoami) all literal
EOF
```

| Delimiter | Body |
|---|---|
| `<<EOF` | expanded like double quotes: `$var`, `$( )`, `$(( ))`, `\$` escapes |
| `<<'EOF'` or `<<"EOF"` or `<<\EOF` | completely literal |
| `<<-EOF` | leading **tabs** (not spaces) stripped from body lines and the closing delimiter |

Use the quoted form when the body is itself a script (shell, awk, SQL with `$1`), so the outer shell does not expand
it.

## Generating files

```bash run
app=api replicas=3
cat > deploy.yaml <<EOF
apiVersion: apps/v1
kind: Deployment
metadata:
  name: ${app}
spec:
  replicas: ${replicas}
EOF
grep -c . deploy.yaml
grep replicas deploy.yaml
```

Writing a root-owned file: `sudo cat > /etc/x <<EOF` fails because the **redirection is done by your shell**, not
by sudo. Use `sudo tee`:

```bash
sudo tee /etc/myapp.conf >/dev/null <<'EOF'
key=value
EOF
```

## Indented here-docs

```bash run
if true; then
	cat <<-EOF
	these lines are indented with tabs in the source
	and the tabs are stripped
	EOF
fi
```

Many editors convert tabs to spaces, which silently breaks `<<-`. Many teams avoid it for that reason.

## Running code remotely or in another interpreter

```bash
ssh deploy@host 'bash -s' <<'EOF'      # quoted: variables expand on the REMOTE side
set -euo pipefail
cd /srv/app && git pull --ff-only && systemctl restart app
EOF

psql "$DB_URL" <<SQL                   # unquoted: $table filled in locally
SELECT count(*) FROM ${table};
SQL
```

## Here-strings

`cmd <<< "string"` feeds one string (plus a newline) to stdin. No `echo |` pipe, so no subshell for the command:

```bash run
read -r first rest <<< "alpha beta gamma"
echo "first=$first rest=$rest"
tr a-z A-Z <<< "shout"
wc -c <<< "abc"          # 4: here-strings add a trailing newline
IFS=: read -r user _ uid _ <<< "root:x:0:0:root:/root:/bin/bash"
echo "user=$user uid=$uid"
```

## Exercise

Write a here-doc that creates `nginx.conf` containing the three lines below, where `$PORT` and `$ROOT` come from
variables but `$uri` must appear literally (it is an nginx variable). Then print the file.

```text
listen 8080;
root /srv/www;
try_files $uri $uri/ =404;
```

```bash exercise id=nginx
PORT=8080 ROOT=/srv/www
# TODO: cat > nginx.conf <<EOF ...
cat nginx.conf
```

```text expect id=nginx
listen 8080;
root /srv/www;
try_files $uri $uri/ =404;
```

```bash solution id=nginx
PORT=8080 ROOT=/srv/www
cat > nginx.conf <<EOF
listen $PORT;
root $ROOT;
try_files \$uri \$uri/ =404;
EOF
cat nginx.conf
```

## Interview check

**Q: What is the difference between `<<EOF` and `<<'EOF'`?**
> Unquoted, the body undergoes parameter, command and arithmetic expansion. Quoting any part of the delimiter makes the whole body literal. Use quoted for embedded scripts.

**Q: Why does `sudo echo x > /etc/file` fail and what do you do instead?**
> The redirection is performed by your unprivileged shell before sudo runs. Use `echo x | sudo tee /etc/file >/dev/null` (or `tee -a` to append), or `sudo sh -c 'echo x > /etc/file'`.

**Q: What does `<<-` strip?**
> Leading tab characters only, from each body line and the delimiter line. Spaces are not stripped.

**Q: Here-string vs `echo "$x" | cmd`?**
> `cmd <<< "$x"` avoids a pipe and extra process, and when cmd is `read` it runs in the current shell, so the variables survive. Bash implements it with a temp file or pipe; it appends a newline.

**Q: How do you run a local multi-line script on a remote host?**
> `ssh host 'bash -s' < script.sh` or with a quoted here-doc. Pass arguments after `-s`: `ssh host bash -s -- arg1 < script.sh`. Quote carefully: unquoted here-docs expand locally.
