---
title: Revalidation strategies and tag design
description: Time-based vs on-demand, path vs tag, read-your-writes, and how to design tags so invalidation is precise.
minutes: 14
objectives:
  - Choose between time-based, path and tag revalidation
  - Design a tag scheme for entities and lists
  - Simulate tag invalidation across cached entries
---

## Explain it like I'm 10

Revalidation is telling Next.js that cached data is out of date. You can do it by time, or on demand right after a change. You can clear a whole path or just entries with a certain tag. Good tag design means clearing exactly what changed, no more and no less, and making sure the person who made a change sees it immediately.

Think of a library with labels on its shelves. If one book about cats is updated, you want to replace only books labelled "cat-42", not the entire animal section.

Example: the price of product 42 changes, so the code calls revalidateTag("product-42", "max"). The /products/42 page and the /home page that shows it (both tagged product-42) refresh; /products/7 stays cached. Adding a new product clears the "products" collection tag instead.

**Words to know**
- **Revalidation**: marking cached data as stale.
- **Time-based**: refresh after a set interval.
- **On-demand**: refresh triggered by code, like after a write.
- **revalidatePath / revalidateTag**: invalidate by route / by tag.
- **Read-your-writes**: the user who made a change sees it straight away.
- **Tag index**: a mapping from tags to cached entries.

## Options

| Need | Use |
|---|---|
| "fresh enough" content, no event source | time-based (`revalidate` / `cacheLife`) |
| CMS publishes a post (webhook) | `revalidateTag("post-<slug>", "max")` in a route handler; `{ expire: 0 }` if stale is unacceptable |
| user edits their own data in a form | `updateTag("user-<id>")` in the Server Action (read-your-writes, 16) |
| "refresh this page for me" without touching caches | `refresh()` in a Server Action (16), `router.refresh()` on the client |
| don't know which data a page uses | `revalidatePath("/blog/[slug]", "page")` (coarse) |
| everything | `revalidatePath("/", "layout")` (very coarse, invalidates every route) |

`revalidatePath` is built on tags: each page gets an implicit path tag, so `revalidatePath` is sugar over
`revalidateTag` with a special tag (stated in the self-hosting docs).

## Tag design

- **Entity tags**: `product-42`. Invalidate when that entity changes.
- **Collection tags**: `products`, `category-shoes`. Invalidate when membership or ordering changes (create, delete, price sort).
- Tag fetches and `use cache` functions with **both** the entity and the collections they belong to.
- Keep tag count per entry small (limits: one `cacheTag()` call accepts up to 128 tags of at most 256 characters; extra or over-long tags are dropped with a warning).
- Multi-tenant: prefix tags with the tenant (`t1:product-42`) or invalidations bleed across tenants.

## Simulation: tag index

```typescript run
type Entry = { key: string; tags: string[]; version: number; stale: boolean };
const entries: Entry[] = [
  { key: "/products", tags: ["products"], version: 1, stale: false },
  { key: "/products/42", tags: ["products", "product-42"], version: 1, stale: false },
  { key: "/products/7", tags: ["products", "product-7"], version: 1, stale: false },
  { key: "/home", tags: ["featured", "product-42"], version: 1, stale: false },
];
function revalidateTag(tag: string) {
  const hit = entries.filter((e) => e.tags.includes(tag));
  hit.forEach((e) => (e.stale = true));
  return hit.map((e) => e.key);
}
console.log("price of 42 changed ->", revalidateTag("product-42"));
entries.forEach((e) => (e.stale = false));
console.log("new product added   ->", revalidateTag("products"));
```

## Exercise: minimal tags for a mutation

Given a mutation, return the tags to invalidate: `update` on an entity invalidates its entity tag only;
`create` and `delete` invalidate the entity tag plus the collection tag `<type>s`; a change of `category`
also invalidates `category-<old>` and `category-<new>`. Return them sorted.

```typescript exercise id=tags-for-mutation
type Mut = { op: "create" | "update" | "delete"; type: string; id: string; category?: { from?: string; to?: string } };
function tagsFor(m: Mut): string[] {
  // TODO
  return [];
}
console.log(tagsFor({ op: "update", type: "product", id: "42" }).join(" "));
console.log(tagsFor({ op: "create", type: "product", id: "99" }).join(" "));
console.log(tagsFor({ op: "update", type: "product", id: "42", category: { from: "shoes", to: "boots" } }).join(" "));
```

```text expect id=tags-for-mutation
product-42
product-99 products
category-boots category-shoes product-42
```

```typescript solution id=tags-for-mutation
type Mut = { op: "create" | "update" | "delete"; type: string; id: string; category?: { from?: string; to?: string } };
function tagsFor(m: Mut): string[] {
  const t = new Set<string>([`${m.type}-${m.id}`]);
  if (m.op !== "update") t.add(`${m.type}s`);
  if (m.category?.from) t.add(`category-${m.category.from}`);
  if (m.category?.to) t.add(`category-${m.category.to}`);
  return [...t].sort();
}
console.log(tagsFor({ op: "update", type: "product", id: "42" }).join(" "));
console.log(tagsFor({ op: "create", type: "product", id: "99" }).join(" "));
console.log(tagsFor({ op: "update", type: "product", id: "42", category: { from: "shoes", to: "boots" } }).join(" "));
```

## Interview check

**Q: Path or tag revalidation?**
> Tags, when you know which data changed: precise and independent of which pages render it. Paths are a fallback when data-to-page mapping is unknown; `revalidatePath("/", "layout")` is a sledgehammer.

**Q: What does `updateTag` give you that `revalidateTag` does not?**
> Read-your-writes: the tagged data is expired and refreshed within the same Server Action request, so the response the user gets already contains their change. `revalidateTag(tag, "max")` would let them see stale data once.

**Q: Why is the one-argument `revalidateTag(tag)` flagged in 16?**
> It is deprecated; 16 requires a cacheLife profile as the second argument (`"max"` recommended for SWR). The single-arg form behaves like `{ expire: 0 }`.

**Q: How do you revalidate from an external CMS securely?**
> A POST route handler that checks a shared secret or HMAC signature, parses the payload, and calls `revalidateTag` for the affected tags; never accept arbitrary paths or tags from the request without allow-listing.

**Q: How do tags work when you run several pods?**
> By default a tag invalidation only affects the instance that received it. You need a shared cache handler with a tag index, and in 16 the `refreshTags()` hook of `cacheHandlers` to sync invalidations from shared storage before each request.
