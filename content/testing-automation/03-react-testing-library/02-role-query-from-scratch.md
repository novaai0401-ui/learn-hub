---
title: Query by role over a fake tree
description: Implicit roles, accessible names, and how getByRole really finds elements.
minutes: 14
objectives:
  - Compute implicit roles
  - Compute an accessible name in priority order
  - Implement getByRole over a tree
---

## Explain it like I'm 10

The getByRole query finds elements by what they are, like button or link, and by their accessible name. This lesson builds a simple version over a pretend page tree to show how it works: working out each element's role, then its name.

It is like a school register. Each child has a role, like monitor or pupil, and a name. Some get their role from their uniform without a badge, an implicit role. Their name can come from a badge on them, or from a label someone else wears that points at them.

Tiny example: a button element has the implicit role button. Its text "Send" becomes its name. An input with no text gets its name from a label "Email" that points to it, so getByRole textbox with name Email finds it.

Words to know:
- getByRole: a query that finds elements by role and name.
- Implicit role: a role an element has by default, like button for a button tag.
- Explicit role: a role set by hand with the role attribute.
- Accessible name: the text that names an element for assistive technology.
- aria-label: an attribute that gives a name directly.
- aria-labelledby: an attribute that names an element using other elements' text.
- Tree: the nested structure of elements on a page.

## How getByRole works

It walks the DOM, computes each element's **role** (explicit `role` attribute, else implicit from the tag), excludes elements
hidden from the accessibility tree, computes the **accessible name** (following the W3C accname spec) and filters.

Name priority, simplified: `aria-labelledby`, then `aria-label`, then an associated `<label>` or `alt`, then text content for
roles that take their name from content, then `title`.

Some implicit roles are conditional: `<a>` is `link` only with `href`; `<input type="checkbox">` is `checkbox`; `<ul>` is
`list`; `<section>` is `region` only when named; `<h1>` to `<h6>` are `heading` with a level.

Worked cell: this is the model of the real algorithm, on a plain-object tree, since cells have no DOM.

```ts run
type N = { tag: string; attrs?: Record<string, string>; text?: string; kids?: N[] };
const implicit = (n: N): string | null => {
  const a = n.attrs ?? {};
  if (a.role) return a.role;
  if (n.tag === "button") return "button";
  if (n.tag === "a") return a.href ? "link" : null;
  if (n.tag === "ul") return "list";
  if (n.tag === "li") return "listitem";
  if (/^h[1-6]$/.test(n.tag)) return "heading";
  if (n.tag === "input") return a.type === "checkbox" ? "checkbox" : "textbox";
  return null;
};
const textOf = (n: N): string => (n.text ?? "") + (n.kids ?? []).map(textOf).join("");
const nameOf = (n: N) => n.attrs?.["aria-label"] ?? (textOf(n) || n.attrs?.title || "");
function* walk(n: N): Generator<N> {
  if (n.attrs?.hidden !== undefined || n.attrs?.["aria-hidden"] === "true") return;
  yield n;
  for (const k of n.kids ?? []) yield* walk(k);
}
const getAllByRole = (root: N, role: string, name?: string) =>
  [...walk(root)].filter((n) => implicit(n) === role && (name === undefined || nameOf(n) === name));

const tree: N = { tag: "main", kids: [
  { tag: "h1", text: "Cart" },
  { tag: "button", text: "Pay" },
  { tag: "button", attrs: { "aria-label": "Close" }, text: "x" },
  { tag: "button", attrs: { hidden: "" }, text: "Secret" },
  { tag: "a", text: "not a link" },
  { tag: "div", attrs: { role: "button" }, kids: [{ tag: "span", text: "Div button" }] },
]};
console.log(getAllByRole(tree, "button").map(nameOf));
console.log(getAllByRole(tree, "button", "Close").length);
console.log(getAllByRole(tree, "link").length);
```

Simplifications here: no `aria-labelledby`, no CSS-based hiding, and no `<label for>`. In RTL, `getByRole` is slower than other
queries because it computes styles for hidden checks. On very large trees, pass `hidden: true` to skip them or scope with `within`.

Useful filters on the real query:

```ts
screen.getByRole("heading", { level: 2, name: /settings/i });
screen.getByRole("checkbox", { checked: true });
screen.getByRole("button", { pressed: true });
screen.getByRole("tab", { selected: true });
```

## Exercise: add aria-labelledby

Extend `nameOf` so that `aria-labelledby="id"` wins and uses the text of the element with that `id` anywhere in the tree. Print the
accessible name of each input.

```ts exercise id=labelledby
type N = { tag: string; attrs?: Record<string, string>; text?: string; kids?: N[] };
const textOf = (n: N): string => (n.text ?? "") + (n.kids ?? []).map(textOf).join("");
const root: N = { tag: "form", kids: [
  { tag: "span", attrs: { id: "lbl" }, text: "Email address" },
  { tag: "input", attrs: { "aria-labelledby": "lbl", "aria-label": "ignored" } },
  { tag: "input", attrs: { "aria-label": "Phone" } },
]};
function nameOf(n: N) {
  // TODO: aria-labelledby first
  return n.attrs?.["aria-label"] ?? textOf(n);
}
for (const k of root.kids!.filter((k) => k.tag === "input")) console.log(nameOf(k));
```

```text expect id=labelledby
Email address
Phone
```

```ts solution id=labelledby
type N = { tag: string; attrs?: Record<string, string>; text?: string; kids?: N[] };
const textOf = (n: N): string => (n.text ?? "") + (n.kids ?? []).map(textOf).join("");
const root: N = { tag: "form", kids: [
  { tag: "span", attrs: { id: "lbl" }, text: "Email address" },
  { tag: "input", attrs: { "aria-labelledby": "lbl", "aria-label": "ignored" } },
  { tag: "input", attrs: { "aria-label": "Phone" } },
]};
const find = (n: N, id: string): N | undefined =>
  n.attrs?.id === id ? n : (n.kids ?? []).map((k) => find(k, id)).find(Boolean);
function nameOf(n: N) {
  const ref = n.attrs?.["aria-labelledby"];
  if (ref) { const t = find(root, ref); if (t) return textOf(t); }
  return n.attrs?.["aria-label"] ?? textOf(n);
}
for (const k of root.kids!.filter((k) => k.tag === "input")) console.log(nameOf(k));
```

## Exercise: fix the failing test

The test looks up a `button`, but the markup is a clickable `div`. In a real project you would fix the component, not the test.
Change the tree so the check passes, using the correct element.

```ts exercise id=divbutton
type N = { tag: string; text: string };
const ui: N = { tag: "div", text: "Save" }; // onClick handler on a div
const role = (n: N) => (n.tag === "button" ? "button" : null);
console.log(role(ui) === "button" && ui.text === "Save" ? "PASS" : "FAIL");
```

```text expect id=divbutton
PASS
```

```ts solution id=divbutton
type N = { tag: string; text: string };
const ui: N = { tag: "button", text: "Save" };
const role = (n: N) => (n.tag === "button" ? "button" : null);
console.log(role(ui) === "button" && ui.text === "Save" ? "PASS" : "FAIL");
```

## Interview check

**Q: What is an accessible name?**
> The string assistive technology announces for an element, computed by the accname algorithm from `aria-labelledby`, `aria-label`, native labelling such as `<label>` or `alt`, content, then `title`.

**Q: Why might `getByRole('button', {name:'Save'})` fail on a visible button?**
> The name differs (an icon button with no label, an `aria-label` overriding the text), an ancestor is `aria-hidden`, or the name is matched exactly when the text has extra words. Use `logRoles` or `screen.debug()`.

**Q: Why is `getByRole` slow and what do you do?**
> Computing roles, names and visibility across the tree needs `getComputedStyle`. Scope with `within`, or pass `hidden: true` when you know it is safe. Don't abandon roles for a few milliseconds.

**Q: When does `<a>` have no link role?**
> With no `href`, it has no corresponding role. That is why click-only anchors are not keyboard accessible either.

**Q: What does `<section>` map to?**
> `region` only if it has an accessible name, otherwise generic.
