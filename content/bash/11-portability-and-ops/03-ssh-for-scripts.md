---
title: SSH for scripting
description: Keys and agents, ~/.ssh/config, running remote commands and the double-quoting problem, BatchMode and timeouts for automation, scp/rsync, port forwarding and jump hosts, host key checking, and running a command across many hosts.
minutes: 14
objectives:
  - Configure key-based, non-interactive SSH for automation
  - Quote remote commands correctly
  - Fan a command out to many hosts safely
---

## Explain it like I'm 10

SSH lets you log in to another computer securely and run commands there. In scripts, SSH must run without questions, time out cleanly, and pass commands across without mangling them.

Think of sending instructions by courier to a distant office. Your own post room reads the letter first, then the far office reads it again. If you do not seal it carefully, both rooms may "fill in blanks", and the instruction arrives changed. That is the double-quoting problem.

Tiny example: ssh web1 "df -h" runs df on web1. ssh -o BatchMode=yes web1 uptime fails fast instead of waiting for a password. rsync copies only changed files to a server.

Words to know:
- **SSH key**: a pair of files that proves who you are without a password.
- **ssh-agent**: a helper that keeps your unlocked key in memory.
- **~/.ssh/config**: a file of shortcuts and settings for hosts.
- **BatchMode**: never ask the user questions.
- **scp / rsync**: tools for copying files over SSH.
- **Port forwarding / jump host**: sending traffic through SSH, or hopping through one server to reach another.
- **Host key checking**: confirming the server is the one you expect.

There is no SSH server here, so commands are shown statically, and the quoting behaviour is demonstrated by running
the exact string a remote shell would receive through `bash -c`.

## Keys, agent, config

```bash
ssh-keygen -t ed25519 -C "deploy@ci" -f ~/.ssh/deploy_ed25519   # prefer ed25519
ssh-copy-id -i ~/.ssh/deploy_ed25519.pub deploy@web1              # appends to remote ~/.ssh/authorized_keys
chmod 700 ~/.ssh; chmod 600 ~/.ssh/deploy_ed25519 ~/.ssh/config   # sshd refuses loose permissions
eval "$(ssh-agent -s)"; ssh-add ~/.ssh/deploy_ed25519             # unlock once per session
```

```text
# ~/.ssh/config
Host bastion
  HostName bastion.example.com
  User deploy
  IdentityFile ~/.ssh/deploy_ed25519

Host web*
  HostName %h.internal.example.com
  User deploy
  ProxyJump bastion             # hop through the bastion
  ServerAliveInterval 30
  ControlMaster auto            # reuse one TCP connection for many ssh calls
  ControlPath ~/.ssh/cm-%r@%h:%p
  ControlPersist 5m
```

Agent forwarding (`-A`) lets the remote host use your agent: anyone with root there can use your keys while you are
connected. Prefer `ProxyJump`.

## The remote quoting problem

`ssh host cmd args...` **joins** all arguments with spaces into one string and the **remote** shell parses it again.
So your arguments are parsed twice:

```bash run
remote() { bash -c "$*"; }     # simulates: ssh host "$@"  (args joined, then re-parsed)
file="my report.txt"
remote ls -l "$file" 2>&1 | sed 's/^.*cannot access/ls: cannot access/'      # remote sees: ls -l my report.txt
remote "ls -l $(printf '%q' "$file")" 2>&1 | sed 's/^.*cannot access/ls: cannot access/'
remote "printf '[%s]\n' ${file@Q}"
pattern='a;b'
remote "echo searching for ${pattern@Q}"       # the ; is safe once quoted
remote "echo searching for $pattern" 2>&1 | sed 's/^.*b: command not found/b: command not found/'   # unquoted: ; splits commands remotely
```

Rules:
- Quote each argument for the remote shell with `printf %q` or `${var@Q}` (both bash).
- Or send a script on stdin with a **quoted** here-doc and pass values as arguments:
  `ssh host bash -s -- "$env" < deploy_remote.sh`.
- Remember `ssh host` reads stdin: inside a `while read` loop it swallows the rest of the input. Use `ssh -n`
  or `< /dev/null`.

## Options for automation

```bash
ssh -o BatchMode=yes \            # never prompt for passwords: fail instead
    -o ConnectTimeout=5 \
    -o StrictHostKeyChecking=yes \  # pin host keys (pre-populate known_hosts); never "no" in prod
    -n deploy@web1 'systemctl is-active app'
echo "exit: $?"                   # remote command's exit code; 255 = ssh itself failed
```

Exit status of `ssh host cmd` is `cmd`'s status, or 255 for connection/auth errors: distinguish them in scripts.

## Copying files

```bash
scp -r ./dist deploy@web1:/srv/app/          # simple copy (modern scp uses the SFTP protocol)
rsync -az --delete --partial ./dist/ deploy@web1:/srv/app/   # incremental; trailing / = contents
rsync -az --dry-run --itemize-changes ./dist/ web1:/srv/app/ # preview
ssh web1 'tar czf - /var/log/app' > logs.tgz                 # stream through stdout
```

## Tunnels

```bash
ssh -L 5433:db.internal:5432 bastion      # local 5433 -> db:5432 via bastion
ssh -R 8080:localhost:3000 server         # expose local 3000 on server:8080
ssh -D 1080 bastion                       # SOCKS proxy
ssh -fNT -L ... host                      # background, no command, no tty
```

## Many hosts

```bash
hosts=(web1 web2 web3)
for h in "${hosts[@]}"; do
  ssh -n -o BatchMode=yes -o ConnectTimeout=5 "$h" 'uptime' > "out.$h" 2>&1 &
done
wait
for h in "${hosts[@]}"; do printf '%s: %s\n' "$h" "$(cat "out.$h")"; done
# beyond a handful of hosts: pssh / ansible -m shell / an orchestrator
```

## Exercise

Build the command string for `ssh` so the remote shell runs `grep -c PATTERN FILE` with the pattern `error: [0-9]+`
and the file `/var/log/my app.log` intact. Use `printf %q`. Verify by running your string with `bash -c` against a
local file (the path is created for you under the current directory instead of `/var/log`).

```bash exercise id=sshq
mkdir -p var/log
printf 'error: 42\nok\nerror: 7\n' > "var/log/my app.log"
pattern='error: [0-9]+'
file='var/log/my app.log'
cmd=""   # TODO: build a safely quoted 'grep -Ec PATTERN FILE' string
bash -c "$cmd"
```

```text expect id=sshq
2
```

```bash solution id=sshq
mkdir -p var/log
printf 'error: 42\nok\nerror: 7\n' > "var/log/my app.log"
pattern='error: [0-9]+'
file='var/log/my app.log'
printf -v cmd 'grep -Ec %q %q' "$pattern" "$file"
bash -c "$cmd"
```

## Interview check

**Q: Why do arguments with spaces break with `ssh host ls "$dir"`?**
> ssh concatenates its arguments into one string that the remote shell parses again, so local quoting is lost. Quote for the remote side: `ssh host "ls -- $(printf %q "$dir")"`, or pass a script via stdin and the values as arguments.

**Q: Why does a `while read host; do ssh "$host" cmd; done < hosts` loop stop after the first host?**
> ssh reads stdin and consumes the rest of the host list. Use `ssh -n` or `< /dev/null` for the ssh command.

**Q: How do you make SSH safe for unattended scripts?**
> Key-based auth with a dedicated key, `BatchMode=yes` (fail rather than prompt), `ConnectTimeout`, pinned host keys via managed `known_hosts`, least-privilege users, and `authorized_keys` restrictions (`command=`, `from=`, `no-agent-forwarding`).

**Q: What is the risk of agent forwarding?**
> A root user (or attacker) on the remote host can use your forwarded agent socket to authenticate as you to other hosts while you're connected. Use `ProxyJump` instead.

**Q: rsync vs scp?**
> rsync transfers only differences, can resume (`--partial`), delete extraneous files, preserve metadata, and dry-run. scp is a simple full copy. For deployments and backups, rsync.
