---
title: RTL setup and the query priority
description: Install React Testing Library from scratch and choose the right query.
minutes: 12
objectives:
  - Set up RTL with Vitest and jest-dom
  - Use the query priority
  - Pick between getBy, queryBy and findBy
---

## Explain it like I'm 10

React Testing Library helps you test React components the way a user sees them: by labels, roles and text, not by inner details. The more your tests look like real use, the more you can trust them. It offers queries in a preferred order.

It is like testing a vending machine. A user does not open it to inspect the wires. They read the labels, press "Cola" and check a cola comes out. Your test should do the same.

Tiny example: find the button by its role and name, "button, Save", rather than by a CSS class like "btn-3". If someone renames the class, the test still passes; if the button text disappears, the test rightly fails.

Words to know:
- React Testing Library: a library for testing React components like a user.
- Query: a function that finds elements on the page.
- Role: what kind of element it is, like button or heading.
- Accessible name: the text a screen reader would announce for an element.
- getBy, queryBy, findBy: query variants that throw, return nothing, or wait.
- Implementation detail: internal code a user never sees.

## The idea

> "The more your tests resemble the way your software is used, the more confidence they can give you." (Kent C. Dodds)

RTL renders into a real DOM (jsdom in unit tests) and gives you queries that find elements as a user or a screen reader
would. There is no `wrapper.state()` and no shallow rendering, so you cannot reach into internals. Enzyme's approach of testing
state tied tests to implementation, and it never properly supported modern React.

## Setup

```bash
npm install -D vitest jsdom @vitejs/plugin-react @testing-library/react @testing-library/dom \
  @testing-library/jest-dom @testing-library/user-event
```

Since RTL 16, `@testing-library/dom` is a peer dependency you install yourself.

```ts
// vitest.config.ts
import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  test: { environment: "jsdom", setupFiles: ["./src/test-setup.ts"] },
});
```

```ts
// src/test-setup.ts
import "@testing-library/jest-dom/vitest";
import { cleanup } from "@testing-library/react";
import { afterEach } from "vitest";

afterEach(() => cleanup()); // needed because globals are off
```

First test:

```tsx
import { render, screen } from "@testing-library/react";
import { expect, test } from "vitest";
import { Hello } from "./Hello";

test("greets", () => {
  render(<Hello name="Ada" />);
  expect(screen.getByRole("heading", { name: "Hello Ada" })).toBeInTheDocument();
});
```

## Query priority

Choose in this order:

1. `getByRole` with a `name`: the accessibility tree. The best default.
2. `getByLabelText`: form fields.
3. `getByPlaceholderText`: only if there is no label.
4. `getByText`: non-interactive content.
5. `getByDisplayValue`: filled-in forms.
6. `getByAltText`, `getByTitle`: images and titles.
7. `getByTestId`: an escape hatch for when nothing else is meaningful.

Using roles also gives you an accessibility check for free: if `getByRole("button")` cannot find your clickable `div`, a
screen-reader user cannot either.

## Query variants

| Variant | No match | Many matches | Async | Use for |
|---|---|---|---|---|
| `getBy` | Throws | Throws | No | Present now |
| `queryBy` | `null` | Throws | No | Asserting absence |
| `findBy` | Rejects after timeout | Rejects | Yes | Appears later |
| `getAllBy`, `queryAllBy`, `findAllBy` | as above | Returns array | | Lists |

```ts run
// The variant semantics, over any list of matches.
function query(items: string[], pred: (s: string) => boolean) {
  const m = items.filter(pred);
  const many = () => { if (m.length > 1) throw new Error("multiple"); };
  return {
    get() { many(); if (!m[0]) throw new Error("none"); return m[0]; },
    query() { many(); return m[0] ?? null; },
  };
}
const items = ["Save", "Cancel", "Cancel"];
console.log(query(items, (s) => s === "Save").get());
console.log(query(items, (s) => s === "Delete").query());
try { query(items, (s) => s === "Cancel").query(); } catch (e) { console.log((e as Error).message); }
```

## Exercise: lint the queries

Give each query a priority score by its prefix: `ByRole` 1, `ByLabelText` 2, `ByText` 4, `ByTestId` 7. Print the queries sorted
best first.

```ts exercise id=prio
const qs = ["getByTestId('x')", "getByText('Hi')", "getByRole('button')", "getByLabelText('Email')"];
// TODO
```

```text expect id=prio
getByRole('button')
getByLabelText('Email')
getByText('Hi')
getByTestId('x')
```

```ts solution id=prio
const qs = ["getByTestId('x')", "getByText('Hi')", "getByRole('button')", "getByLabelText('Email')"];
const score: Record<string, number> = { ByRole: 1, ByLabelText: 2, ByText: 4, ByTestId: 7 };
const of = (q: string) => score[q.match(/By\w+/)![0]];
for (const q of [...qs].sort((a, b) => of(a) - of(b))) console.log(q);
```

## Interview check

**Q: Why not `getByTestId` everywhere?**
> It tells you nothing about what a user perceives, so a test passes even if the button has no label. Reserve it for elements with no accessible identity.

**Q: How do you assert that something is not on the page?**
> `expect(screen.queryByText("x")).not.toBeInTheDocument()`, because `getBy` throws. For something that disappears later, use `waitForElementToBeRemoved` or `waitFor`.

**Q: Why no shallow rendering?**
> It tests a component in a fictional state with fake children, tying the test to composition. Rendering fully tests what ships, and hooks and context work.

**Q: What is `screen` for?**
> It binds queries to `document.body`, so you needn't destructure from `render`, and it also finds portals. Use `within(el)` to scope.

**Q: Does jsdom do layout?**
> No. It has no layout or painting, so it cannot verify visibility from layout, sizes, scroll or real focus-from-click behaviour. Those need a browser.
