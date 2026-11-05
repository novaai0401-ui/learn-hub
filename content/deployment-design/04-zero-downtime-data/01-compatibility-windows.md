---
title: Compatibility windows
description: Why every deploy is a period when versions N and N-1 overlap, across clients, services, messages and schema.
minutes: 11
objectives:
  - Identify every interface that crosses a version boundary
  - Apply tolerant reader and additive-change rules
  - Check whether a change is safe at N and N-1
---

## Explain it like I'm 10

During almost every deploy there is a period when the old version and the new version are both alive at the same time. That period is the compatibility window, and everything that talks between versions must keep working during it.

Think of a school changing its timetable format. For a week, some teachers have the old printout and some have the new one. If the new one renames "Period 3" to "Block C" with no note, teachers using old sheets go to the wrong room. The change must be readable by both groups until everyone has the new sheet.

Tiny example: v2 of an API adds a field "currency". v1 servers still running ignore it, fine. But if v2 removes the field "price", any v1 client or v1 message consumer still expecting "price" breaks. Old mobile apps can stay around for months, so their window is long.

Words to know:
- **Version N / N-1**: the new version and the one before it.
- **Compatibility window**: the time both versions coexist.
- **Backward compatible**: new code still accepts what old code sends.
- **Forward compatible**: old code tolerates what new code sends.
- **Schema**: the agreed shape of data in a database or message.

During any non-recreate rollout, version N and version N-1 run together. They share: the database, caches, queues, other services, and clients. So **each change must work with the neighbouring version, in both directions**, since a rollback reverses the order.

| Interface | Safe | Unsafe |
|---|---|---|
| REST / JSON | Add an optional field | Rename or remove a field |
| Protobuf | Add a field with a new number | Reuse a field number |
| Events (Avro) | Add a field with a default | Change a type |
| Cache | Version the key | Change the value shape under one key |
| Database | Add a nullable column | Rename a column |
| Web client | Keep old chunks and old APIs | Delete assets at deploy |

The cache row catches experienced engineers: N writes a new shape, N-1 reads it and crashes. Prefix keys with a schema version.

**Tolerant reader** (Postel): ignore unknown fields and supply defaults. Also, **deploy consumers before producers** for a new field, and stop producers before removing it.

```js run
const v1Read = o => ({ name: o.name });              // tolerant: ignores extras
console.log(v1Read({ name: "a", nickname: "b" }));
const strict = o => { const extra = Object.keys(o).filter(k => k !== "name"); return extra.length ? "reject" : "ok"; };
console.log(strict({ name: "a", nickname: "b" }));
```

## Exercise: compatible API change

```js exercise id=compat
// Old reader needs: all `required` fields present in new payload fields.
// Return the sorted fields the new version removed that the old reader requires.
function breaks(required, newFields) {
  return []; // TODO
}
console.log(breaks(["id", "name"], ["id", "name", "nick"]).join(",") || "safe");
console.log(breaks(["name", "id", "age"], ["id", "fullName"]).join(",") || "safe");
```

```text expect id=compat
safe
age,name
```

```js solution id=compat
function breaks(required, newFields) {
  return required.filter(f => !newFields.includes(f)).sort();
}
console.log(breaks(["id", "name"], ["id", "name", "nick"]).join(",") || "safe");
console.log(breaks(["name", "id", "age"], ["id", "fullName"]).join(",") || "safe");
```

## Interview check

**Q: Why must N-1 tolerate N's data?**
> Because they run together in a rollout and after a rollback. Anything N writes will be read by N-1.

**Q: How do you remove an API field?**
> Stop readers using it, measure usage to zero, stop writing it, then remove it. Consumers first, always with telemetry.

**Q: How do you handle cache format changes?**
> Version the cache key so versions do not see each other's entries, and warm the new keys.

**Q: How do you handle old browser tabs?**
> Keep older assets on the CDN for a period, keep APIs backward compatible, and prompt refresh on a version mismatch.

**Q: Producer or consumer first for a new event field?**
> Consumer first, tolerating absence, then producer. With a schema registry, enforce compatibility in CI.
