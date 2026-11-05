---
title: Trees, commits and the Merkle DAG
description: Build a tree object and a commit object byte by byte in Python, get the exact ids real Git produces, and see why history is a hash-linked DAG.
minutes: 18
objectives:
  - Serialize a tree (mode, name, raw 20-byte id, sorted) and hash it
  - Serialize a commit (tree, parents, author, committer, message)
  - Explain why changing one file changes every ancestor-dependent id
---

## Explain it like I'm 10

Blobs store file contents, but a project also needs folders, names and history. Git adds two more kinds of objects: trees, which list what is in a folder, and commits, which point to a tree and to the commit before them.

Imagine a scrapbook. Each page (a commit) has a table of contents (a tree) saying which photos (blobs) go where, plus a note saying "this page comes after page 7". Because each page's label is computed from everything on it, including the label of the page before, nobody can quietly change an old page without every later label changing too.

Tiny example: commit C2 points to tree T2 and to parent C1. If someone edits a file inside C1, C1 gets a new id, so C2 would need a new id as well. History is tamper-evident.

Words to know:
- **Tree**: an object listing names, file modes and the ids of blobs or other trees.
- **Commit object**: an object with a tree id, parent id(s), author, committer and message.
- **Parent**: the commit that came just before.
- **Merkle DAG**: a graph where each node's id depends on the ids it points to.
- **DAG**: a graph whose arrows never loop back.

## Tree objects

A tree is a binary list of entries, each `"<mode> <name>\0"` followed by the **raw 20-byte** object id (not hex).
Entries are sorted by name (directories sort as if their name ended in `/`). Modes are limited:

| Mode | Meaning |
|---|---|
| `100644` | regular file |
| `100755` | executable file |
| `120000` | symlink (blob holds the target path) |
| `40000` | subtree (directory) |
| `160000` | gitlink (a submodule commit) |

Git does not store empty directories: a tree with no entries is never referenced from a working-tree path.
That is why people commit `.gitkeep`.

```python run
import hashlib

def oid(kind, data):
    return hashlib.sha1(f"{kind} {len(data)}\0".encode() + data).hexdigest()

def tree(entries):
    # entries: list of (mode, name, hex id); Git sorts trees as if dirs ended with "/"
    key = lambda e: e[1] + ("/" if e[0] == "40000" else "")
    body = b"".join(f"{m} {n}\0".encode() + bytes.fromhex(h) for m, n, h in sorted(entries, key=key))
    return oid("tree", body)

readme = oid("blob", b"hello\n")
app = oid("blob", b"print(1)\n")
src = tree([("100644", "app.py", app)])
root = tree([("100644", "README", readme), ("40000", "src", src)])
print("src tree :", src)
print("root tree:", root)
```

Real Git, same files, gives the same ids (they depend only on content, names and modes):

```bash run
git init -q -b main
printf 'hello\n' > README
mkdir src; printf 'print(1)\n' > src/app.py
git add -A
git write-tree                 # turn the index into tree objects, print the root id
git cat-file -p "$(git write-tree)"
```

## Commit objects

A commit is plain text:

```text
tree <root tree id>
parent <id>            (zero lines for a root commit, two or more for a merge)
author Name <email> <unix-seconds> <tz>
committer Name <email> <unix-seconds> <tz>

message
```

Author = who wrote the change; committer = who last applied it (they differ after a rebase, cherry-pick or `git am`).

```python run
import hashlib

def oid(kind, data):
    return hashlib.sha1(f"{kind} {len(data)}\0".encode() + data).hexdigest()

def commit(tree, parents, msg, who="Learner <learner@example.com>", when="1700000000 +0000"):
    lines = [f"tree {tree}"] + [f"parent {p}" for p in parents]
    lines += [f"author {who} {when}", f"committer {who} {when}", "", msg]
    return oid("commit", ("\n".join(lines) + "\n").encode())

root_tree = "b0240f9722a57cb0ad538c6fc125167b09f4b7f1"   # from the cell above
c1 = commit(root_tree, [], "first")
print(c1)
c2 = commit(root_tree, [c1], "second, same tree")
print(c2 != c1)   # same snapshot, different parent and message -> different commit
```

And with Git, pinning the dates so the result is reproducible:

```bash run
git init -q -b main
printf 'hello\n' > README; mkdir src; printf 'print(1)\n' > src/app.py
git add -A
export GIT_AUTHOR_DATE="1700000000 +0000" GIT_COMMITTER_DATE="1700000000 +0000"
git commit -qm "first"
git rev-parse HEAD
git cat-file -p HEAD
```

## The Merkle DAG

Commits point to parents, never to children. A commit id covers its tree id, which covers every blob id, and its
parent ids, which cover all earlier history. So:

* Editing an old commit (amend, rebase) creates **new** commits with new ids for it and everything after it.
* Two repositories with the same tip id provably have identical history.
* "Rewriting history" is never in-place; old objects remain until garbage-collected (which is why reflog recovery works).

## Exercise

Using the helpers below, build the tree for a single file `a.txt` containing `"A\n"`, then a root commit with message
`init`, then a child commit (same tree) with message `again`. Print the tree id and whether the two commits differ.

```python exercise id=build-commit
import hashlib

def oid(kind, data):
    return hashlib.sha1(f"{kind} {len(data)}\0".encode() + data).hexdigest()

def tree(entries):
    body = b"".join(f"{m} {n}\0".encode() + bytes.fromhex(h) for m, n, h in sorted(entries, key=lambda e: e[1]))
    return oid("tree", body)

def commit(tree_id, parents, msg, who="Learner <learner@example.com>", when="1700000000 +0000"):
    lines = [f"tree {tree_id}"] + [f"parent {p}" for p in parents]
    lines += [f"author {who} {when}", f"committer {who} {when}", "", msg]
    return oid("commit", ("\n".join(lines) + "\n").encode())

# TODO: blob for "A\n", tree with ("100644", "a.txt", blob), c1 = commit(...), c2 = commit(..., [c1], "again")
```

```text expect id=build-commit
11ab7d5124894d58b4852a45c0242e92aea630c9
True
```

```python solution id=build-commit
import hashlib

def oid(kind, data):
    return hashlib.sha1(f"{kind} {len(data)}\0".encode() + data).hexdigest()

def tree(entries):
    body = b"".join(f"{m} {n}\0".encode() + bytes.fromhex(h) for m, n, h in sorted(entries, key=lambda e: e[1]))
    return oid("tree", body)

def commit(tree_id, parents, msg, who="Learner <learner@example.com>", when="1700000000 +0000"):
    lines = [f"tree {tree_id}"] + [f"parent {p}" for p in parents]
    lines += [f"author {who} {when}", f"committer {who} {when}", "", msg]
    return oid("commit", ("\n".join(lines) + "\n").encode())

t = tree([("100644", "a.txt", oid("blob", b"A\n"))])
c1 = commit(t, [], "init")
c2 = commit(t, [c1], "again")
print(t)
print(c1 != c2)
```

Check your tree id with Git: create `a.txt` with `A`, stage it, and print `git write-tree`.

```bash exercise id=write-tree
git init -q -b main
# TODO
```

```text expect id=write-tree
11ab7d5124894d58b4852a45c0242e92aea630c9
```

```bash solution id=write-tree
git init -q -b main
echo A > a.txt
git add a.txt
git write-tree
```

## Interview check

**Q: What is inside a commit object?**
> A tree id (the snapshot), zero or more parent ids, author and committer lines with timestamps and timezones, optional extra headers (like `gpgsig`), a blank line and the message. Nothing about branches.

**Q: Why does amending a commit change its id even if you only change the message?**
> The message is part of the hashed bytes. New bytes, new id. Any descendant must then also be rewritten because its `parent` line changes.

**Q: Why can't Git track empty directories?**
> Directories exist only as tree entries that point to the tree of their contents; the index tracks files, not directories. An empty directory has nothing to record, so the convention is a placeholder like `.gitkeep`.

**Q: Author vs committer?**
> Author wrote the patch; committer applied it. `git rebase`, `cherry-pick` and `am` keep the author and set a new committer and committer date. `git log --format='%an %cn'` shows both.

**Q: What does it mean that history is a DAG?**
> Commits form a directed acyclic graph: edges point from child to parent(s), merges have multiple parents, and cycles are impossible because a commit's id depends on its parents' ids, which must exist first.

```bash setup
export GIT_CONFIG_GLOBAL=/dev/null GIT_CONFIG_NOSYSTEM=1 GIT_EDITOR=true GIT_PAGER=cat
export GIT_AUTHOR_NAME=Learner GIT_AUTHOR_EMAIL=learner@example.com GIT_COMMITTER_NAME=Learner GIT_COMMITTER_EMAIL=learner@example.com
export GIT_CONFIG_COUNT=4 GIT_CONFIG_KEY_0=core.autocrlf GIT_CONFIG_VALUE_0=false GIT_CONFIG_KEY_1=advice.detachedHead GIT_CONFIG_VALUE_1=false GIT_CONFIG_KEY_2=gc.auto GIT_CONFIG_VALUE_2=0 GIT_CONFIG_KEY_3=init.defaultBranch GIT_CONFIG_VALUE_3=main
mk() { echo "$1" >> "${2:-notes.txt}"; git add -A; git commit -qm "$1"; }
mkdir -p work && cd work
```
