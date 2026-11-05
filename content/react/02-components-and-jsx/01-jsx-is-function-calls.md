---
title: JSX is function calls
description: How JSX compiles, what a React element really is, fragments, children and the rules JSX enforces.
minutes: 12
objectives:
  - Translate JSX to jsx()/createElement calls by hand
  - Describe the shape of a React element object
  - Explain why components must be capitalised and why keys and refs are special
---

## Explain it like I'm 10

JSX looks like HTML inside JavaScript, but it is really a shorter way to write function calls. Each tag becomes a call that creates a small plain object describing what should appear. React reads these objects later to build the screen.

Think of writing a shopping list instead of shopping. "<Button>Save</Button>" is just a note that says "a Button with the text Save". Nothing is bought, or drawn, yet.

Example: <h1 className="title">Hi</h1> becomes a call like jsx("h1", { className: "title", children: "Hi" }), which returns an object { type: "h1", props: {...} }.

**Words to know**
- **JSX**: HTML-like syntax that compiles to function calls.
- **React element**: a plain object describing a piece of UI.
- **Fragment**: a wrapper <>...</> that groups elements without adding a DOM node.
- **children**: the content between a tag's opening and closing parts.
- **JSX transform**: the compiler step that turns tags into calls.

## The transform

```tsx
const el = (
  <ul className="list">
    <Item id={1} label="Milk" />
    {done && <li>All done</li>}
  </ul>
);
```

compiles (classic transform) to

```ts
const el = React.createElement("ul", { className: "list" },
  React.createElement(Item, { id: 1, label: "Milk" }),
  done && React.createElement("li", null, "All done"));
```

The automatic runtime (React 17+) emits `jsx("ul", { className: "list", children: [...] })` instead: `children` goes into props, and `key` is passed as a separate argument.

Rules that fall out of this:
- **Lowercase tag** means a host element string (`"div"`); **Capitalised** means a variable reference (a component). `<item/>` would be the string `"item"`.
- JSX is an **expression**, so one root per expression; use `<>...</>` (a Fragment) to group without a wrapper DOM node. Keyed fragments need `<Fragment key=...>`.
- `{}` takes any expression; statements (`if`, `for`) are not allowed inside, so use ternaries, `&&` and `map`.
- `class` becomes `className`, `for` becomes `htmlFor`, styles are objects, events are camelCase (`onClick`).

## What an element is

An element is an **immutable plain object** describing what to render. Creating one renders nothing.

```ts run
type Props = Record<string, unknown> & { children?: unknown };
type El = { $$typeof: symbol; type: unknown; key: string | null; props: Props };
const REACT_ELEMENT = Symbol.for("react.transitional.element"); // React 19's tag

function createElement(type: unknown, config: Record<string, unknown> | null, ...children: unknown[]): El {
  const { key = null, ...rest } = config ?? {};
  const props: Props = { ...rest };
  if (children.length === 1) props.children = children[0];
  else if (children.length > 1) props.children = children;
  return Object.freeze({ $$typeof: REACT_ELEMENT, type, key: key === null ? null : String(key), props });
}

function Item(p: { label: string }) { return createElement("li", null, p.label); }
const el = createElement("ul", { className: "list" },
  createElement(Item, { key: 1, label: "Milk" }),
  false && createElement("li", null, "never"));

console.log(typeof el.type, el.props.className, (el.props.children as El[]).length);
const first = (el.props.children as El[])[0];
console.log(first.type === Item, first.key, first.props);
```

Points interviewers probe:
- `$$typeof` is a `Symbol`, which JSON cannot carry. That blocks an XSS trick where a server returns JSON that looks like an element.
- `key` (and in React 18 `ref`) are pulled out of props. In React 19 `ref` is an ordinary prop for function components.
- `false`, `null`, `undefined` and `true` render nothing, but **`0` renders "0"**, which is why `{items.length && <List/>}` prints a stray zero.

## Exercise: count rendered text

Write `textOf(node)` that returns the concatenated text a tree would render, following React's rules: strings and numbers render, booleans/null/undefined do not, arrays are flattened, and elements contribute their `props.children`.

```ts exercise id=text-of
type El = { type: string; props: { children?: unknown } };
const h = (type: string, ...children: unknown[]): El => ({ type, props: { children } });

function textOf(node: unknown): string {
  // TODO
  return "";
}

const items: string[] = [];
const tree = h("div", h("h1", "Cart"), items.length && h("ul", "..."), null, true, h("p", "Total: ", 42));
console.log(JSON.stringify(textOf(tree)));
```

```text expect id=text-of
"Cart0Total: 42"
```

```ts solution id=text-of
type El = { type: string; props: { children?: unknown } };
const h = (type: string, ...children: unknown[]): El => ({ type, props: { children } });

function textOf(node: unknown): string {
  if (node === null || node === undefined || typeof node === "boolean") return "";
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(textOf).join("");
  return textOf((node as El).props.children);
}

const items: string[] = [];
const tree = h("div", h("h1", "Cart"), items.length && h("ul", "..."), null, true, h("p", "Total: ", 42));
console.log(JSON.stringify(textOf(tree)));
```

The `0` in the output is the classic bug. Fix in real code with `items.length > 0 && ...`.

## Interview check

**Q: What does JSX compile to?**
> Calls to `jsx`/`jsxs` from `react/jsx-runtime` (or `React.createElement` in the classic transform), producing plain element objects `{ type, key, props }`.

**Q: Why must component names be capitalised?**
> The transform treats lowercase tags as host element strings and capitalised names as identifiers in scope.

**Q: Element vs component vs instance?**
> A component is the function; an element is the immutable description `{type, props}` returned by render; the "instance" is the fiber React keeps for that position in the tree, which holds state and effects.

**Q: Why is `$$typeof` a Symbol?**
> JSON cannot represent Symbols, so injected JSON cannot masquerade as a React element and smuggle arbitrary props such as `dangerouslySetInnerHTML`.

**Q: Why does `{count && <Badge/>}` sometimes render 0?**
> `0 && x` evaluates to `0`, and numbers render as text. Use a boolean condition or a ternary.
