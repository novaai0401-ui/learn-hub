---
title: Installing and configuring Git
description: Installing Git on each OS, the system, global, local and worktree config levels, precedence, identity, and the settings every engineer should know.
minutes: 12
objectives:
  - Install Git and check the version
  - Explain config levels and precedence with --show-origin
  - Set identity, default branch, editor, pull behaviour and useful aliases
---

## Explain it like I'm 10

Before you use Git you install it and tell it a few things about you, like your name and email, so every saved change is labelled with its author. Git keeps these settings at different levels, from "the whole computer" down to "just this one project".

Think of house rules. The city has rules, your family has rules, and your bedroom has its own rules. If your bedroom rule says "lights out at 9" and the family rule says "lights out at 10", the bedroom rule wins in your room, because the closest rule wins.

Tiny example: your global setting says your email is sam@home.example, but in the work project you set sam@work.example. Commits in the work project use the work email; everywhere else uses the home one.

Words to know:
- **Config**: a stored setting that changes how Git behaves.
- **System level**: settings for every user on the machine.
- **Global level**: settings for you, in every project.
- **Local level**: settings for one repository only.
- **Worktree level**: settings for one extra checkout of a repository.
- **Precedence**: the rule for which setting wins when two disagree (the most specific one).
- **Identity**: the name and email stamped on your commits.

## Install

| OS | Command |
|---|---|
| Windows | `winget install --id Git.Git -e` (Git for Windows: Git, Git Bash, Git Credential Manager) |
| macOS | `brew install git` (Xcode Command Line Tools ship an older Apple Git) |
| Debian/Ubuntu | `sudo apt install git` |
| Fedora/RHEL | `sudo dnf install git` |

Check with `git --version`. Git 2.5x is current; features in this track (`switch`, `restore`, `--force-with-lease`,
`sparse-checkout`, `maintenance`, SSH signing, `rebase --update-refs`) all exist in 2.38+.

## How this track runs code

Each `bash` cell runs **real Git** in a fresh, empty temporary folder. A hidden setup gives Git a fixed identity
(`Learner <learner@example.com>`), ignores your personal config, and defines one helper:

```bash
mk() { echo "$1" >> "${2:-notes.txt}"; git add -A; git commit -qm "$1"; }   # append a line and commit
```

Output never shows commit ids or dates (they differ on every machine); we print messages, counts and file lists.

## Config levels

| Level | Flag | File | Scope |
|---|---|---|---|
| system | `--system` | `$(prefix)/etc/gitconfig` | every user on the machine |
| global | `--global` | `~/.gitconfig` or `~/.config/git/config` | you |
| local | `--local` (default when writing) | `.git/config` | one repository |
| worktree | `--worktree` | `.git/config.worktree` | one worktree (needs `extensions.worktreeConfig`) |
| command | `git -c k=v`, `GIT_CONFIG_COUNT` env | none | one command |

More specific levels **win** for single-valued keys. Multi-valued keys (like `remote.origin.fetch`) accumulate.
`git config --list --show-origin --show-scope` tells you where each value came from: the first thing to run when
"Git does something weird on my machine". (Git 2.46+ also offers `git config get/set/list` subcommands.)

```bash run
git init -q -b main
git config --local user.name "Repo Override"
git config --local alias.lg "log --oneline --graph"
git config --get user.name
git config --show-scope --get user.name
git config --file custom.ini team.style tabs
git config --file custom.ini --get team.style
git -c user.name="One Shot" config --get user.name
```

## Settings worth knowing

```bash
git config --global user.name  "Ada Lovelace"
git config --global user.email "ada@example.com"
git config --global init.defaultBranch main
git config --global pull.rebase true          # or pull.ff only: never create surprise merge commits
git config --global rebase.autoStash true
git config --global rebase.updateRefs true     # move stacked branches during rebase
git config --global fetch.prune true           # drop remote-tracking refs deleted upstream
git config --global push.autoSetupRemote true  # first push sets upstream
git config --global rerere.enabled true        # remember conflict resolutions
git config --global merge.conflictStyle zdiff3 # show the base in conflict hunks
git config --global core.editor "code --wait"
git config --global diff.algorithm histogram
# Windows: core.autocrlf true; macOS/Linux: core.autocrlf input (see the line-endings lesson)
```

Conditional includes give a different identity per directory, a classic for work vs personal:

```ini
# ~/.gitconfig
[includeIf "gitdir:~/work/"]
    path = ~/.gitconfig-work
```

## Exercise

In a new repo, set a local `user.email` of `dev@team.test` and an alias `st` = `status --short`. Print the email,
then its scope, then run your alias after creating an untracked file `a.txt`.

```bash exercise id=config-levels
git init -q -b main
# TODO
```

```text expect id=config-levels
dev@team.test
local	dev@team.test
?? a.txt
```

```bash solution id=config-levels
git init -q -b main
git config user.email dev@team.test
git config alias.st "status --short"
git config --get user.email
git config --show-scope --get user.email
touch a.txt
git st
```

## Interview check

**Q: A colleague's commits show the wrong email. How do you debug it?**
> Run `git config --show-origin --show-scope user.email` in that repo to see which file sets it. Look for a local override, an `includeIf` that did not match (the `gitdir:` pattern needs a trailing slash), or environment variables like `GIT_AUTHOR_EMAIL`. Fix future commits; past ones need a rewrite on unpushed work (`git rebase -r --exec 'git commit --amend --no-edit --reset-author' <base>`), or a `.mailmap` for display only.

**Q: What is the precedence of Git config levels?**
> system, then global, then local, then worktree, then command line (`-c`, `GIT_CONFIG_*`). The last one read wins for single-valued keys.

**Q: What does `pull.rebase true` change?**
> `git pull` becomes fetch + rebase onto the upstream instead of fetch + merge, so local unpushed commits are replayed on top and no merge commit is created. `pull.ff only` is the stricter alternative: refuse anything that is not a fast-forward.

**Q: What is `rerere`?**
> "Reuse recorded resolution". With `rerere.enabled`, Git records how you resolved a conflict and replays that resolution automatically when the same conflict appears again, for example when repeatedly rebasing a long-lived branch.

**Q: How do you keep work and personal identities separate?**
> Conditional includes: `[includeIf "gitdir:~/work/"] path = ~/.gitconfig-work`, which sets `user.email` and perhaps `user.signingkey`. `hasconfig:remote.*.url:` conditions (Git 2.36+) can switch by remote URL instead.

```bash setup
export GIT_CONFIG_GLOBAL=/dev/null GIT_CONFIG_NOSYSTEM=1 GIT_EDITOR=true GIT_PAGER=cat
export GIT_AUTHOR_NAME=Learner GIT_AUTHOR_EMAIL=learner@example.com GIT_COMMITTER_NAME=Learner GIT_COMMITTER_EMAIL=learner@example.com
export GIT_CONFIG_COUNT=4 GIT_CONFIG_KEY_0=core.autocrlf GIT_CONFIG_VALUE_0=false GIT_CONFIG_KEY_1=advice.detachedHead GIT_CONFIG_VALUE_1=false GIT_CONFIG_KEY_2=gc.auto GIT_CONFIG_VALUE_2=0 GIT_CONFIG_KEY_3=init.defaultBranch GIT_CONFIG_VALUE_3=main
mk() { echo "$1" >> "${2:-notes.txt}"; git add -A; git commit -qm "$1"; }
mkdir -p work && cd work
```
