---
title: Objects as hashes
description: Store a record as field/value pairs with HSET, read it back with HGET/HMGET/HGETALL, and update fields without touching the rest.
minutes: 12
objectives:
  - Create and read hashes with HSET, HGET, HMGET, HGETALL, HKEYS, HVALS, HLEN
  - Delete fields with HDEL and understand when the key disappears
  - Explain why partial field updates are safer than rewriting a JSON blob
---

## Explain it like I'm 10

A hash is a small labelled box inside one key, holding field-and-value pairs. It is a natural way to store a record, like a user with a name, age and city.

Think of a student's report card. The card is one thing (the key), but it has rows: Maths: A, Art: B, Music: A. You can change the Art grade without rewriting the whole card.

Tiny example: HSET user:1 name Ana age 10 city Leeds. HGET user:1 name gives Ana. HSET user:1 city York changes only the city. HDEL removes one field. HGETALL returns every pair. All values are strings, so "10" is text until you increment it.

**Words to know**
- **Hash**: a map of fields to values stored under one key.
- **Field**: one label inside a hash, like "name".
- **HSET / HGET**: set fields, or read one field.
- **HMGET / HGETALL**: read several fields, or all of them.
- **HDEL**: delete a field.
- **Partial update**: changing one field without touching the rest.
- **Listpack**: the compact memory format small hashes use, making them cheap.

## A hash is a small map inside a key

`user:1001 → { name: "Ada", email: "...", plan: "pro" }`. Fields and values are strings; there is one
level of nesting only. Hashes are the natural home for an object you update field-by-field.

```redis run
HSET user:1001 name Ada email ada@example.com plan pro
HGET user:1001 name
HMGET user:1001 name plan nickname
HGETALL user:1001
HLEN user:1001
HKEYS user:1001
HVALS user:1001
```

`HSET` returns how many **new** fields were added (Redis 4 made it variadic; `HMSET` is the
legacy form that just returns `OK`). `HGETALL` returns a flat array alternating field, value.
`HMGET` puts `(nil)` in position for missing fields.

> Field order in `HGETALL` is insertion order for small hashes (listpack encoding) but is **not
> guaranteed** for large hashes (hashtable encoding). Never depend on it.

## Partial updates

Updating one field is a single atomic command. No read, no parse, no race with another writer
changing a different field at the same time — the key reason to prefer hashes over JSON strings when
fields change independently.

```redis run
HSET user:1002 email ben@example.com plan pro
HSET user:1002 plan enterprise
HGET user:1002 plan
HEXISTS user:1002 email
HEXISTS user:1002 phone
HSETNX user:1002 phone 555-0100
HSETNX user:1002 phone 555-9999
HGET user:1002 phone
```

The second `HSET` (`plan enterprise`) returned `0`: the field existed, so nothing new was added, but the
value was still overwritten, as the `HGET` shows. `HSETNX` sets a field only if absent — "create default once".

## Deleting fields

`HDEL` returns the number of fields actually removed. When the last field goes, **the key itself is
deleted**; Redis never keeps empty collections. That rule holds for lists, sets and sorted sets too.

```redis run
HSET tmp a 1 b 2
HDEL tmp a zzz
HDEL tmp b
EXISTS tmp
TYPE tmp
```

## Type safety

A key has exactly one type. Running a string command against a hash is a `WRONGTYPE` error, not a
silent conversion.

```redis run
HSET h f v
GET h
HGET h f
```

## Memory note

Small hashes (by default ≤ 128 fields, each ≤ 64 bytes; `hash-max-listpack-entries/value`) are stored
as a compact **listpack** — a single contiguous buffer with no per-entry pointers. That is why
"many small hashes" is a famous Redis memory optimization: a million `user:N` string keys cost far
more than 10,000 hashes of 100 fields each. Once a hash grows past the thresholds it converts
(irreversibly) to a real hashtable.

## Exercise: product record

Create `product:77` with `title` → `Keyboard`, `price` → `49`, `stock` → `12`. Then read `title` and
`price` together, update only the stock to `11`, and print the whole hash.

```redis exercise id=product-record
# TODO: HSET three fields
# TODO: HMGET title price
# TODO: HSET stock 11
# TODO: HGETALL
```

```text expect id=product-record
(integer) 3
1) "Keyboard"
2) "49"
(integer) 0
1) "title"
2) "Keyboard"
3) "price"
4) "49"
5) "stock"
6) "11"
```

```redis solution id=product-record
HSET product:77 title Keyboard price 49 stock 12
HMGET product:77 title price
HSET product:77 stock 11
HGETALL product:77
```

## Exercise: defaults only once

`settings:u5` already has `theme` = `dark`. Apply defaults `theme` = `light` and `lang` = `en` in a way
that never overwrites existing fields; then print the hash length and the theme.

```redis setup
HSET settings:u5 theme dark
```

```redis exercise id=hsetnx-defaults
# TODO: two conditional field sets, then HLEN and HGET theme
```

```text expect id=hsetnx-defaults
(integer) 0
(integer) 1
(integer) 2
"dark"
```

```redis solution id=hsetnx-defaults
HSETNX settings:u5 theme light
HSETNX settings:u5 lang en
HLEN settings:u5
HGET settings:u5 theme
```

## Interview check

- **When would you choose a hash over a string holding JSON?**
  > When fields are read or written independently: `HGET`/`HSET` touch one field atomically with no read-modify-write race and no full-object serialization. JSON strings win when you always treat the object as a unit or need nesting.
- **What does HSET return and why can it be 0 even though the write happened?**
  > The number of fields that did not exist before. Overwriting an existing field writes the value but counts 0 because nothing new was added.
- **What happens to a hash when you HDEL its last field?**
  > The key is removed entirely. Redis never stores empty hashes, lists, sets or sorted sets; `EXISTS` returns 0 and `TYPE` says `none`.
- **Why are many small hashes more memory-efficient than many string keys?**
  > Small hashes are stored as listpacks: one contiguous allocation without per-entry overhead, whereas each top-level key costs a dict entry, a key object and a value object (~50–90 bytes of overhead each).
- **Can you set a TTL on a single hash field?**
  > Historically no — TTLs are per key. Redis 7.4 introduced `HEXPIRE`/`HPEXPIRE` for field-level expiry. Before that you used separate keys or stored the expiry timestamp as a field and checked it in the app.
