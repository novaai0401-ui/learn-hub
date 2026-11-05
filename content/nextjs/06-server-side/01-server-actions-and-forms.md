---
title: Server Actions and forms
description: Server Functions for mutations, progressive enhancement, useActionState, revalidation after writes, and the security model.
minutes: 17
objectives:
  - Write a Server Action used by a form with validation and pending state
  - Revalidate and redirect correctly after a mutation
  - Treat every action as a public endpoint and secure it
---

## Explain it like I'm 10

A Server Action is a function that runs on the server but can be called from a form or a button in the browser, like a remote control. It is mainly for changing data, such as saving a comment. Forms using actions even work before JavaScript has loaded. Because anyone can call them, every action must check who is calling and what they send.

Think of a suggestion box with a slot in the classroom. You drop in a note (the form); the office (server) reads it and acts. The office must still check who wrote it.

Example: <form action={createPost}>. Submitting sends a POST that runs createPost on the server. It checks the user is signed in, checks the title is long enough, saves the post, calls updateTag("posts") so lists refresh, then redirects to the new post.

**Words to know**
- **Server Action / Server Function**: an async server function marked "use server" callable from the client.
- **Mutation**: changing data.
- **Progressive enhancement**: working without JavaScript, then improving with it.
- **useActionState**: React hook for an action's result and pending state.
- **Revalidation**: refreshing cached data after a write.
- **Authorization check**: verifying the user may perform the action.

## What a Server Action is

A function marked `"use server"` (in a file, or inline inside a Server Component) that the client can call.
Next.js compiles it to an **action ID**; calling it sends a **POST** to the current page with that ID and the
serialized arguments; the response carries the return value **and** the updated RSC payload (if you
revalidated), in one round trip.

```ts
// app/actions.ts
"use server";
import { z } from "zod";
import { updateTag } from "next/cache";
import { redirect } from "next/navigation";

const Schema = z.object({ title: z.string().min(3), body: z.string().max(5000) });

export async function createPost(prev: State, formData: FormData): Promise<State> {
  const session = await auth();                       // 1. authenticate
  if (!session) return { error: "Sign in" };
  const parsed = Schema.safeParse(Object.fromEntries(formData));   // 2. validate
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  if (!(await canPost(session.user))) return { error: "Forbidden" };  // 3. authorise
  const post = await db.post.create({ data: { ...parsed.data, authorId: session.user.id } });
  updateTag("posts");                                 // 4. revalidate (16; revalidatePath/Tag in 14/15)
  redirect(`/posts/${post.id}`);                      // 5. redirect (throws; call outside try/catch)
}
```

```tsx
// app/posts/new/form.tsx
"use client";
import { useActionState } from "react";               // React 19 (was useFormState in react-dom canary)
import { useFormStatus } from "react-dom";
export function NewPost() {
  const [state, action, pending] = useActionState(createPost, { error: null });
  return (
    <form action={action}>
      <input name="title" /><textarea name="body" />
      {state.error && <p role="alert">{state.error}</p>}
      <button disabled={pending}>Save</button>
    </form>
  );
}
```

**Progressive enhancement**: a `<form action={serverAction}>` rendered by a Server Component submits even
before JS loads (plain HTML POST). With `useActionState` the form also works pre-hydration and keeps
state after hydration.

## Behaviour to know

- Actions are POST only; the client **queues** them (one at a time per client), so do not use them for parallel data fetching. Read data in Server Components or route handlers.
- `redirect()` throws a special error. Calling it inside `try` swallows it; call it after the try/catch.
- Body size limit defaults to **1 MB** (`serverActions.bodySizeLimit`).
- Optimistic UI with `useOptimistic`.
- `<Form>` from `next/form` handles GET search forms with client navigation and prefetch.

## Security model

- **Every exported action is a public HTTP endpoint**, reachable by anyone who finds its ID, regardless of whether your UI shows the button. Authenticate and authorise **inside** the action, every time. Proxy checks are not enough.
- Arguments are untrusted: validate with a schema. Return only what the UI needs.
- Next.js compares the `Origin` header with the `Host` (CSRF protection); add trusted origins behind proxies with `serverActions.allowedOrigins`.
- Unused actions are removed from the build and IDs are non-deterministic per build (not secrets though).
- Closure variables of inline actions are **encrypted** into the page; multi-instance deployments need the same `NEXT_SERVER_ACTIONS_ENCRYPTION_KEY` on every pod.

## Simulation: an action pipeline

```typescript run
type FD = Map<string, string>;
type User = { id: string; role: "user" | "admin" } | null;
const posts: { id: number; title: string; author: string }[] = [];
const invalidated: string[] = [];

async function createPost(user: User, fd: FD) {
  if (!user) return { error: "unauthenticated" };
  const title = fd.get("title") ?? "";
  if (title.length < 3) return { error: "title too short" };
  posts.push({ id: posts.length + 1, title, author: user.id });
  invalidated.push("posts");
  return { redirect: `/posts/${posts.length}` };
}
const fd = (o: Record<string, string>) => new Map(Object.entries(o));
console.log(await createPost(null, fd({ title: "Hello" })));
console.log(await createPost({ id: "u1", role: "user" }, fd({ title: "Hi" })));
console.log(await createPost({ id: "u1", role: "user" }, fd({ title: "Hello" })));
console.log({ posts, invalidated });
```

## Exercise: authorise a delete action

`deletePost(user, id)` must: return `"401"` with no user; `"404"` if the post does not exist;
`"403"` unless the user is the author or an admin; otherwise delete it, push `post-<id>` and `posts` onto
`tags`, and return `"ok"`.

```typescript exercise id=action-authz
type U = { id: string; admin: boolean } | null;
const db = new Map([["1", { author: "ann" }], ["2", { author: "bob" }]]);
const tags: string[] = [];
async function deletePost(user: U, id: string): Promise<string> {
  // TODO
  return "ok";
}
console.log(await deletePost(null, "1"));
console.log(await deletePost({ id: "ann", admin: false }, "9"));
console.log(await deletePost({ id: "ann", admin: false }, "2"));
console.log(await deletePost({ id: "ann", admin: false }, "1"));
console.log(await deletePost({ id: "root", admin: true }, "2"));
console.log([...db.keys()].length, tags.join(","));
```

```text expect id=action-authz
401
404
403
ok
ok
0 post-1,posts,post-2,posts
```

```typescript solution id=action-authz
type U = { id: string; admin: boolean } | null;
const db = new Map([["1", { author: "ann" }], ["2", { author: "bob" }]]);
const tags: string[] = [];
async function deletePost(user: U, id: string): Promise<string> {
  if (!user) return "401";
  const post = db.get(id);
  if (!post) return "404";
  if (post.author !== user.id && !user.admin) return "403";
  db.delete(id);
  tags.push(`post-${id}`, "posts");
  return "ok";
}
console.log(await deletePost(null, "1"));
console.log(await deletePost({ id: "ann", admin: false }, "9"));
console.log(await deletePost({ id: "ann", admin: false }, "2"));
console.log(await deletePost({ id: "ann", admin: false }, "1"));
console.log(await deletePost({ id: "root", admin: true }, "2"));
console.log([...db.keys()].length, tags.join(","));
```

## Interview check

**Q: How is a Server Action invoked over the wire?**
> A POST to the current route with a `Next-Action` header carrying the action ID and the serialized arguments (or multipart FormData). The response streams the return value and, if revalidated, the new RSC payload for the page.

**Q: Is hiding the delete button enough to protect a delete action?**
> No. The action is a public endpoint; anyone can call it with its ID. Authenticate, authorise and validate inside the action.

**Q: Why does `redirect()` inside try/catch not work?**
> `redirect` (and `notFound`) throw a special control-flow error; a catch-all catches it. Call it after the try/catch or rethrow with `unstable_rethrow`.

**Q: Should you fetch data with Server Actions?**
> No. They are POST, sequential per client, and not cached. Fetch in Server Components (or route handlers for external clients); use actions for mutations.

**Q: "Failed to find Server Action" after a deploy on Kubernetes. Causes?**
> Version skew (the client has IDs from the old build), or pods with different encryption keys/builds. Use the same build artefact across pods, set `NEXT_SERVER_ACTIONS_ENCRYPTION_KEY`, and set `deploymentId` so skew triggers a hard reload.
