---
title: Interactive rebase without an editor
description: The rebase todo list (pick, reword, edit, squash, fixup, drop, exec), driving it with GIT_SEQUENCE_EDITOR, fixup! commits with --autosquash, and --exec to test every commit.
minutes: 18
objectives:
  - Read and edit a rebase todo list
  - Squash, reorder, drop and reword commits non-interactively
  - Use commit --fixup with rebase --autosquash and rebase --exec
---

## Explain it like I'm 10

Interactive rebase lets you tidy a set of commits before sharing them: reorder them, merge small ones together, fix messages, or drop ones you do not want. Git gives you a to-do list and follows it top to bottom.

Think of editing a photo album before showing it to your grandparents. You remove the blurry photo, glue two half-photos into one, and rewrite a caption. The album then looks clean and tells the story clearly.

Tiny example: your list says "pick add login", "pick fix typo", "pick add logout". Changing the second line to "fixup" folds the typo fix into "add login". Adding "exec npm test" after each line runs tests after every commit, proving each one works.

Words to know:
- **Todo list**: the editable plan of commits Git will replay.
- **pick / reword / edit**: keep a commit / change its message / pause to change it.
- **squash / fixup**: combine into the previous commit, keeping / discarding the message.
- **drop**: remove a commit.
- **exec**: run a command at that point in the list.
- **GIT_SEQUENCE_EDITOR**: a setting that lets a script edit the todo list instead of you.
- **--autosquash**: automatically place "fixup!" commits next to their target.

## The todo list

`git rebase -i <base>` opens a file listing the commits to replay, oldest first:

```text
pick 1a2b3c4 # add parser
pick 5d6e7f8 # fix typo in parser
pick 9a0b1c2 # add tests
```

You edit the verbs and order, save, and Git executes the list top to bottom.

| Verb | Effect |
|---|---|
| `pick` | use the commit |
| `reword` | use it, edit the message |
| `edit` | use it, then stop so you can amend or split it |
| `squash` | meld into the previous commit, combine messages |
| `fixup` | meld into the previous commit, discard this message (`fixup -C` keeps this one's) |
| `drop` | remove the commit (or delete the line) |
| `exec <cmd>` | run a shell command; stop if it fails |
| `break` | stop here |
| `label`, `reset`, `merge` | used by `--rebase-merges` to recreate merges |

## Driving it from a script

Git opens the todo list with `GIT_SEQUENCE_EDITOR` (falls back to `core.editor`) and commit messages with
`GIT_EDITOR`. Point them at `sed` and the "interactive" rebase becomes scriptable: exactly what our runner needs,
and handy in CI tooling. (The hidden setup sets `GIT_EDITOR=true`, which accepts messages unchanged.)

```bash run
git init -q -b main
mk base
mk "add parser"; mk "fix typo"; mk "add tests"
echo "--- todo list Git would show:"
GIT_SEQUENCE_EDITOR="cat" git rebase -i HEAD~3 2>/dev/null | grep '^pick' | sed 's/pick [0-9a-f]*/pick <id>/'
echo "--- squash 'fix typo' into 'add parser' (fixup keeps the first message):"
GIT_SEQUENCE_EDITOR="sed -i '2s/^pick/fixup/'" git rebase -q -i HEAD~3
git log --format=%s
```

More scripted edits:

```bash run
git init -q -b main
mk base; mk one a.txt; mk two b.txt; mk three c.txt
echo "--- drop 'two':"
GIT_SEQUENCE_EDITOR="sed -i '/ # two$/d'" git rebase -q -i HEAD~3
git log --format=%s
echo "--- reorder (swap the last two):"
GIT_SEQUENCE_EDITOR="sed -i '1{h;d};2G'" git rebase -q -i HEAD~2 >/dev/null
git log --format=%s
echo "--- reword the oldest of the last two:"
GIT_SEQUENCE_EDITOR="sed -i '1s/^pick/reword/'" GIT_EDITOR="sed -i '1s/.*/feat: three, reworded/'" git rebase -q -i HEAD~2 >/dev/null
git log --format=%s
```

Reordering commits that touch the same lines conflicts, exactly as in a hand-edited rebase (each commit here
touches its own file, so it applies cleanly). `sed '1{h;d};2G'` holds line 1 and appends it after line 2.

## fixup! commits and --autosquash

The professional workflow: while working, record fixes **as fixups of the commit they belong to**, then let Git do
the reordering:

```bash
git commit --fixup=<commit>        # creates "fixup! <subject of that commit>"
git commit --fixup=amend:<commit>  # also replaces its message
git commit --squash=<commit>       # "squash! ..." keeps both messages
git rebase -i --autosquash main    # moves each fixup! after its target and marks it fixup
```

`rebase.autoSquash=true` makes it the default. Here we run it with an editor that changes nothing:

```bash run
git init -q -b main
mk base
mk "feat: login" login.txt
mk "feat: logout" logout.txt
echo "check password" >> login.txt; git add -A
git commit -q --fixup=HEAD~1
git log --format=%s
echo "--- after autosquash:"
GIT_SEQUENCE_EDITOR=true git rebase -q -i --autosquash HEAD~3
git log --format=%s
git show --name-only --format= HEAD~1
```

## --exec: prove every commit builds

`git rebase -x "make test" main` inserts `exec make test` after every commit and stops at the first failing one.
Great before opening a PR so that every commit is bisectable.

```bash run
git init -q -b main
mk base
mk "good 1" a.txt; mk "good 2" b.txt; echo FAIL > c.txt; git add -A; git commit -qm "broken"; mk "good 3" d.txt
git rebase -q -x '! grep -q FAIL c.txt 2>/dev/null' HEAD~4 >/dev/null 2>&1 || echo "stopped after: $(git log -1 --format=%s)"
git rebase --abort
```

## Exercise

History: `base`, `feat: api`, `wip`, `wip again`, `feat: ui`. Squash both `wip` commits into `feat: api` (discarding
their messages) using `GIT_SEQUENCE_EDITOR` with sed. Print the history and the count of commits.

```bash exercise id=squash-wip
git init -q -b main
mk base; mk "feat: api" api.txt; mk "wip" api.txt; mk "wip again" api.txt; mk "feat: ui" ui.txt
# TODO
git log --format=%s
git rev-list --count HEAD
```

```text expect id=squash-wip
feat: ui
feat: api
base
3
```

```bash solution id=squash-wip
git init -q -b main
mk base; mk "feat: api" api.txt; mk "wip" api.txt; mk "wip again" api.txt; mk "feat: ui" ui.txt
GIT_SEQUENCE_EDITOR="sed -i '2,3s/^pick/fixup/'" git rebase -q -i HEAD~4
git log --format=%s
git rev-list --count HEAD
```

Autosquash: make a fixup commit for `feat: header` (adding `logo` to `header.txt`), then autosquash. Print the
history and the content of `header.txt`.

```bash exercise id=autosquash
git init -q -b main
mk base; mk "feat: header" header.txt; mk "feat: footer" footer.txt
# TODO: echo logo >> header.txt, commit --fixup, rebase --autosquash
```

```text expect id=autosquash
feat: footer
feat: header
base
feat: header
logo
```

```bash solution id=autosquash
git init -q -b main
mk base; mk "feat: header" header.txt; mk "feat: footer" footer.txt
echo logo >> header.txt; git add header.txt
git commit -q --fixup=HEAD~1
GIT_SEQUENCE_EDITOR=true git rebase -q -i --autosquash HEAD~3
git log --format=%s
cat header.txt
```

## Interview check

**Q: Squash vs fixup?**
> Both meld a commit into the previous one. `squash` combines the messages (opens the editor); `fixup` discards the fixup commit's message. `fixup -C` uses the fixup commit's message instead.

**Q: How do you clean up a branch before opening a PR?**
> `git rebase -i --autosquash origin/main`: fold `fixup!` commits, drop debug commits, reword messages, reorder into a logical story, then run `git rebase -x "<tests>"` to ensure every commit builds. Force-push with `--force-with-lease`.

**Q: How do you split one commit into two?**
> Mark it `edit`, and when the rebase stops: `git reset HEAD~` (mixed), then `git add -p` and commit twice, then `git rebase --continue`.

**Q: How can you automate an interactive rebase?**
> Set `GIT_SEQUENCE_EDITOR` to a script that edits the todo file (sed, a Python script) and `GIT_EDITOR` for messages. Or avoid the todo with `--autosquash` and `--exec`. Tools like git-absorb generate fixups automatically.

**Q: What does `--rebase-merges` do?**
> Preserves merge topology: the todo list gets `label`, `reset` and `merge` commands so merge commits are recreated instead of flattened (the replacement for the removed `--preserve-merges`).

```bash setup
export GIT_CONFIG_GLOBAL=/dev/null GIT_CONFIG_NOSYSTEM=1 GIT_EDITOR=true GIT_PAGER=cat
export GIT_AUTHOR_NAME=Learner GIT_AUTHOR_EMAIL=learner@example.com GIT_COMMITTER_NAME=Learner GIT_COMMITTER_EMAIL=learner@example.com
export GIT_CONFIG_COUNT=4 GIT_CONFIG_KEY_0=core.autocrlf GIT_CONFIG_VALUE_0=false GIT_CONFIG_KEY_1=advice.detachedHead GIT_CONFIG_VALUE_1=false GIT_CONFIG_KEY_2=gc.auto GIT_CONFIG_VALUE_2=0 GIT_CONFIG_KEY_3=init.defaultBranch GIT_CONFIG_VALUE_3=main
mk() { echo "$1" >> "${2:-notes.txt}"; git add -A; git commit -qm "$1"; }
mkdir -p work && cd work
```
