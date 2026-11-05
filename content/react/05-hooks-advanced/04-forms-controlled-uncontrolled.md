---
title: Forms, controlled and uncontrolled
description: Controlled inputs, uncontrolled inputs with refs and FormData, validation, form libraries, and React 19 form actions.
minutes: 13
objectives:
  - Contrast controlled and uncontrolled inputs and their trade-offs
  - Avoid the controlled/uncontrolled switch warning
  - Validate forms with a pure function and know when to reach for a library
---

## Explain it like I'm 10

There are two ways to handle form inputs in React. Controlled: React state holds the value, and every keystroke updates it. Uncontrolled: the input keeps its own value, and you read it when needed, for example when the form is submitted. The lesson covers when to use each, validation, and newer form features.

Think of a puppet versus a toy with batteries. A controlled input is a puppet: it only moves when you move it. An uncontrolled input runs on its own, and you check what it is doing when you want.

Example: a controlled name field has value={name} and onChange that calls setName. An uncontrolled one has defaultValue="Ana", and on submit you read new FormData(form).get("name").

**Words to know**
- **Controlled input**: value comes from React state.
- **Uncontrolled input**: the DOM keeps the value; React reads it via refs or FormData.
- **defaultValue**: the starting value for an uncontrolled input.
- **FormData**: a browser object holding a form's field values.
- **Validation**: checking input is acceptable.
- **Form action**: React 19's way to pass a function to a form's action.

## Controlled

React state is the source of truth; the input displays `value` and reports changes.

```tsx
function Signup() {
  const [email, setEmail] = useState("");
  const valid = /^\S+@\S+$/.test(email);                 // derived on every keystroke
  return (
    <form onSubmit={e => { e.preventDefault(); submit(email); }}>
      <input value={email} onChange={e => setEmail(e.target.value)} aria-invalid={!valid} />
      <button disabled={!valid}>Sign up</button>
    </form>
  );
}
```

Pros: instant validation, formatting/masking, conditional fields, one source of truth. Cons: a render per keystroke for the owning component (and its children); large forms can lag.

## Uncontrolled

The DOM holds the value; read it when needed.

```tsx
function Search() {
  const ref = useRef<HTMLInputElement>(null);
  return (
    <form onSubmit={e => {
      e.preventDefault();
      const data = new FormData(e.currentTarget);        // or ref.current!.value
      search(String(data.get("q")));
    }}>
      <input name="q" defaultValue="react" ref={ref} />
    </form>
  );
}
```

Pros: no re-render per keystroke, works with native validation and `<input type="file">` (always uncontrolled). Cons: harder to react to every change.

React 19: pass a function to `<form action={fn}>`; React calls it with `FormData`, tracks pending state, and **resets uncontrolled fields** after a successful action (module 06).

## Pitfalls

- `value` without `onChange` makes a read-only input (React warns).
- Switching from `value={undefined}` to a string flips uncontrolled to controlled: "A component is changing an uncontrolled input to be controlled". Initialise with `""`, not `undefined`.
- Checkboxes use `checked`/`defaultChecked`; selects take `value` on `<select>`, not `selected` on options.

## Fully controlled or fully uncontrolled, and the `key` reset

The bug: a component copies a prop into state for editing (`useState(props.initialEmail)`), then the parent selects a different user and the field still shows the old user's draft. `useState`'s argument is only read on mount. The React docs' answer is to pick one of two clean designs instead of syncing with an effect:

| Design | Who owns the value | How it resets |
|---|---|---|
| **Fully controlled** | parent: `value` + `onChange` props, no local copy | parent passes a new `value` |
| **Fully uncontrolled with a key** | component: `defaultValue`/initial prop seeds local state | parent changes `key`, which remounts the component with fresh state |

```tsx
// Uncontrolled editor, reset by identity
<EmailEditor key={user.id} initialEmail={user.email} />

function EmailEditor({ initialEmail }: { initialEmail: string }) {
  const [draft, setDraft] = useState(initialEmail);   // read on mount only, by design
  return <input value={draft} onChange={e => setDraft(e.target.value)} />;
}
```

Anti-patterns this replaces: `useEffect(() => setDraft(initialEmail), [initialEmail])` (an extra render with the stale value first, and it throws away the user's edits on any prop change) and `getDerivedStateFromProps` mirroring. If only part of the state must reset, or a remount is too expensive, store the previous prop in state and adjust during render (`if (prevId !== id) { setPrevId(id); setDraft(...) }`), which React handles without committing the stale render.

```ts run
// Model: a component instance keeps state per key; the initial prop is read only at mount.
const instances = new Map<string, { draft: string }>();
function renderEditor(key: string, initialEmail: string) {
  if (!instances.has(key)) instances.set(key, { draft: initialEmail });   // mount
  return instances.get(key)!.draft;
}
// Without a key, every user shares the slot "editor"
renderEditor("editor", "ada@x.io");
instances.get("editor")!.draft = "ada@NEW.io";            // user types
console.log("no key, switch to grace:", renderEditor("editor", "grace@x.io"));
// With key={user.id}
instances.clear();
renderEditor("u1", "ada@x.io");
instances.get("u1")!.draft = "ada@NEW.io";
console.log("key=u2:", renderEditor("u2", "grace@x.io"), "| back to u1 (remounted):", (instances.delete("u1"), renderEditor("u1", "ada@x.io")));
```

React unmounts the old keyed instance when the key changes, which the last line models with `delete`: going back to `u1` starts from the prop again.

## Exercise: reset on identity

`render(userId, email)` models one parent render. Choose the instance key so switching users resets the draft but re-rendering the same user keeps it. Print the drafts.

```ts exercise id=key-reset
const instances = new Map<string, { draft: string }>();
function Editor(key: string, initial: string) {
  if (!instances.has(key)) instances.set(key, { draft: initial });
  return instances.get(key)!;
}
function render(userId: string, email: string) {
  return Editor("editor", email);   // TODO: key by identity
}
render("u1", "ada@x.io").draft = "edited";
const sameUser = render("u1", "ada@x.io").draft;
const otherUser = render("u2", "grace@x.io").draft;
console.log(sameUser, otherUser);
```

```text expect id=key-reset
edited grace@x.io
```

```ts solution id=key-reset
const instances = new Map<string, { draft: string }>();
function Editor(key: string, initial: string) {
  if (!instances.has(key)) instances.set(key, { draft: initial });
  return instances.get(key)!;
}
function render(userId: string, email: string) {
  return Editor(userId, email);
}
render("u1", "ada@x.io").draft = "edited";
const sameUser = render("u1", "ada@x.io").draft;
const otherUser = render("u2", "grace@x.io").draft;
console.log(sameUser, otherUser);
```

## Validation as a pure function

Keep validation pure and testable; render errors from it.

```ts run
type Values = { email: string; password: string; confirm: string };
type Errors = Partial<Record<keyof Values, string>>;
function validate(v: Values): Errors {
  const e: Errors = {};
  if (!/^\S+@\S+\.\S+$/.test(v.email)) e.email = "Enter a valid email";
  if (v.password.length < 8) e.password = "At least 8 characters";
  if (v.confirm !== v.password) e.confirm = "Passwords do not match";
  return e;
}
console.log(validate({ email: "ada@x", password: "short", confirm: "shrt" }));
console.log(Object.keys(validate({ email: "ada@x.io", password: "longenough", confirm: "longenough" })).length);
```

Libraries: **React Hook Form** (uncontrolled by default, registers inputs via refs, minimal re-renders, schema resolvers for Zod/Yup) and Formik (controlled, more renders). For large forms, RHF plus a Zod schema shared with the server is the common senior answer.

## Exercise: touched-aware errors

Only show an error for a field after it has been touched (blurred). Implement `visibleErrors(errors, touched)`.

```ts exercise id=touched-errors
type Field = "email" | "password";
function visibleErrors(errors: Partial<Record<Field, string>>, touched: Partial<Record<Field, boolean>>) {
  // TODO
  return errors;
}
console.log(visibleErrors({ email: "Invalid", password: "Too short" }, { password: true }));
```

```text expect id=touched-errors
{
  "password": "Too short"
}
```

```ts solution id=touched-errors
type Field = "email" | "password";
function visibleErrors(errors: Partial<Record<Field, string>>, touched: Partial<Record<Field, boolean>>) {
  return Object.fromEntries(Object.entries(errors).filter(([k]) => touched[k as Field]));
}
console.log(visibleErrors({ email: "Invalid", password: "Too short" }, { password: true }));
```

## Interview check

**Q: Controlled vs uncontrolled input?**
> Controlled: React state drives `value` and `onChange` updates it; React is the source of truth. Uncontrolled: the DOM keeps the value (`defaultValue`), read via ref or `FormData` when needed.

**Q: When do you prefer uncontrolled?**
> Large forms where per-keystroke renders hurt, file inputs, simple submit-only forms, integrating non-React widgets, and React 19 form actions.

**Q: What causes the "changing an uncontrolled input to be controlled" warning?**
> `value` starting as `undefined`/`null` and later becoming a string. Initialise with an empty string.

**Q: A form copies a prop into state and shows stale data when the selection changes. Fix?**
> Make it fully controlled (parent owns `value`) or fully uncontrolled and give it `key={record.id}` so a new record remounts it with fresh state. Avoid an effect that copies the prop into state: it renders stale data first and wipes edits.

**Q: Where should validation live?**
> In a pure schema or function shared by client and server (e.g. Zod), with the client for UX and the server as the authority.
