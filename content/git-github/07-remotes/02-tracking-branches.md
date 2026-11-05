---
title: Tracking branches, ahead and behind
description: Upstream configuration, @{u} and @{push}, reading ahead/behind counts, status -sb, branch -vv, and setting upstreams automatically.
minutes: 12
objectives:
  - Set and inspect a branch's upstream
  - Compute ahead and behind counts
  - Use @{u} in commands and scripts
---

## Explain it like I'm 10

A tracking branch is your local branch linked to a branch on the remote, so Git can tell you how far apart they are: how many commits you have that it lacks (ahead) and how many it has that you lack (behind).

Think of two pen pals each keeping a numbered diary. If yours has entries 1 to 7 and your pen pal has 1 to 5 plus two different ones, you are "2 ahead and 2 behind": you have diverged.

Tiny example: "git status -sb" shows "main...origin/main [ahead 3, behind 1]". You have three commits to push and one to pull. "git branch -vv" lists this for every branch.

Where the picture stops working: these counts compare against your last fetch, not the live server, so fetch first for fresh numbers.

Words to know:
- **Upstream**: the remote branch your local branch tracks.
- **@{u}**: short name for the upstream branch.
- **@{push}**: the branch you would push to.
- **Ahead / behind**: commits only you have / only the remote has.
- **Diverged**: both ahead and behind at once.
- **push.autoSetupRemote**: a setting that sets the upstream on first push.

## Upstream

A local branch can have an **upstream** (tracking) branch: `branch.<name>.remote` and `branch.<name>.merge` in
config. It is what `git pull`, `git push` (with `push.default=simple`), `git status` ("ahead 2, behind 1") and
`@{u}` refer to.

* `git push -u origin feat` or `git branch --set-upstream-to=origin/feat` sets it.
* `git switch feat` when only `origin/feat` exists creates a local tracking branch automatically (DWIM).
* `push.autoSetupRemote=true` makes the first plain `git push` set it.

## Ahead and behind

"Ahead" = commits in `@{u}..HEAD` (you have, the remote does not). "Behind" = `HEAD..@{u}`.

```bash run
git init -q --bare ../server.git
git clone -q ../server.git me 2>/dev/null; cd me
echo 1 > f; git add f; git commit -qm base; git push -q -u origin main
git clone -q ../../server.git ../other; (cd ../other && echo x > x && git add x && git commit -qm "theirs" && git push -q)
echo 2 >> f; git commit -qam "mine 1"; echo 3 >> f; git commit -qam "mine 2"
git fetch -q
git status -sb | head -1 | sed 's/\.\.\./ -> /'
git rev-list --left-right --count HEAD...@{u}         # ahead<TAB>behind
git for-each-ref --format='%(refname:short) %(upstream:short) %(upstream:track)' refs/heads
echo "incoming:"; git log --format=%s HEAD..@{u}
echo "outgoing:"; git log --format=%s @{u}..HEAD
```

## Diverged

Both ahead and behind means **diverged**: you must merge or rebase before pushing. `git pull --rebase` replays your
2 commits on top of the 1 incoming. `@{push}` is the branch you would push to; it differs from `@{u}` in triangular
workflows (pull from `upstream/main`, push to `origin/feature`).

## Exercise

Clone a server with one commit `base`. Locally, make 3 commits. Print the ahead and behind counts against the
upstream as `ahead=N behind=M`.

```bash exercise id=ahead-behind
git init -q --bare ../server.git
git clone -q ../server.git w 2>/dev/null; cd w
echo 0 > f; git add f; git commit -qm base; git push -q -u origin main
# TODO
```

```text expect id=ahead-behind
ahead=3 behind=0
```

```bash solution id=ahead-behind
git init -q --bare ../server.git
git clone -q ../server.git w 2>/dev/null; cd w
echo 0 > f; git add f; git commit -qm base; git push -q -u origin main
for i in 1 2 3; do echo $i >> f; git commit -qam "c$i"; done
set -- $(git rev-list --left-right --count HEAD...@{u})
echo "ahead=$1 behind=$2"
```

## Interview check

**Q: What does "Your branch is ahead of 'origin/main' by 2 commits" really compare?**
> Your branch vs your local remote-tracking ref `origin/main`, as of the last fetch. If you have not fetched, the remote may have moved and Git does not know.

**Q: How do you see ahead/behind for all branches?**
> `git branch -vv`, or `git for-each-ref --format='%(refname:short) %(upstream:track)' refs/heads`.

**Q: What is `@{u}`?**
> Shorthand for the current branch's upstream, e.g. `origin/main`. `git log @{u}..` = what you would push; `git log ..@{u}` = what you would pull; `git reset --hard @{u}` = discard local commits and match the remote.

**Q: What does `push.default=simple` do?**
> Pushes the current branch to its upstream only if the names match; refuses otherwise. It is the default since Git 2.0 and prevents pushing to the wrong branch.

**Q: A branch shows "[gone]". What happened?**
> Its upstream was deleted on the remote (e.g. after a PR merged) and you fetched with prune. Delete the local branch if its work is merged.

```bash setup
export GIT_CONFIG_GLOBAL=/dev/null GIT_CONFIG_NOSYSTEM=1 GIT_EDITOR=true GIT_PAGER=cat
export GIT_AUTHOR_NAME=Learner GIT_AUTHOR_EMAIL=learner@example.com GIT_COMMITTER_NAME=Learner GIT_COMMITTER_EMAIL=learner@example.com
export GIT_CONFIG_COUNT=4 GIT_CONFIG_KEY_0=core.autocrlf GIT_CONFIG_VALUE_0=false GIT_CONFIG_KEY_1=advice.detachedHead GIT_CONFIG_VALUE_1=false GIT_CONFIG_KEY_2=gc.auto GIT_CONFIG_VALUE_2=0 GIT_CONFIG_KEY_3=init.defaultBranch GIT_CONFIG_VALUE_3=main
mk() { echo "$1" >> "${2:-notes.txt}"; git add -A; git commit -qm "$1"; }
mkdir -p work && cd work
```
