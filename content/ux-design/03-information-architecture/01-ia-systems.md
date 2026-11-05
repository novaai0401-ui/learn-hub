---
title: The four IA systems
description: Organisation, labelling, navigation and search, plus URLs and mental models.
minutes: 12
objectives:
  - Name the four IA systems
  - Compare navigation patterns
  - Decide between broad and deep hierarchies
---

## Explain it like I'm 10

Information architecture is how content is organised and labelled so people can find things. It has four parts: how things are grouped, what they are called, how you move around, and how you search. Good structure matches the way users think.

It is like a library. Books are grouped by subject. Shelves have clear signs. There are aisles and a map to walk through. And there is a catalogue computer to search. If the signs use words visitors do not know, they get lost.

Tiny example: a shop labels a menu "Solutions" when users look for "Products". Renaming it helps. A menu with 7 clear top items, each with a few under it, is usually easier than 2 items with 30 hidden below each.

Words to know:
- Information architecture: organising and labelling content so it can be found.
- Organisation system: how content is grouped.
- Labelling system: the names used for groups and links.
- Navigation system: menus and links for moving around.
- Search system: how people search content.
- Mental model: a user's own picture of how something works.
- Breadth and depth: how many items per level versus how many levels.

## Four systems

Rosenfeld and Morville's *Information Architecture* names four systems:

| System | Question | Examples |
|---|---|---|
| Organisation | How is it grouped | Topic, task, audience, alphabetical, chronological |
| Labelling | What is it called | Menu terms, headings, link text |
| Navigation | How do I move | Global nav, breadcrumbs, tabs, faceted filters |
| Search | How do I look it up | Query box, autocomplete, zero-result recovery |

**Mental models** matter: structure should follow how users think, and never your org chart. A site with
"Divisions" as a menu has shipped its org chart. Use users' words, which you find in interviews, search
logs and support tickets.

## Breadth and depth

Each menu level adds a decision; each extra item adds scanning. Research generally favours moderate breadth
with fewer levels over deep trees. For a site with N pages, a uniform tree of branching factor b needs
about `log_b(N)` levels.

```js run
const depth = (pages, b) => Math.ceil(Math.log(pages) / Math.log(b));
for (const b of [3, 5, 8, 12]) console.log(`b=${b}: ${depth(1000, b)} levels`);
```

**Navigation patterns**: top bar for few top-level items; side nav for many sections in apps; bottom tabs for
3 to 5 mobile destinations; hamburger reduces discoverability, so reserve it for secondary items; breadcrumbs
for hierarchy; facets for large catalogues. URLs are IA too: stable, readable, shareable.

## Exercise

```js exercise id=depth
// Breadcrumb trail for a node, from the root, using a parent map.
const parent = { shoes: "men", men: "shop", shop: null };
function trail(node) {
  return [];
}
console.log(trail("shoes").join(" / "));
```

```text expect id=depth
shop / men / shoes
```

```js solution id=depth
const parent = { shoes: "men", men: "shop", shop: null };
function trail(node) {
  const out = [];
  for (let n = node; n; n = parent[n]) out.unshift(n);
  return out;
}
console.log(trail("shoes").join(" / "));
```

## Interview check

**Q: What is information architecture?**

> The structure of content: how it is organised, labelled, navigated and searched.

**Q: Hamburger menu, yes or no?**

> Hidden navigation is used less. Show primary destinations on mobile with bottom tabs, and use a hamburger for the secondary set.

**Q: How do you handle zero search results?**

> Never a dead end: show corrections, relaxed filters, popular items, and log the query as research.

**Q: Why not mirror the org chart?**

> Users do not know it. They think by task.

**Q: Front-end implications of IA?**

> Route structure, URLs, deep links, filter state in query strings, and breadcrumb markup.

