---
title: Draft Mode for CMS previews
description: How draftMode() bypasses every cache for one editor, the secure enable and exit flow, and the bugs teams hit with previews.
minutes: 12
objectives:
  - Explain what Draft Mode bypasses and for whom
  - Build a secure enable route with a shared secret and no open redirect
  - Branch data fetching on isEnabled when the CMS has a separate draft API
---

## Explain it like I'm 10

Draft Mode lets a content editor see unpublished changes from a content system on the real site, while everyone else still sees the published, cached version. Turning it on sets a special cookie that makes Next.js skip caching for that browser only. It needs a secure way to turn on and off.

Think of a theatre's dress rehearsal. The director can watch the new version on the real stage, while the public still sees the current show.

Example: an editor clicks "Preview" in the CMS, which visits /api/draft?secret=... . If the secret matches, draft mode turns on and the page fetches draft content. Visitors without the cookie see the cached page.

**Words to know**
- **Draft Mode**: a per-browser mode that bypasses caches for previews.
- **CMS**: a content management system where editors write content.
- **draftMode()**: the Next.js function to enable, disable or check draft mode.
- **Bypass cookie**: the cookie that marks a draft session.
- **Secret token**: a shared value so only the CMS can enable previews.

## What it does

Static and cached pages are great until an editor wants to see an **unpublished** article on the real site.
Draft Mode switches one browser to request-time rendering with no caching, while every other visitor keeps getting
the prerendered version.

When Draft Mode is enabled for a request:

- `fetch()` skips the Next.js fetch cache and hits the network.
- `"use cache"` functions and components **re-execute** on every request and their results are **not saved**.
- `unstable_cache` reads and writes are bypassed.
- Prerendered pages (Full Route Cache, ISR) are rendered at request time instead.

It is enabled by a cookie named **`__prerender_bypass`** that `draft.enable()` sets. The value is tied to the
build's preview id, so a random cookie value does nothing.

## The flow

```text
Editor clicks "Preview" in the CMS
  -> GET https://site/api/draft?secret=<token>&slug=/posts/hello     (new tab)
  -> route handler checks the secret, looks the slug up in the CMS, draft.enable(), redirect(post.slug)
  -> /posts/hello renders at request time with draft content; banner "Draft mode - exit"
  -> exit via a Server Action or POST handler calling draft.disable()
```

```ts
// app/api/draft/route.ts
import { draftMode } from "next/headers";
import { redirect } from "next/navigation";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const secret = searchParams.get("secret");
  const slug = searchParams.get("slug");
  if (secret !== process.env.PREVIEW_SECRET || !slug) return new Response("Invalid token", { status: 401 });

  const post = await getPostBySlug(slug);          // look it up: never redirect to a raw query value
  if (!post) return new Response("Invalid slug", { status: 401 });

  (await draftMode()).enable();                     // sets __prerender_bypass
  redirect(post.slug);                              // a path from your CMS, so there is no open redirect
}
```

```tsx
// app/layout.tsx (banner)
const { isEnabled } = await draftMode();
{isEnabled && <form action={exitDraft}><button>Exit draft mode</button></form>}

// app/actions.ts
"use server";
export async function exitDraft() { (await draftMode()).disable(); }
```

The enable handler uses `GET` only because the CMS opens a URL in a tab; exiting should be a `POST` (Server
Action), since `GET` is meant to be safe. `draftMode()` is a request-time API and async since 15.

## When the CMS has a separate draft endpoint

If drafts and published content come from the same URL, nothing changes in your data code. Otherwise, branch:

```ts
export async function getPost(slug: string) {
  const { isEnabled } = await draftMode();
  const url = isEnabled ? `${CMS}/preview/posts/${slug}` : `${CMS}/posts/${slug}`;
  return fetch(url, { headers: isEnabled ? { Authorization: `Bearer ${process.env.CMS_PREVIEW_TOKEN}` } : {} }).then((r) => r.json());
}
```

Inside a `"use cache"` scope you **may** read `isEnabled` from `draftMode()` (16 docs), unlike `cookies()` and
`headers()`, which stay forbidden even in Draft Mode. So the branch above can live inside a cached function; with
Draft Mode on, that function simply re-executes on every request without saving its result.

## Common bugs

| Symptom | Cause |
|---|---|
| Preview works locally, shows published content in prod | a CDN caches by URL and ignores the cookie: bypass the CDN when `__prerender_bypass` is present |
| Preview cookie "doesn't stick" in an iframe-based CMS preview pane | third-party cookie rules; the cookie needs `SameSite=None; Secure` in that setup, or open the preview in a new tab |
| Anyone can enable draft mode | the handler does not check a secret |
| Open redirect | the handler redirects to `slug` from the query without validating it |
| Pages Router code uses `preview` | the legacy Preview Mode (`res.setPreviewData`, `context.preview`) is superseded by Draft Mode (`res.setDraftMode`, `context.draftMode`) |

## Simulation: who sees what

```typescript run
const published = { "/posts/hello": "v1 (published)" };
const drafts = { "/posts/hello": "v2 (draft)" };
let renders = 0;
const BUILD_PREVIEW_ID = "pid-42";
function serve(path: keyof typeof published, cookies: Record<string, string>) {
  const draft = cookies.__prerender_bypass === BUILD_PREVIEW_ID;
  if (!draft) return `cached ${published[path]}`;
  renders++;
  return `rendered now ${drafts[path]}`;
}
console.log("visitor:", serve("/posts/hello", {}));
console.log("editor: ", serve("/posts/hello", { __prerender_bypass: BUILD_PREVIEW_ID }));
console.log("forged: ", serve("/posts/hello", { __prerender_bypass: "guess" }));
console.log("request-time renders:", renders);
```

## Exercise: secure the enable handler

`enable(query, secret, cms)` returns `"401 token"` when the secret is wrong or missing, `"401 slug"` when the slug
is missing or not found in `cms`, otherwise `"enable + redirect <cms path>"` using the path stored in the CMS (not
the raw query value).

```typescript exercise id=draft-enable
function enable(q: Record<string, string | undefined>, secret: string, cms: Record<string, string>): string {
  // TODO
  return "";
}
const cms = { hello: "/posts/hello", "about-us": "/about" };
console.log(enable({ secret: "nope", slug: "hello" }, "s3", cms));
console.log(enable({ secret: "s3" }, "s3", cms));
console.log(enable({ secret: "s3", slug: "https://evil.example" }, "s3", cms));
console.log(enable({ secret: "s3", slug: "about-us" }, "s3", cms));
```

```text expect id=draft-enable
401 token
401 slug
401 slug
enable + redirect /about
```

```typescript solution id=draft-enable
function enable(q: Record<string, string | undefined>, secret: string, cms: Record<string, string>): string {
  if (q.secret !== secret) return "401 token";
  if (!q.slug || !(q.slug in cms)) return "401 slug";
  return `enable + redirect ${cms[q.slug]}`;
}
const cms = { hello: "/posts/hello", "about-us": "/about" };
console.log(enable({ secret: "nope", slug: "hello" }, "s3", cms));
console.log(enable({ secret: "s3" }, "s3", cms));
console.log(enable({ secret: "s3", slug: "https://evil.example" }, "s3", cms));
console.log(enable({ secret: "s3", slug: "about-us" }, "s3", cms));
```

## Interview check

**Q: What is Draft Mode and what does it bypass?**
> A per-browser switch (the `__prerender_bypass` cookie set by `draftMode().enable()`) that renders routes at request time and skips the fetch cache, `use cache` and `unstable_cache`, so editors see draft content on the real site while everyone else gets the cached version.

**Q: How do you secure the preview entry point?**
> A shared secret between the CMS and the route handler, look up the slug in the CMS and redirect to the stored path (no open redirect), and keep the secret out of client code. Exit with a POST/Server Action calling `disable()`.

**Q: Previews show published content only in production. Where do you look?**
> A CDN or reverse proxy caching by URL and ignoring cookies. Bypass the cache when the bypass cookie is present. Also check that the cookie reaches the app (iframe/SameSite rules).

**Q: Does Draft Mode make the page dynamic for everyone?**
> No. Only requests carrying the bypass cookie render at request time; other visitors still get the prerendered or cached output.

**Q: How did this work in the Pages Router?**
> Preview Mode (`res.setPreviewData`, `context.preview`) was the original API; it is superseded by Draft Mode (`res.setDraftMode({ enable: true })`, `context.draftMode`) in `getStaticProps`.
