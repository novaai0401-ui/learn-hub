---
title: React Testing Library with Jest or Vitest
description: Testing behaviour not implementation, query priority, user-event, async queries, mocking the network with MSW, and testing hooks and Redux-connected components.
minutes: 15
objectives:
  - Write RTL tests that query by role and simulate real user interactions
  - Handle async UI with findBy and waitFor, and mock the network with MSW
  - Test custom hooks and components that use a Redux store
---

## Explain it like I'm 10

React Testing Library tests components the way a person uses them: find a button by its visible name, click it, and check what appears. It avoids testing internal details, so tests keep passing when you refactor. Jest or Vitest run the tests; MSW pretends to be the server.

Think of testing a vending machine. You do not open it up to check the wiring. You press B3 and check a snack comes out.

Example: render <Counter />, find the button named "Add", click it with user-event, and expect the text "Count: 1" to be on screen.

**Words to know**
- **Test runner (Jest / Vitest)**: runs tests and reports results.
- **Query**: a way to find elements, like getByRole or findByText.
- **Query priority**: prefer queries that match how users find things, such as role and label.
- **user-event**: simulates real user interactions like typing and clicking.
- **Async query (findBy)**: waits for an element to appear.
- **MSW (Mock Service Worker)**: intercepts network requests in tests with fake responses.

## Philosophy

"The more your tests resemble the way your software is used, the more confidence they can give you." Test what the user sees and does, not internal state, hook calls or component instances. Enzyme-style shallow rendering is dead (no React 18+ adapter).

## Setup

```ts
// vitest.config.ts
export default defineConfig({ test: { environment: "jsdom", setupFiles: ["./test/setup.ts"], globals: true } });
// test/setup.ts
import "@testing-library/jest-dom/vitest";     // toBeInTheDocument, toHaveValue, toBeDisabled ...
```

Jest is equivalent (`testEnvironment: "jsdom"`, `@testing-library/jest-dom`). Vitest is the common choice for Vite projects; Jest is still standard in many Next.js and older webpack codebases.

## Queries, by priority

1. `getByRole("button", { name: /save/i })`: accessible role and name (the default choice).
2. `getByLabelText`, `getByPlaceholderText`, `getByText`, `getByDisplayValue`.
3. `getByAltText`, `getByTitle`.
4. `getByTestId`: last resort.

Variants: `getBy` (throws if missing), `queryBy` (returns null, for asserting absence), `findBy` (async, retries until found or timeout, default 1000 ms). `*AllBy*` for multiple.

## A component test

```tsx
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

test("adds a todo and clears the input", async () => {
  const user = userEvent.setup();
  render(<TodoApp />);
  const input = screen.getByRole("textbox", { name: /new todo/i });
  await user.type(input, "Write tests");
  await user.click(screen.getByRole("button", { name: /add/i }));
  expect(screen.getByRole("listitem")).toHaveTextContent("Write tests");
  expect(input).toHaveValue("");
});
```

`user-event` simulates full interactions (focus, keydown, input, keyup, click); `fireEvent` dispatches a single DOM event. Prefer `user-event`.

## Async UI and network

```tsx
// MSW intercepts fetch at the network layer: same handlers in tests, Storybook and dev
const server = setupServer(http.get("/api/users/1", () => HttpResponse.json({ id: 1, name: "Ada" })));
beforeAll(() => server.listen()); afterEach(() => server.resetHandlers()); afterAll(() => server.close());

test("shows the user", async () => {
  render(<UserCard id={1} />);
  expect(screen.getByText(/loading/i)).toBeInTheDocument();
  expect(await screen.findByRole("heading", { name: "Ada" })).toBeInTheDocument();
});

test("shows an error", async () => {
  server.use(http.get("/api/users/1", () => new HttpResponse(null, { status: 500 })));
  render(<UserCard id={1} />);
  expect(await screen.findByRole("alert")).toHaveTextContent(/failed/i);
});
```

The "not wrapped in act(...)" warning means state updated after the test stopped waiting; await the resulting UI with `findBy`/`waitFor` instead of wrapping things in `act` by hand. RTL's `render` and user-event already wrap in `act`.

## Hooks and Redux

```tsx
const { result } = renderHook(() => useCounter(5));
act(() => result.current.increment());
expect(result.current.count).toBe(6);

function renderWithStore(ui: ReactElement, preloadedState?: Partial<RootState>) {
  const store = configureStore({ reducer: rootReducer, preloadedState });   // a real store per test
  return { store, ...render(<Provider store={store}>{ui}</Provider>) };
}
```

Redux's own guidance: test connected components with a **real store** and real reducers (integration tests), and unit-test reducers/selectors as pure functions. Do not mock `useSelector`.

## A tiny test runner model

Tests in this environment cannot use Jest, but the mechanics are simple. This model implements `test`, `expect().toBe/toEqual` and a reporter, and runs a few component-logic tests against a pure "screen".

```ts run
type T = { name: string; fn: () => void | Promise<void> };
const tests: T[] = [];
const test = (name: string, fn: T["fn"]) => tests.push({ name, fn });
const deepEqual = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
function expect<V>(actual: V) {
  return {
    toBe: (exp: V) => { if (!Object.is(actual, exp)) throw new Error(`expected ${JSON.stringify(exp)}, got ${JSON.stringify(actual)}`); },
    toEqual: (exp: V) => { if (!deepEqual(actual, exp)) throw new Error(`expected ${JSON.stringify(exp)}, got ${JSON.stringify(actual)}`); },
  };
}
// "Component" as a pure view of state, plus a role-based query
type Node = { role: string; name: string };
const view = (s: { todos: string[] }): Node[] => [{ role: "textbox", name: "New todo" }, { role: "button", name: "Add" }, ...s.todos.map(t => ({ role: "listitem", name: t }))];
const getAllByRole = (nodes: Node[], role: string) => nodes.filter(n => n.role === role);

test("renders empty list", () => expect(getAllByRole(view({ todos: [] }), "listitem").length).toBe(0));
test("renders todos in order", () => expect(getAllByRole(view({ todos: ["a", "b"] }), "listitem").map(n => n.name)).toEqual(["a", "b"]));
test("deliberately failing", () => expect(getAllByRole(view({ todos: [] }), "button").length).toBe(2));

let passed = 0;
for (const t of tests) {
  try { await t.fn(); passed++; console.log(`  ✓ ${t.name}`); }
  catch (e) { console.log(`  ✗ ${t.name}: ${(e as Error).message}`); }
}
console.log(`${passed}/${tests.length} passed`);
```

## Exercise: add toContain and toThrow

Extend the mini `expect` with `toContain(item)` for arrays and `toThrow(message?)` for functions, then run the tests.

```ts exercise id=mini-expect
function expect(actual: any) {
  return {
    toBe(exp: unknown) { if (!Object.is(actual, exp)) throw new Error(`expected ${exp}, got ${actual}`); },
    // TODO: toContain(item) and toThrow(message?)
  } as any;
}
const results: string[] = [];
const run = (name: string, fn: () => void) => { try { fn(); results.push(`pass ${name}`); } catch (e) { results.push(`fail ${name}`); } };
run("contains", () => expect(["a", "b"]).toContain("b"));
run("not contains", () => expect(["a"]).toContain("z"));
run("throws", () => expect(() => { throw new Error("boom!"); }).toThrow("boom"));
run("throws wrong msg", () => expect(() => { throw new Error("other"); }).toThrow("boom"));
run("does not throw", () => expect(() => 1).toThrow());
console.log(results.join(", "));
```

```text expect id=mini-expect
pass contains, fail not contains, pass throws, fail throws wrong msg, fail does not throw
```

```ts solution id=mini-expect
function expect(actual: any) {
  return {
    toBe(exp: unknown) { if (!Object.is(actual, exp)) throw new Error(`expected ${exp}, got ${actual}`); },
    toContain(item: unknown) { if (!actual.includes(item)) throw new Error(`expected to contain ${item}`); },
    toThrow(message?: string) {
      let threw = false;
      try { actual(); } catch (e) {
        threw = true;
        if (message && !String((e as Error).message).includes(message)) throw new Error(`wrong message: ${(e as Error).message}`);
      }
      if (!threw) throw new Error("expected function to throw");
    },
  } as any;
}
const results: string[] = [];
const run = (name: string, fn: () => void) => { try { fn(); results.push(`pass ${name}`); } catch (e) { results.push(`fail ${name}`); } };
run("contains", () => expect(["a", "b"]).toContain("b"));
run("not contains", () => expect(["a"]).toContain("z"));
run("throws", () => expect(() => { throw new Error("boom!"); }).toThrow("boom"));
run("throws wrong msg", () => expect(() => { throw new Error("other"); }).toThrow("boom"));
run("does not throw", () => expect(() => 1).toThrow());
console.log(results.join(", "));
```

## Interview check

**Q: Why query by role instead of test id?**
> Roles and accessible names are how users and assistive tech find elements; tests survive refactors of markup and classes and also verify accessibility. Test ids are invisible to users.

**Q: getBy vs queryBy vs findBy?**
> `getBy` throws if absent (synchronous); `queryBy` returns null (use to assert absence); `findBy` returns a promise that retries until the element appears (async UI).

**Q: How do you fix "not wrapped in act" warnings?**
> Wait for the UI that results from the async update (`await findBy...` or `waitFor`), or make sure the test does not end while updates are pending. Manual `act` is rarely needed with RTL and user-event.

**Q: How do you mock API calls?**
> With MSW at the network level, so components use their real fetching code (fetch, RTK Query, React Query); override handlers per test for error cases.

**Q: How should Redux-connected components be tested?**
> Render them with a real store built from the real reducers and preloaded state, interact via the UI, and assert on the UI. Unit-test reducers and selectors separately as pure functions.
