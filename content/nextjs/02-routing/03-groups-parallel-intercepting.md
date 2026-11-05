---
title: Route groups, parallel and intercepting routes
description: Organise without changing URLs, render several pages in one layout, and show a route as a modal on soft navigation.
minutes: 16
objectives:
  - Use (group) folders, multiple root layouts and _private folders
  - Build parallel routes with @slots and default.tsx
  - Explain intercepting routes and the photo-modal pattern
---

## Explain it like I'm 10

Three advanced routing tools. Route groups let you organise folders without changing web addresses. Parallel routes let one layout show several independent pages side by side. Intercepting routes let a link open a page as a popup on top of the current page, while visiting the address directly shows the full page.

Think of a photo app. Tap a photo in the gallery and it opens as a popup over the gallery (intercepted). Copy that link to a friend, and they see the photo on its own full page.

Example: app/(marketing)/about/page.tsx is still /about. A layout with @team and @analytics slots shows both at once. A folder @modal/(.)photo/[id] intercepts /photo/7 when you click from the feed and shows it as a modal; refreshing shows the full photo/[id] page.

**Words to know**
- **Route group ((name))**: a folder that does not appear in the URL.
- **Private folder (_name)**: a folder excluded from routing.
- **Parallel route (@slot)**: a named slot rendered alongside others in a layout.
- **default.tsx**: fallback for a slot with no matching page.
- **Intercepting route ((.), (..))**: shows a route in the current layout on soft navigation.

## Route groups and private folders

- `(marketing)/about/page.tsx` serves `/about`. Parentheses remove the folder from the URL.
- Use groups to give sections different layouts: `(marketing)/layout.tsx` vs `(app)/layout.tsx`.
- **Multiple root layouts**: remove `app/layout.tsx` and put a `layout.tsx` with `<html>` in each group. Navigating between root layouts is a **full page load**.
- Two groups must not resolve to the same URL (`(a)/about` and `(b)/about` is an error).
- `_components/` (underscore) is a private folder: never routable, good for colocation.

## Parallel routes

A folder named `@slot` is a **slot**, passed as a prop to the parent layout. Slots do not affect the URL.

```tsx
// app/dashboard/layout.tsx
export default function Layout({ children, analytics, team }: {
  children: React.ReactNode; analytics: React.ReactNode; team: React.ReactNode;
}) {
  return <>{children}<aside>{analytics}</aside><section>{team}</section></>;
}
// app/dashboard/@analytics/page.tsx, app/dashboard/@team/page.tsx
// each slot can have its own loading.tsx and error.tsx -> independent streaming and failure
```

**default.tsx**: on a **hard** navigation (refresh) to `/dashboard/settings`, Next.js must render every
slot for that URL. If `@analytics` has no `settings/page.tsx`, it renders `@analytics/default.tsx`.
On a **soft** navigation the slot keeps showing its previously active page. In **Next 16** every slot
must have an explicit `default.tsx` or the **build fails** (previously a missing default gave a 404 only at runtime).

Use cases: dashboards with independent panels, conditional routes (render `@admin` or `@user` based on role
in the layout), modals.

## Intercepting routes

Intercepting lets you load a route **in the current layout** on soft navigation, while a direct visit or
refresh shows the full page. Conventions, relative to **route segments** (not the file system, so slots and groups are ignored):

| Prefix | Intercepts |
|---|---|
| `(.)photo` | same level |
| `(..)photo` | one level up |
| `(..)(..)photo` | two levels up |
| `(...)photo` | from the app root |

The modal pattern:

```text
app/
  layout.tsx                 renders {children}{modal}
  @modal/default.tsx         returns null (no modal by default)
  @modal/(.)photo/[id]/page.tsx   <Modal><Photo id/></Modal>   (soft nav from the feed)
  photo/[id]/page.tsx        full photo page (direct link, refresh, share)
  page.tsx                   feed with <Link href="/photo/1">
```

Click in the feed: URL becomes `/photo/1`, feed stays, modal opens (shareable URL, back button closes it via `router.back()`).
Refresh: full photo page. That is the whole point: **URL-addressable modals**.

## Simulation: what renders for a URL

```typescript run
type Nav = "soft" | "hard";
function render(url: string, nav: Nav, prevChildren: string) {
  const m = /^\/photo\/(\w+)$/.exec(url);
  if (m && nav === "soft") return { children: prevChildren, modal: `Modal(Photo ${m[1]})` };
  if (m) return { children: `PhotoPage ${m[1]}`, modal: "default -> null" };
  return { children: url === "/" ? "Feed" : `Page ${url}`, modal: "default -> null" };
}
console.log(render("/", "hard", ""));
console.log(render("/photo/7", "soft", "Feed"));
console.log(render("/photo/7", "hard", ""));
```

## Exercise: does the build pass in Next 16?

`checkSlots(files)` must return the slots (folder names starting with `@`) that lack a `default.tsx`,
sorted, or `"ok"` if none.

```typescript exercise id=slot-defaults
function checkSlots(files: string[]): string {
  // TODO: find every "@slot" directory, check "<dir>/default.tsx" exists
  return "ok";
}
console.log(checkSlots(["app/layout.tsx", "app/@modal/default.tsx", "app/@modal/(.)photo/[id]/page.tsx"]));
console.log(checkSlots(["app/dash/layout.tsx", "app/dash/@team/page.tsx", "app/dash/@analytics/page.tsx", "app/dash/@analytics/default.tsx"]));
console.log(checkSlots(["app/@b/page.tsx", "app/@a/x/page.tsx"]));
```

```text expect id=slot-defaults
ok
@team
@a,@b
```

```typescript solution id=slot-defaults
function checkSlots(files: string[]): string {
  const slots = new Set<string>();
  for (const f of files) {
    const parts = f.split("/");
    for (let i = 0; i < parts.length; i++) if (parts[i].startsWith("@")) slots.add(parts.slice(0, i + 1).join("/"));
  }
  const missing = [...slots].filter((d) => !files.includes(d + "/default.tsx")).map((d) => d.split("/").pop()!).sort();
  return missing.length ? missing.join(",") : "ok";
}
console.log(checkSlots(["app/layout.tsx", "app/@modal/default.tsx", "app/@modal/(.)photo/[id]/page.tsx"]));
console.log(checkSlots(["app/dash/layout.tsx", "app/dash/@team/page.tsx", "app/dash/@analytics/page.tsx", "app/dash/@analytics/default.tsx"]));
console.log(checkSlots(["app/@b/page.tsx", "app/@a/x/page.tsx"]));
```

## Interview check

**Q: Why would you use a route group?**
> To organise routes or give sections different layouts (marketing vs app shell, or multiple root layouts) without adding a URL segment.

**Q: What is `default.tsx` for and what changed in 16?**
> It is the fallback a parallel slot renders on hard navigation when it has no matching page for the current URL. In 16 it is required for every slot; builds fail without it.

**Q: Walk me through a URL-addressable modal.**
> A `@modal` slot in the layout with `default.tsx` returning null, an intercepting route `@modal/(.)photo/[id]` rendering the modal on soft navigation, and a normal `photo/[id]` page for direct visits; close with `router.back()`.

**Q: Is `(..)` relative to folders?**
> To route segments. `@slot` and `(group)` folders are not segments, so in `app/feed/@modal/(..)photo` the `(..)` climbs one segment from `feed` (skipping `@modal`) and intercepts `/photo`.

**Q: What happens navigating between two root layouts?**
> A full page load, because the `<html>` element differs and React cannot reconcile across root layouts.
