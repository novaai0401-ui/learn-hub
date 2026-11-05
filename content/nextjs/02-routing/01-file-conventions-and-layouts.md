---
title: File conventions, layouts and templates
description: page, layout, template, loading, error, not-found and how Next.js nests them per segment.
minutes: 15
objectives:
  - List the special files and the component hierarchy they produce
  - Explain layout persistence vs template remounting
  - Build a resolver that maps a URL to its wrapping chain
---

## Explain it like I'm 10

In the App Router, folders become parts of the web address, and specially named files inside a folder decide what shows: the page itself, a layout that wraps it, a loading screen, an error screen, and a "not found" screen. Layouts nest, so a page sits inside its folder's layout, which sits inside its parent's layout.

Think of nesting picture frames. The outer frame is the whole site's layout. Inside is a frame for the dashboard section. Inside that is the picture, the page.

Example: app/layout.tsx, app/dashboard/layout.tsx and app/dashboard/settings/page.tsx. Visiting /dashboard/settings shows the settings page inside both layouts.

**Words to know**
- **Segment**: one folder, matching one part of the URL.
- **page.tsx**: makes a route publicly visitable.
- **layout.tsx**: UI that wraps children and stays mounted across navigations.
- **template.tsx**: like layout, but remounts on each navigation.
- **loading / error / not-found**: special files for those states.

## Folders are segments, special files are UI

A folder under `app/` is a **route segment**. A route is public only when its folder has `page.tsx`
(or `route.ts`). Other files are colocated safely.

| File | Role |
|---|---|
| `layout.tsx` | Shared UI wrapping children. Persists across navigations (not remounted). Root layout must render `<html>`/`<body>`. |
| `template.tsx` | Like a layout but **remounts** on every navigation (new key): resets state, re-runs effects. |
| `page.tsx` | Unique UI of the route, makes it public. |
| `loading.tsx` | Wraps the page in `<Suspense fallback={<Loading/>}>` for instant loading state. |
| `error.tsx` | Client Component error boundary for the segment (gets `error` plus `reset`; 16.2 added `unstable_retry`, stable as `retry` in 16.3, which re-fetches and re-renders the segment). |
| `global-error.tsx` | Replaces the root layout when the root layout itself throws. Must render `<html>`/`<body>`. |
| `not-found.tsx` | Rendered by `notFound()` and for unmatched URLs (root). |
| `forbidden.tsx` / `unauthorized.tsx` | For `forbidden()` / `unauthorized()` (experimental `authInterrupts`). |
| `default.tsx` | Fallback for a parallel-route slot (required for every slot in 16). |
| `route.ts` | HTTP handler; cannot coexist with `page.tsx` in the same segment. |

Per segment, the files nest in this fixed order:

```text
<Layout>
  <Template>
    <ErrorBoundary fallback={<Error/>}>
      <Suspense fallback={<Loading/>}>
        <NotFoundBoundary fallback={<NotFound/>}>
          <Page/>            (or the next segment's Layout)
```

Consequence that interviewers love: **`error.tsx` does not catch errors thrown by the `layout.tsx` of
the same segment**, because the boundary sits inside that layout. The parent segment's `error.tsx` does.

## Layout vs template

```tsx
// app/dashboard/layout.tsx  - sidebar keeps scroll position and input state when /dashboard/a -> /dashboard/b
export default function Layout({ children }: { children: React.ReactNode }) {
  return <div className="grid"><Sidebar />{children}</div>;
}
// app/dashboard/template.tsx - use for enter animations, per-page analytics effects, resetting a form
export default function Template({ children }: { children: React.ReactNode }) {
  return <FadeIn>{children}</FadeIn>;
}
```

Layouts do not receive `searchParams` and do not re-render on navigation between their child pages,
so do not put "current page" logic there; use `usePathname()` in a Client Component.

## Simulation: route resolver

Given a set of files and a URL, find the page and list the wrapping components outermost first.
Static segments only here; dynamic segments come in the next lesson.

```typescript run
const files = [
  "app/layout.tsx", "app/page.tsx", "app/not-found.tsx",
  "app/dashboard/layout.tsx", "app/dashboard/loading.tsx", "app/dashboard/error.tsx",
  "app/dashboard/page.tsx",
  "app/dashboard/settings/template.tsx", "app/dashboard/settings/page.tsx",
];
const ORDER = ["layout", "template", "error", "loading", "not-found"];

function resolve(url: string) {
  const segs = url.split("/").filter(Boolean);
  const dirs = ["app"];
  for (const s of segs) dirs.push(dirs[dirs.length - 1] + "/" + s);
  const page = dirs[dirs.length - 1] + "/page.tsx";
  if (!files.includes(page)) return "404 -> app/not-found.tsx";
  const chain: string[] = [];
  for (const d of dirs) for (const f of ORDER) if (files.includes(`${d}/${f}.tsx`)) chain.push(`${d.replace("app", "") || "/"}:${f}`);
  chain.push("page");
  return chain.join(" > ");
}
for (const u of ["/", "/dashboard", "/dashboard/settings", "/blog"]) console.log(u.padEnd(20), resolve(u));
```

Simplification: real Next.js also resolves `route.ts`, groups, slots, and the root `not-found`
applies only to unmatched URLs; `notFound()` uses the nearest `not-found.tsx`.

## Exercise: which error boundary catches it?

`catcher(throwIn)` receives the file that throws, e.g. `"app/dashboard/layout.tsx"`. Return the
`error.tsx` that catches it. An error in a segment's `page`/`loading`/children is caught by that
segment's own `error.tsx` if it exists; an error in a segment's `layout` or `template` is caught by
the nearest `error.tsx` in an **ancestor** segment. If none, return `"global-error.tsx"`.

```typescript exercise id=error-catcher
const errors = new Set(["app/error.tsx", "app/dashboard/error.tsx"]);
function catcher(throwIn: string): string {
  // TODO
  return "global-error.tsx";
}
for (const f of ["app/dashboard/page.tsx", "app/dashboard/layout.tsx", "app/layout.tsx", "app/dashboard/settings/page.tsx", "app/page.tsx"]) console.log(f, "->", catcher(f));
```

```text expect id=error-catcher
app/dashboard/page.tsx -> app/dashboard/error.tsx
app/dashboard/layout.tsx -> app/error.tsx
app/layout.tsx -> global-error.tsx
app/dashboard/settings/page.tsx -> app/dashboard/error.tsx
app/page.tsx -> app/error.tsx
```

```typescript solution id=error-catcher
const errors = new Set(["app/error.tsx", "app/dashboard/error.tsx"]);
function catcher(throwIn: string): string {
  const parts = throwIn.split("/");
  const file = parts.pop()!;
  let dir = parts.join("/");
  const wrapsSelf = !(file.startsWith("layout") || file.startsWith("template"));
  if (!wrapsSelf) dir = dir.includes("/") ? dir.slice(0, dir.lastIndexOf("/")) : "";
  while (dir) {
    if (errors.has(dir + "/error.tsx")) return dir + "/error.tsx";
    dir = dir.includes("/") ? dir.slice(0, dir.lastIndexOf("/")) : "";
  }
  return "global-error.tsx";
}
for (const f of ["app/dashboard/page.tsx", "app/dashboard/layout.tsx", "app/layout.tsx", "app/dashboard/settings/page.tsx", "app/page.tsx"]) console.log(f, "->", catcher(f));
```

## Interview check

**Q: Layout vs template?**
> Both wrap children. A layout is preserved across navigations between its children (state and DOM kept, not re-rendered); a template gets a new key per navigation so it remounts, resetting state and re-running effects.

**Q: Why does `error.tsx` not catch an error in the same folder's `layout.tsx`?**
> The error boundary is rendered inside the layout, so it can only catch errors below it. Put an `error.tsx` in the parent segment, or `global-error.tsx` for the root layout.

**Q: Why must `error.tsx` be a Client Component?**
> Error boundaries are a client-side React feature (they need state and the `reset`/`retry` callback). Server errors are serialized to the client with a digest, and messages are stripped in production to avoid leaking secrets.

**Q: How does `loading.tsx` work?**
> It wraps the segment's page in a Suspense boundary with the loading UI as fallback, so the layout renders immediately and the fallback is shown (and prefetched) while the page's async work streams.

**Q: Can `page.tsx` and `route.ts` live in the same folder?**
> No; a segment is either a UI route or an HTTP handler. Put the API in a sibling like `app/api/...`.
