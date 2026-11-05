---
title: Typing React components and props
description: Props types, children, defaults, event handlers, ComponentProps, polymorphic props and discriminated props.
minutes: 13
objectives:
  - Type function components, children and event handlers
  - Reuse native element props with ComponentProps and ComponentPropsWithoutRef
  - Model mutually exclusive props with discriminated unions
---

## Explain it like I'm 10

React components are functions that receive props, a bundle of inputs, and return what to show. TypeScript describes those props so mistakes like a missing title or a wrong type are caught as you write. It also types children, event handlers, and props whose allowed set depends on another prop.

Think of an order form for a cake. Flavour is required; message is optional. If you tick "delivery", an address box becomes required.

Example: Button({ label, onClick }: { label: string; onClick: () => void }). Writing <Button /> without label is an error.

**Words to know**
- **Props**: the inputs passed to a component.
- **children**: the content placed between a component's tags.
- **Event handler type**: like React.MouseEvent for an onClick function.
- **ComponentProps**: a helper to get the props type of an existing component or element.
- **Discriminated props**: props that are a tagged union, so one prop decides which others are allowed.
- **Polymorphic as prop**: lets a component render as a different element with matching props.

> React is not loaded in this runtime, so component code is shown statically. The runnable cells
> exercise the same types with plain functions.

## Props and children

```tsx
type ButtonProps = {
  variant?: "primary" | "ghost";
  onClick?: (e: React.MouseEvent<HTMLButtonElement>) => void;
  children: React.ReactNode;              // anything renderable
};

function Button({ variant = "primary", onClick, children }: ButtonProps) {
  return <button className={variant} onClick={onClick}>{children}</button>;
}

// Extend native props instead of re-listing them:
type InputProps = React.ComponentPropsWithoutRef<"input"> & { label: string };
function Input({ label, ...rest }: InputProps) {
  return <label>{label}<input {...rest} /></label>;
}

const onChange = (e: React.ChangeEvent<HTMLInputElement>) => console.log(e.target.value);
```

* Prefer a plain function with typed props over `React.FC`; since React 18, `FC` no longer adds
  `children` implicitly, and the plain form handles generics better.
* `React.ReactNode` (what you can render) vs `React.ReactElement` (the result of JSX) vs
  `JSX.Element`.
* `ComponentProps<typeof MyComp>` extracts props of an existing component.

## Discriminated props

"Either `href` (renders `<a>`) or `onClick` (renders `<button>`), never both":

```typescript run
type LinkProps = { as: "link"; href: string; external?: boolean };
type ActionProps = { as: "button"; onClick: () => string };
type SmartButtonProps = { label: string } & (LinkProps | ActionProps);

// Runtime stand-in for the component: returns the markup it would render
function render(p: SmartButtonProps): string {
  if (p.as === "link") {
    return `<a href="${p.href}"${p.external ? ' target="_blank"' : ""}>${p.label}</a>`;
  }
  return `<button>${p.label}:${p.onClick()}</button>`;
}

console.log(render({ as: "link", href: "/docs", label: "Docs", external: true }));
console.log(render({ as: "button", onClick: () => "clicked", label: "Go" }));
// render({ as: "link", onClick: () => "", label: "x" }); // error: 'href' is missing
```

## Polymorphic `as` prop (static)

```tsx
type BoxProps<C extends React.ElementType> = {
  as?: C;
  children?: React.ReactNode;
} & Omit<React.ComponentPropsWithoutRef<C>, "as" | "children">;

function Box<C extends React.ElementType = "div">({ as, ...rest }: BoxProps<C>) {
  const Comp = as ?? "div";
  return <Comp {...rest} />;
}

<Box as="a" href="/x" />;     // ok: href is an <a> prop
<Box as="span" href="/x" />;  // error: 'href' does not exist on span props
```

## Exercise: variant class names

Implement `classFor` returning the class string. `Variant` is a union; use a `Record<Variant, string>`
so adding a variant without a class is a compile error.

```typescript exercise id=variant-classes
type Variant = "primary" | "danger" | "ghost";
type Size = "sm" | "lg";
type Props = { variant?: Variant; size?: Size; disabled?: boolean };

const variantClass: Record<Variant, string> = { primary: "bg-blue", danger: "bg-red", ghost: "bg-none" };

function classFor({ variant = "primary", size = "sm", disabled = false }: Props): string {
  // TODO: "btn <variantClass> btn-<size>" plus " is-disabled" when disabled
  return "btn";
}

console.log(classFor({}));
console.log(classFor({ variant: "danger", size: "lg", disabled: true }));
```

```text expect id=variant-classes
btn bg-blue btn-sm
btn bg-red btn-lg is-disabled
```

```typescript solution id=variant-classes
type Variant = "primary" | "danger" | "ghost";
type Size = "sm" | "lg";
type Props = { variant?: Variant; size?: Size; disabled?: boolean };

const variantClass: Record<Variant, string> = { primary: "bg-blue", danger: "bg-red", ghost: "bg-none" };

function classFor({ variant = "primary", size = "sm", disabled = false }: Props): string {
  return `btn ${variantClass[variant]} btn-${size}${disabled ? " is-disabled" : ""}`;
}

console.log(classFor({}));
console.log(classFor({ variant: "danger", size: "lg", disabled: true }));
```

## Exercise: typed form field updater

A form handler typed with `keyof`: `update(state, name, value)` must only accept a value matching
the field's type, and return a **new** object.

```typescript exercise id=form-update
type Form = { email: string; age: number; subscribe: boolean };

function update<K extends keyof Form>(state: Form, name: K, value: Form[K]): Form {
  // TODO: immutable update
  return state;
}

const s0: Form = { email: "", age: 0, subscribe: false };
const s1 = update(update(s0, "email", "a@b.c"), "subscribe", true);
// update(s0, "age", "10"); // error TS2345: 'string' is not assignable to 'number'
console.log(s0 === s1, s0.email === "");
console.log(s1);
```

```text expect id=form-update
false true
{
  "email": "a@b.c",
  "age": 0,
  "subscribe": true
}
```

```typescript solution id=form-update
type Form = { email: string; age: number; subscribe: boolean };

function update<K extends keyof Form>(state: Form, name: K, value: Form[K]): Form {
  return { ...state, [name]: value };
}

const s0: Form = { email: "", age: 0, subscribe: false };
const s1 = update(update(s0, "email", "a@b.c"), "subscribe", true);
console.log(s0 === s1, s0.email === "");
console.log(s1);
```

## Interview check

**Q: `React.FC` or a plain function?**
> Plain function with typed props is the common recommendation: explicit `children`, works with
> generic components, no implicit return type quirks. `FC` is fine but adds little.

**Q: `ReactNode` vs `ReactElement`?**
> `ReactNode` is anything renderable (string, number, null, arrays, elements); use it for `children`.
> `ReactElement` is a JSX element object only.

**Q: How do you accept all native `<button>` props plus your own?**
> `React.ComponentPropsWithoutRef<"button"> & MyProps` (or `ComponentPropsWithRef` when forwarding a
> ref). `Omit` the keys you redefine.

**Q: How do you make two props mutually exclusive?**
> A discriminated union of prop shapes, or `{ a: string; b?: never } | { a?: never; b: string }`.
