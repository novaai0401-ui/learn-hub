---
title: HOCs, render props and compound components
description: A higher-order component is the decorator pattern for components; render props invert control of rendering; compound components share implicit state.
minutes: 14
objectives:
  - Implement an HOC as a decorator and name its pitfalls
  - Implement render props as inversion of control
  - Choose between HOC, render props, hooks and compound components
---

## Explain it like I'm 10

Three React patterns for sharing behaviour. A higher-order component wraps a component to add something. Render props let the caller decide what to draw. Compound components are a family of pieces that share hidden state.

**Picture it:** a HOC is a phone case that adds a stand to any phone. Render props are a cake tin where you choose the filling: the tin does the shape, you decide what goes in. Compound components are a set of Russian dolls, or a radio-button group, where pieces only make sense together and quietly share which one is selected.

**Tiny example:** `withDefaults(Button, { variant: "primary", size: "md" })` returns a new Button that uses those unless told otherwise. A `Toggle` owns the on/off switching and calls your function with `on`, and you decide whether to draw "[ON]" or a switch. `<Tabs><Tab/><Panel/></Tabs>` share the active tab through context.

**Words to know:**
- **HOC**: higher-order component, a function taking a component and returning a new one.
- **Render prop**: a prop that is a function returning what to render.
- **Inversion of control**: the caller, not the component, decides a key part.
- **Compound components**: related components sharing state implicitly.
- **Context**: React's way to pass data deep without passing props through every level.

Components here are simulated as functions from props to strings, which is exactly what a function
component is minus the JSX. Real React versions are shown in static fences.

## Higher-order components = decorator

An HOC is a function `Component → Component` that wraps the original, adding behaviour while keeping
its props interface: `withAuth`, `withErrorBoundary`, Redux's `connect`, React Router v5's
`withRouter`.

```typescript run
type Component<P> = (props: P) => string;

const withLoading = <P,>(C: Component<P>): Component<P & { loading: boolean }> =>
  (props) => (props.loading ? "<Spinner/>" : C(props));

const withAuth = <P,>(C: Component<P>, roles: string[]): Component<P & { role: string }> =>
  (props) => (roles.includes(props.role) ? C(props) : "<Forbidden/>");

const Report: Component<{ title: string }> = ({ title }) => `<Report ${title}/>`;
const SecureReport = withAuth(withLoading(Report), ["admin"]);   // decorators stack

console.log(SecureReport({ title: "Q3", loading: false, role: "admin" }));
console.log(SecureReport({ title: "Q3", loading: true, role: "admin" }));
console.log(SecureReport({ title: "Q3", loading: false, role: "guest" }));
```

```tsx
function withAuth<P>(Wrapped: React.ComponentType<P>) {
  function WithAuth(props: P) {
    const user = useUser();
    return user ? <Wrapped {...props} /> : <Navigate to="/login" />;
  }
  WithAuth.displayName = `withAuth(${Wrapped.displayName ?? Wrapped.name})`;
  return WithAuth;
}
```

HOC pitfalls: **prop collisions** (two HOCs inject `data`), wrapper hell in DevTools, ref forwarding
(needed `forwardRef` before React 19 made `ref` a normal prop), static methods not copied
(`hoist-non-react-statics`), and **never create an HOC inside render** (a new component type each
render remounts the subtree and loses its state).

## Render props = inversion of control over rendering

The component owns the behaviour; the caller supplies a function that decides what to render.

```typescript run
type Renderer<T> = (state: T) => string;

function Toggle(props: { initial: boolean; children: Renderer<{ on: boolean; toggle(): void }> }) {
  let on = props.initial;
  const api = { get on() { return on; }, toggle() { on = !on; } };
  const first = props.children(api);
  api.toggle();                                // simulate a click
  return `${first} -> ${props.children(api)}`;
}

console.log(Toggle({ initial: false, children: ({ on }) => (on ? "[ON]" : "[off]") }));
console.log(Toggle({ initial: true, children: ({ on }) => `<Switch checked=${on}/>` }));
```

Real examples: Formik's `<Formik>{(form) => ...}</Formik>`, React Router v5 `<Route render>`,
Downshift, TanStack Table's cell renderers, `<Context.Consumer>`.

## Compound components

A parent shares implicit state with children via context; the caller composes the parts freely:

```tsx
<Tabs defaultValue="a">
  <Tabs.List><Tabs.Trigger value="a">A</Tabs.Trigger><Tabs.Trigger value="b">B</Tabs.Trigger></Tabs.List>
  <Tabs.Panel value="a">...</Tabs.Panel>
</Tabs>
```

Radix UI, Reach UI and Headless UI use this; it pairs with **headless components** (behaviour and
accessibility only, styling left to the caller), which are render props or hooks under the hood.

## Choosing

| Need | Prefer |
|---|---|
| Reuse stateful logic | Custom hook |
| Wrap many components with cross-cutting behaviour (error boundary, auth gate, analytics) | HOC, or a wrapper component |
| Caller must control markup while you own behaviour | Render prop or headless hook |
| A family of parts sharing state with flexible layout | Compound components |

Hooks replaced most HOCs and render props because they compose without nesting and without prop
collisions. Error boundaries are the exception: they still require a class component (no hook
equivalent as of React 19).

## Exercise: withDefaults HOC

Write `withDefaults(C, defaults)` returning a component whose props fall back to `defaults` for
missing keys, without mutating the input props.

```typescript exercise id=with-defaults
type Component<P> = (props: P) => string;

function withDefaults<P extends object>(C: Component<P>, defaults: Partial<P>): Component<Partial<P>> {
  return (props) => C(props as P); // TODO
}

const Button: Component<{ label: string; variant: string; size: string }> = (p) => `<Button ${p.variant}/${p.size}>${p.label}`;
const Primary = withDefaults(Button, { variant: "primary", size: "md" });

const props = { label: "Save" };
console.log(Primary(props));
console.log(Primary({ label: "Delete", variant: "danger" }));
console.log(Object.keys(props).join());
```

```text expect id=with-defaults
<Button primary/md>Save
<Button danger/md>Delete
label
```

```typescript solution id=with-defaults
type Component<P> = (props: P) => string;

function withDefaults<P extends object>(C: Component<P>, defaults: Partial<P>): Component<Partial<P>> {
  return (props) => C({ ...defaults, ...props } as P);
}

const Button: Component<{ label: string; variant: string; size: string }> = (p) => `<Button ${p.variant}/${p.size}>${p.label}`;
const Primary = withDefaults(Button, { variant: "primary", size: "md" });

const props = { label: "Save" };
console.log(Primary(props));
console.log(Primary({ label: "Delete", variant: "danger" }));
console.log(Object.keys(props).join());
```

## Interview check

**Q: Which GoF pattern is an HOC?**
> Decorator: it wraps a component, keeps its props contract and adds behaviour, and HOCs stack.

**Q: Why must you never create an HOC inside a render function?**
> Each render produces a new component type, so React unmounts and remounts the subtree, losing state
> and effects. Create HOC-wrapped components once at module level.

**Q: What problems led hooks to replace most HOCs and render props?**
> Wrapper hell, prop name collisions, unclear data origin, ref forwarding and static hoisting issues
> for HOCs; deep nesting ("callback pyramid") for render props. Hooks compose flat.

**Q: What is a render prop in pattern terms?**
> Inversion of control: the component owns state and behaviour and calls a caller-supplied function to
> decide rendering, like a strategy for presentation.

**Q: What are headless and compound components?**
> Headless components provide behaviour and accessibility without markup or styles (via hooks or render
> props); compound components are cooperating parts that share implicit state through context.
