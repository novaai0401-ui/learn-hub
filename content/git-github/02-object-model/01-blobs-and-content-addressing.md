---
title: Blobs and content addressing
description: Rebuild Git's blob hashing from scratch in Python, store a loose object with zlib, and confirm it with git hash-object and cat-file.
minutes: 15
objectives:
  - Compute a blob id by hand ("blob <len>\0" + content, SHA-1)
  - Explain how loose objects are stored under .git/objects
  - Use hash-object, cat-file -t/-s/-p to inspect objects
---

## Explain it like I'm 10

Inside, Git is a big box of labelled jars. The label on each jar is not a name you choose; it is calculated from what is inside. A file's contents stored this way is called a blob.

Think of a fingerprint machine for words. You feed in the text "hello" and it always prints the same long fingerprint code. Feed in "hellO" and you get a completely different code. So if two people have files with the same fingerprint, they have exactly the same contents, and Git only needs to keep one jar.

Tiny example: two folders both contain a file saying "hi". Git stores just one blob, and both folders point to its fingerprint. Change one letter and a new blob with a new fingerprint appears.

Where the picture stops working: real fingerprints can collide in theory; Git's hashes make this so unlikely it is treated as impossible in practice, and newer repositories can use the stronger SHA-256.

Words to know:
- **Blob**: Git's stored copy of one file's contents, with no file name.
- **Hash**: a fixed-length code computed from data; same data, same code.
- **Content addressing**: finding things by the hash of what they contain.
- **SHA-1 / SHA-256**: the two hash recipes Git can use.
- **zlib**: a squeezing method Git uses to store objects smaller.

## Git is a key-value store

At its core Git is a **content-addressable object database**: you give it bytes, it returns a key (the object id),
and the key is a hash of the bytes. Everything else (branches, merges, history) is built on four object types:

| Type | Holds |
|---|---|
| **blob** | file contents (no name, no permissions) |
| **tree** | a directory listing: entries of (mode, name, object id) |
| **commit** | a tree id, parent commit ids, author, committer, message |
| **tag** | an annotated tag: target id, type, tag name, tagger, message |

## How a blob id is computed

The id is `SHA-1( "<type> <size-in-bytes>\0" + content )`. The header makes a blob that contains the text
`"tree 5\0..."` impossible to confuse with a real tree.

```python run
import hashlib, zlib

def object_id(kind: str, data: bytes) -> str:
    header = f"{kind} {len(data)}\0".encode()
    return hashlib.sha1(header + data).hexdigest()

print(object_id("blob", b"hello\n"))
print(object_id("blob", b""))            # the famous empty blob
print(object_id("blob", b"hello"))       # no newline: different bytes, different id

# How Git stores it on disk as a *loose object*:
data = b"hello\n"
oid = object_id("blob", data)
stored = zlib.compress(f"blob {len(data)}\0".encode() + data)
print("path:", f".git/objects/{oid[:2]}/{oid[2:]}")
print("decompressed header:", zlib.decompress(stored).split(b"\0")[0])
```

The first two characters become a directory, so no folder holds millions of files. The file is the zlib-deflated
header plus content.

## The same thing, with real Git

```bash run
git init -q -b main
printf 'hello\n' > greeting.txt
git hash-object greeting.txt            # compute only
oid=$(git hash-object -w greeting.txt)  # -w: write into the object database
find .git/objects -type f | wc -l | tr -d ' '
git cat-file -t "$oid"                  # type
git cat-file -s "$oid"                  # size
git cat-file -p "$oid"                  # pretty-print content
cp greeting.txt copy.txt
[ "$(git hash-object copy.txt)" = "$oid" ] && echo "same content -> same id, stored once"
```

Notice: the id does not depend on the **file name** or timestamps. Renaming a file creates no new blob, and two
identical files anywhere in history share one blob. That is why Git detects renames by *similarity* after the
fact rather than recording them.

## Why SHA-1 is (mostly) fine, and SHA-256

SHA-1 is broken for collision resistance (SHAttered, 2017). Git responded two ways:

1. Since 2.13 it uses **SHA-1DC** (collision detection), which rejects the known attack pattern.
2. It added a **SHA-256** object format (`git init --object-format=sha256`); the next lesson but one covers it.

## Exercise

Write `blob_id(data)` and print the ids of `b"abc"` and `b"Git\n"`. Then print `True` if appending one byte changes
the id (it always should).

```python exercise id=blob-id
import hashlib

def blob_id(data: bytes) -> str:
    # TODO: header "blob <len>\0" + data, SHA-1 hex
    return ""

print(blob_id(b"abc"))
print(blob_id(b"Git\n"))
print(blob_id(b"abc") != blob_id(b"abc!"))
```

```text expect id=blob-id
f2ba8f84ab5c1bce84a7b441cb1959cfc7093b7f
7c89aff95cd31a65842650dce92a028e3e3b30f0
True
```

```python solution id=blob-id
import hashlib

def blob_id(data: bytes) -> str:
    return hashlib.sha1(b"blob %d\0" % len(data) + data).hexdigest()

print(blob_id(b"abc"))
print(blob_id(b"Git\n"))
print(blob_id(b"abc") != blob_id(b"abc!"))
```

Now confirm with Git: write the text `abc` (no newline) to a file and print its blob id and its type.

```bash exercise id=hash-object
git init -q -b main
# TODO: printf 'abc' > f; then git hash-object -w and git cat-file -t
```

```text expect id=hash-object
f2ba8f84ab5c1bce84a7b441cb1959cfc7093b7f
blob
```

```bash solution id=hash-object
git init -q -b main
printf 'abc' > f
oid=$(git hash-object -w f)
echo "$oid"
git cat-file -t "$oid"
```

## Interview check

**Q: How does Git compute an object id?**
> It hashes a header `"<type> <size>\0"` followed by the raw content, with SHA-1 (or SHA-256 in a SHA-256 repository). The id names the object in `.git/objects`; loose objects are zlib-compressed at `objects/xx/yyyy...`.

**Q: Where is a file's name stored?**
> Not in the blob. Names and modes live in the tree object that references the blob. That is why identical content under different names is stored once and renames are detected heuristically.

**Q: Two developers commit the same file contents independently. How many blobs exist after they merge?**
> One. Same bytes, same id. Content addressing deduplicates automatically.

**Q: Is SHA-1 a security problem for Git?**
> Collision attacks exist, but Git uses SHA-1DC, which detects the known collision technique, and supports SHA-256 repositories. Hashes give integrity against accidental corruption and casual tampering; authenticity of *who* made a commit comes from signing, not from hashes.

**Q: What does `git cat-file -p` do?**
> Pretty-prints an object: a blob's content, a tree's entries, a commit's headers and message. `-t` gives the type, `-s` the size; `--batch-check` does it for many objects efficiently.

```bash setup
export GIT_CONFIG_GLOBAL=/dev/null GIT_CONFIG_NOSYSTEM=1 GIT_EDITOR=true GIT_PAGER=cat
export GIT_AUTHOR_NAME=Learner GIT_AUTHOR_EMAIL=learner@example.com GIT_COMMITTER_NAME=Learner GIT_COMMITTER_EMAIL=learner@example.com
export GIT_CONFIG_COUNT=4 GIT_CONFIG_KEY_0=core.autocrlf GIT_CONFIG_VALUE_0=false GIT_CONFIG_KEY_1=advice.detachedHead GIT_CONFIG_VALUE_1=false GIT_CONFIG_KEY_2=gc.auto GIT_CONFIG_VALUE_2=0 GIT_CONFIG_KEY_3=init.defaultBranch GIT_CONFIG_VALUE_3=main
mk() { echo "$1" >> "${2:-notes.txt}"; git add -A; git commit -qm "$1"; }
mkdir -p work && cd work
```
