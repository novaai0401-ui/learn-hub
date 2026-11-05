---
title: Metadata and SEO
description: Static and dynamic metadata, how metadata merges down the tree, file-based metadata (sitemap, robots, OG images) and structured data.
minutes: 13
objectives:
  - Use metadata and generateMetadata with templates and canonical URLs
  - Predict the merged metadata for a nested route
  - Generate sitemap, robots and Open Graph images with file conventions
---

## Explain it like I'm 10

Metadata is information about a page, like its title and description, that search engines and social apps read. Next.js lets you set it statically or work it out from data, and it merges down from layouts to pages. Special files can produce a sitemap, robots rules and share images. All of this helps people find your site.

Think of the label on a jar: name, ingredients, a picture. Shoppers (search engines) read the label, not the contents.

Example: the root layout sets a title template "%s · LearnHub"; a blog post's generateMetadata sets the title "My post" from data, so the final title is "My post · LearnHub". Careful: if the page sets its own openGraph, it replaces the layout's whole openGraph object.

**Words to know**
- **Metadata**: data about a page, like title, description, and Open Graph tags.
- **generateMetadata**: a function computing metadata from params or data.
- **Metadata merging**: child segments overriding or extending parent metadata.
- **sitemap / robots**: files telling search engines which pages exist and which to crawl.
- **OG image**: the preview image shown when a link is shared.
- **Structured data**: JSON-LD describing content for search engines.
- **SEO**: search engine optimisation.

## Metadata API

```tsx
// app/layout.tsx
export const metadata: Metadata = {
  metadataBase: new URL("https://learnhub.dev"),
  title: { default: "LearnHub", template: "%s · LearnHub" },
  description: "Interview prep tracks",
  openGraph: { siteName: "LearnHub", type: "website" },
};

// app/blog/[slug]/page.tsx
export async function generateMetadata({ params }: PageProps<"/blog/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const post = await getPost(slug);                 // memoized: the page's identical call is deduped
  return {
    title: post.title,                              // -> "My post · LearnHub"
    description: post.excerpt,
    alternates: { canonical: `/blog/${slug}` },
    openGraph: { images: [post.cover] },
  };
}
```

This project's lesson page uses `generateMetadata` to set `"<lesson> · <track> · LearnHub"`.

Rules:
- `metadata` / `generateMetadata` only in Server Components (layout or page); not both in one segment.
- Merging is **shallow per top-level key**, from root to leaf: a page's `openGraph` **replaces** the layout's whole `openGraph` object (so `siteName` is lost unless repeated).
- `title.template` applies to child segments, not the segment that defines it.
- `viewport` and `themeColor` moved to `export const viewport` / `generateViewport` (14).
- With streaming, metadata can stream after the shell for browsers; known bots get it blocking in `<head>` (`htmlLimitedBots`).

## File-based metadata

| File | Output |
|---|---|
| `app/sitemap.ts` | `/sitemap.xml` (`generateSitemaps` for >50k URLs; `id` is a Promise in 16) |
| `app/robots.ts` | `/robots.txt` |
| `opengraph-image.tsx` / `twitter-image.tsx` | OG images generated with `ImageResponse` from `next/og` (params are Promises in 16) |
| `icon.png`, `apple-icon.png`, `favicon.ico` | icons in `<head>` |
| `manifest.ts` | web app manifest |

Structured data: render `<script type="application/ld+json">` with `JSON.stringify(data).replace(/</g, "\\u003c")` to avoid XSS.

## SEO checklist interviewers expect

Server-rendered content (not CSR), unique title/description per page, canonical URLs (deal with query-string
duplicates), `hreflang` alternates for locales, sitemap + robots, correct status codes (404 via `notFound()`
before streaming), fast LCP, no `noindex` leaks from preview environments.

## Simulation: metadata merge

```typescript run
type Meta = Record<string, unknown> & { title?: string | { default?: string; template?: string } };
function merge(chain: Meta[]) {
  let out: Meta = {};
  let template: string | undefined;
  chain.forEach((m, i) => {
    let title = m.title;
    if (typeof title === "string" && template && i > 0) title = template.replace("%s", title);
    if (typeof title === "object") { template = title.template ?? template; title = title.default; }
    out = { ...out, ...m, ...(title !== undefined ? { title } : {}) };     // shallow per key
  });
  return out;
}
const root: Meta = { title: { default: "LearnHub", template: "%s · LearnHub" }, openGraph: { siteName: "LearnHub", type: "website" } };
const page: Meta = { title: "Caching", openGraph: { images: ["/c.png"] } };
console.log(merge([root, page]));
```

Note the lost `siteName`: shallow merge in action.

## Exercise: build the sitemap

Implement `sitemap(entries, base)` returning XML lines: `<url><loc>BASE/PATH</loc><lastmod>DATE</lastmod></url>`
for each published entry, sorted by path, skipping drafts.

```typescript exercise id=sitemap
type E = { path: string; updated: string; draft?: boolean };
function sitemap(entries: E[], base: string): string[] {
  // TODO
  return [];
}
const lines = sitemap([
  { path: "/blog/b", updated: "2026-01-02" },
  { path: "/blog/a", updated: "2026-01-01" },
  { path: "/blog/wip", updated: "2026-02-01", draft: true },
], "https://x.dev");
console.log(lines.join("\n"));
```

```text expect id=sitemap
<url><loc>https://x.dev/blog/a</loc><lastmod>2026-01-01</lastmod></url>
<url><loc>https://x.dev/blog/b</loc><lastmod>2026-01-02</lastmod></url>
```

```typescript solution id=sitemap
type E = { path: string; updated: string; draft?: boolean };
function sitemap(entries: E[], base: string): string[] {
  return entries
    .filter((e) => !e.draft)
    .sort((a, b) => a.path.localeCompare(b.path))
    .map((e) => `<url><loc>${base}${e.path}</loc><lastmod>${e.updated}</lastmod></url>`);
}
const lines = sitemap([
  { path: "/blog/b", updated: "2026-01-02" },
  { path: "/blog/a", updated: "2026-01-01" },
  { path: "/blog/wip", updated: "2026-02-01", draft: true },
], "https://x.dev");
console.log(lines.join("\n"));
```

## Interview check

**Q: How does metadata merge between layout and page?**
> Shallowly by top-level key from root to leaf; a nested object like `openGraph` defined in the page replaces the layout's entirely. `title.template` from a parent wraps child titles.

**Q: Does generateMetadata double-fetch the data the page also fetches?**
> No, identical `fetch` calls are memoized per request; wrap non-fetch calls in `React.cache()` to share them.

**Q: How do you produce OG images per post?**
> An `opengraph-image.tsx` in the segment returning `new ImageResponse(<jsx/>)` from `next/og`; it can be static or dynamic and is linked automatically in the head.

**Q: Why do you need `metadataBase`?**
> Relative URLs in metadata (OG images, canonical) are resolved against it; without it, Next warns and uses localhost or the deployment URL, giving broken absolute URLs.

**Q: What SEO risk does streaming introduce and how does Next mitigate it?**
> Status codes and metadata may come after the 200 has been sent. Next serves blocking metadata to known bots (`htmlLimitedBots`) and injects `noindex` when `notFound()` fires mid-stream; call `notFound()` before suspending.
