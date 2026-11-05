---
title: Normalized state with createEntityAdapter
description: Why nested API data should be normalised into ids and entities, and a working entity adapter with CRUD, sorting and selectors.
minutes: 14
objectives:
  - Normalise nested data into lookup tables
  - Implement addMany, upsertOne, updateOne, removeOne and sorted ids
  - Use adapter selectors and explain why they keep renders cheap
---

## Explain it like I'm 10

Server data often arrives nested: posts containing authors containing more data. Storing it that way means the same author is copied in many places. Normalising stores each kind of thing once, in a table keyed by id, plus a list of ids for order. createEntityAdapter gives ready-made functions to add, update, remove and select these items.

Think of a school register. Instead of writing a pupil's full details on every class list, you keep one record per pupil by ID, and class lists just contain IDs.

Example: { ids: [1, 2], entities: { 1: { id: 1, name: "Ana" }, 2: { id: 2, name: "Leo" } } }. Updating Ana means changing one entry, and every list that refers to id 1 sees it.

**Words to know**
- **Normalisation**: storing each entity once, referenced by id.
- **Entity**: one record, like a user or a post.
- **ids / entities**: the ordered list of ids and the lookup table.
- **createEntityAdapter**: generates CRUD reducers and selectors for this shape.
- **CRUD**: create, read, update, delete.

## Why normalise

API responses are nested: a post contains its author and comments, comments contain authors. Storing them as-is duplicates the same user in many places; updating a name means finding every copy, and lookups are O(n).

Normalised shape (like database tables):

```ts
{
  users:    { ids: ["u1", "u2"], entities: { u1: { id: "u1", name: "Ada" }, u2: {...} } },
  posts:    { ids: ["p1"], entities: { p1: { id: "p1", authorId: "u1", commentIds: ["c1"] } } },
  comments: { ids: ["c1"], entities: { c1: { id: "c1", authorId: "u2", body: "..." } } },
}
```

Rules: each entity type in its own table; reference by id; `ids` keeps order. Libraries such as `normalizr` do the flattening.

## createEntityAdapter

```ts
const usersAdapter = createEntityAdapter<User>({ sortComparer: (a, b) => a.name.localeCompare(b.name) });  // RTK 2: selectId optional, default e => e.id
const usersSlice = createSlice({
  name: "users",
  initialState: usersAdapter.getInitialState({ loading: false }),
  reducers: { userAdded: usersAdapter.addOne, userUpdated: usersAdapter.updateOne, userRemoved: usersAdapter.removeOne },
  extraReducers: b => b.addCase(fetchUsers.fulfilled, usersAdapter.setAll),
});
export const { selectAll: selectAllUsers, selectById: selectUserById } = usersAdapter.getSelectors((s: RootState) => s.users);
```

CRUD methods: `addOne/addMany`, `setOne/setMany/setAll`, `upsertOne/upsertMany` (shallow merge if exists), `updateOne/updateMany` (`{ id, changes }`), `removeOne/removeMany/removeAll`. They work as case reducers or as helpers inside Immer reducers.

## A working adapter

```ts run
type EntityState<T> = { ids: string[]; entities: Record<string, T> };
function createEntityAdapter<T extends { id: string }>(opts: { sortComparer?: (a: T, b: T) => number } = {}) {
  const sort = (s: EntityState<T>): EntityState<T> =>
    opts.sortComparer ? { ...s, ids: [...s.ids].sort((a, b) => opts.sortComparer!(s.entities[a], s.entities[b])) } : s;
  const addMany = (s: EntityState<T>, items: T[]): EntityState<T> => {
    const fresh = items.filter(i => !(i.id in s.entities));
    if (!fresh.length) return s;
    return sort({ ids: [...s.ids, ...fresh.map(i => i.id)], entities: { ...s.entities, ...Object.fromEntries(fresh.map(i => [i.id, i])) } });
  };
  return {
    getInitialState: (): EntityState<T> => ({ ids: [], entities: {} }),
    addMany,
    addOne: (s: EntityState<T>, item: T) => addMany(s, [item]),
    upsertOne: (s: EntityState<T>, item: T) =>
      item.id in s.entities ? sort({ ...s, entities: { ...s.entities, [item.id]: { ...s.entities[item.id], ...item } } }) : addMany(s, [item]),
    updateOne: (s: EntityState<T>, u: { id: string; changes: Partial<T> }) =>
      u.id in s.entities ? sort({ ...s, entities: { ...s.entities, [u.id]: { ...s.entities[u.id], ...u.changes } } }) : s,
    removeOne: (s: EntityState<T>, id: string) => {
      if (!(id in s.entities)) return s;
      const { [id]: _gone, ...rest } = s.entities;
      return { ids: s.ids.filter(x => x !== id), entities: rest };
    },
    getSelectors: () => ({
      selectAll: (s: EntityState<T>) => s.ids.map(id => s.entities[id]),
      selectById: (s: EntityState<T>, id: string) => s.entities[id],
      selectTotal: (s: EntityState<T>) => s.ids.length,
    }),
  };
}

type User = { id: string; name: string; role?: string };
const users = createEntityAdapter<User>({ sortComparer: (a, b) => a.name.localeCompare(b.name) });
let s = users.getInitialState();
s = users.addMany(s, [{ id: "u2", name: "Grace" }, { id: "u1", name: "Linus" }, { id: "u3", name: "Ada" }]);
s = users.updateOne(s, { id: "u1", changes: { name: "Barbara" } });
s = users.upsertOne(s, { id: "u2", name: "Grace", role: "admin" });
s = users.removeOne(s, "u3");
const sel = users.getSelectors();
console.log(s.ids.join(","), "|", sel.selectAll(s).map(u => u.name + (u.role ? `(${u.role})` : "")).join(", "), "| total:", sel.selectTotal(s));
```

Simplification: RTK's `selectAll` is memoised with `createSelector`, its methods are Immer-aware, and with a `sortComparer` it maintains sorted order by merging rather than resorting everything.

## Exercise: normalise a response

Write `normalize(posts)` that turns nested posts with embedded `author` objects into `{ posts: { ids, entities }, users: { ids, entities } }`, replacing `author` with `authorId` and deduplicating users.

```ts exercise id=normalize
type Raw = { id: string; title: string; author: { id: string; name: string } };
function normalize(posts: Raw[]) {
  // TODO
  return { posts: { ids: [] as string[], entities: {} as Record<string, unknown> }, users: { ids: [] as string[], entities: {} as Record<string, unknown> } };
}
const out = normalize([
  { id: "p1", title: "Hooks", author: { id: "u1", name: "Ada" } },
  { id: "p2", title: "Fiber", author: { id: "u2", name: "Grace" } },
  { id: "p3", title: "RTK", author: { id: "u1", name: "Ada" } },
]);
console.log(JSON.stringify(out.posts.entities.p3), out.users.ids.join(","));
```

```text expect id=normalize
{"id":"p3","title":"RTK","authorId":"u1"} u1,u2
```

```ts solution id=normalize
type Raw = { id: string; title: string; author: { id: string; name: string } };
function normalize(posts: Raw[]) {
  const out = { posts: { ids: [] as string[], entities: {} as Record<string, unknown> }, users: { ids: [] as string[], entities: {} as Record<string, unknown> } };
  for (const { author, ...post } of posts) {
    out.posts.ids.push(post.id);
    out.posts.entities[post.id] = { ...post, authorId: author.id };
    if (!(author.id in out.users.entities)) {
      out.users.ids.push(author.id);
      out.users.entities[author.id] = author;
    }
  }
  return out;
}
const out = normalize([
  { id: "p1", title: "Hooks", author: { id: "u1", name: "Ada" } },
  { id: "p2", title: "Fiber", author: { id: "u2", name: "Grace" } },
  { id: "p3", title: "RTK", author: { id: "u1", name: "Ada" } },
]);
console.log(JSON.stringify(out.posts.entities.p3), out.users.ids.join(","));
```

## Interview check

**Q: Why normalise Redux state?**
> One copy per entity (updates touch one place), O(1) lookups by id, smaller and more targeted re-renders (components select by id), and simpler reducers.

**Q: What does createEntityAdapter give you?**
> A standard `{ ids, entities }` shape, prebuilt CRUD case reducers, optional sorted ids via `sortComparer`, and memoised selectors (`selectAll`, `selectById`, `selectIds`, `selectTotal`).

**Q: upsertOne vs setOne vs updateOne?**
> `setOne` replaces or adds the whole entity; `upsertOne` adds it or shallow-merges into the existing one; `updateOne` only merges `changes` into an existing entity and does nothing if absent.

**Q: How does normalisation help rendering lists?**
> A list component selects only `ids` (stable unless membership/order changes) and each row selects its entity by id, so editing one item re-renders one row.

**Q: Do you need to normalise with RTK Query?**
> Usually not: RTK Query caches per endpoint and argument. Normalise when the same entities appear in many queries and must stay consistent, or use tag invalidation to refetch.
