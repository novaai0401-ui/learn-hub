---
title: Internationalisation
description: Locale routing with a [lang] segment and proxy, next/root-params, the next-intl API, hreflang, and Accept-Language negotiation.
minutes: 13
objectives:
  - Structure an App Router app with a [lang] segment and static locales
  - Negotiate a locale from Accept-Language and cookies in proxy
  - Emit hreflang alternates and avoid shipping all translations to the client
  - Set up next-intl (routing, proxy, request config, useTranslations/getTranslations, navigation)
---

## Explain it like I'm 10

Internationalisation means making your site work in several languages and regions. Usually the language is part of the address, like /en/about and /fr/about. The proxy can pick a language from the browser's preferences and redirect. Libraries like next-intl provide translations, and special tags tell search engines about each language version.

Think of a museum with signs in several languages. You enter through the French door or the English door, and every sign inside matches that language.

Example: a visitor whose browser prefers French visits /about. The proxy redirects to /fr/about, and the page loads French messages: "À propos".

**Words to know**
- **i18n**: short for internationalisation.
- **Locale**: a language and region, like en-GB.
- **[lang] segment**: a dynamic route segment holding the locale.
- **Accept-Language**: a request header listing the browser's preferred languages.
- **hreflang**: tags linking language versions for search engines.
- **next-intl**: a translation library for Next.js.

## Pages vs App Router

The Pages Router had built-in `i18n: { locales, defaultLocale }` in `next.config`. The **App Router does not**:
you build it from primitives (or use **next-intl**, the most common library).

```text
app/
  [lang]/
    layout.tsx            <html lang={lang}>
    page.tsx
    dictionaries.ts       "server-only"; import(`./dictionaries/${lang}.json`)
proxy.ts                  redirect / -> /en (or rewrite, hiding the default locale)
```

```tsx
// app/[lang]/layout.tsx
export async function generateStaticParams() { return [{ lang: "en" }, { lang: "de" }]; }
export default async function Layout({ children, params }: LayoutProps<"/[lang]">) {
  const { lang } = await params;
  return <html lang={lang}><body>{children}</body></html>;
}
// app/[lang]/page.tsx
const dict = await getDictionary(lang);   // stays on the server; only rendered strings reach the client
```

Key points:
- Translations loaded in Server Components cost **zero client JS**; only pass the subset a Client Component needs.
- `generateStaticParams` for locales keeps every locale static.
- Validate `lang` (`notFound()` for unknown) so `/xx` does not render.
- Formatting: `Intl.DateTimeFormat`/`NumberFormat` with explicit locale and time zone (also avoids hydration mismatches).
- SEO: `alternates: { languages: { en: "/en/x", de: "/de/x" } }` in metadata emits `hreflang` links; add `x-default`.
- RTL: `dir="rtl"` on `<html>` for `ar`, `he`.

## `next/root-params` (16)

The locale is needed everywhere (data utilities, nested components). Instead of prop drilling, a dynamic segment
**above the root layout** (`app/[lang]/layout.tsx` is the root layout) is a **root parameter**, readable from any
Server Component or server utility:

```ts
// app/[lang]/dictionaries.ts
import { lang } from "next/root-params";          // export names come from the folder names
export async function getDictionary() {
  const l = await lang();
  return (await import(`./dictionaries/${l}.json`)).default;
}
```

It works in Server Components and server-side utilities, **not** in Client Components, Server Actions or route
handlers, and files that import it fail the build if pulled into client code.

## next-intl: the library most teams use

[next-intl](https://next-intl.dev) wraps the same primitives. Know its pieces (v4 with Next 16):

```text
src/
  i18n/routing.ts       defineRouting({ locales: ["en", "de"], defaultLocale: "en", localePrefix: "as-needed" })
  i18n/navigation.ts    export const { Link, redirect, usePathname, useRouter, getPathname } = createNavigation(routing)
  i18n/request.ts       export default getRequestConfig(...)   -> { locale, messages } per request
  proxy.ts              export default createMiddleware(routing)   (was middleware.ts before Next 16)
  app/[locale]/layout.tsx
messages/en.json, messages/de.json
next.config.ts          export default createNextIntlPlugin()(nextConfig)   (points at i18n/request.ts)
```

```ts
// src/i18n/request.ts
import { getRequestConfig } from "next-intl/server";
import { hasLocale } from "next-intl";
import { notFound } from "next/navigation";
import * as rootParams from "next/root-params";
import { routing } from "./routing";

export default getRequestConfig(async ({ locale }) => {
  if (!locale) {                                   // normal case: read the [locale] root param
    const value = await rootParams.locale();
    if (hasLocale(routing.locales, value)) locale = value; else notFound();
  }
  return { locale, messages: (await import(`../../messages/${locale}.json`)).default };
});
```

```tsx
// a sync Server Component or a Client Component
import { useTranslations } from "next-intl";
export function Hero({ name }: { name: string }) {
  const t = useTranslations("Home");
  return <h1>{t("greeting", { name })}</h1>;            // "greeting": "Hello {name}!"
}
// an async Server Component, generateMetadata, a Server Action
import { getTranslations } from "next-intl/server";
const t = await getTranslations({ locale, namespace: "Home" });
// ICU messages: "cart": "{count, plural, =0 {Your cart is empty} one {# item} other {# items}}"
```

What each piece does and the details interviewers ask:

- **`createMiddleware(routing)`** in `proxy.ts` negotiates the locale (prefix in the URL, then the `NEXT_LOCALE` cookie, then `Accept-Language`), redirects or rewrites, sets the cookie and emits `link` alternate headers for hreflang. Give it a matcher that skips `/api`, `/_next` and files with dots.
- **`localePrefix`**: `"always"` (`/en/...` everywhere), `"as-needed"` (no prefix for the default locale; rewrite), or `"never"` (locale from cookie only, so no locale in URLs and weak SEO).
- **`createNavigation`** gives locale-aware `Link`, `redirect`, `useRouter`, `usePathname` (pathname without the prefix). Use them instead of `next/link` so links keep the current locale.
- **`useTranslations`** works in Client Components and in **non-async** Server Components; async components use **`getTranslations`**. `useFormatter`/`getFormatter` format dates and numbers with the request's locale and time zone (configure `timeZone` in `getRequestConfig` to avoid hydration mismatches).
- **Client bundles**: messages used only by Server Components never reach the browser. Client Components get messages through `NextIntlClientProvider` in the layout. Pass only the namespaces they need (`pick(messages, ["Cart"])`) so you do not ship every string.
- **Static rendering**: with root params (`next/root-params` stable by default in 16.3+, `experimental.rootParams` before), pages can stay static with `generateStaticParams` returning every locale. The older `setRequestLocale(locale)` call at the top of every layout and page is now documented as a **legacy** API kept for backwards compatibility; without it (or root params) next-intl opts routes into dynamic rendering.
- Type safety: augment `AppConfig` with your `Messages` type so `t("Home.typo")` is a compile error.

## Simulation: locale-prefixed routing

```typescript run
const LOCALES = ["en", "de", "fr"], DEFAULT = "en";
function route(path: string, pick: string) {
  const first = path.split("/")[1];
  if (LOCALES.includes(first)) return `serve ${path}`;
  return `redirect /${pick}${path === "/" ? "" : path}`;
}
console.log(route("/", "de"));
console.log(route("/pricing", "en"));
console.log(route("/fr/pricing", "en"));
console.log("default locale:", DEFAULT);
```

## Exercise: Accept-Language negotiation

Implement `negotiate(header, cookie, supported, fallback)`: a supported `NEXT_LOCALE` cookie wins; otherwise
parse the header (`"de-CH,de;q=0.9,en;q=0.8"`), sort by `q` (default 1, stable for ties), and return the first
supported match, trying the full tag then its base language (`de-CH` -> `de`); else the fallback.

```typescript exercise id=negotiate
function negotiate(header: string, cookie: string | undefined, supported: string[], fallback: string): string {
  // TODO
  return fallback;
}
const sup = ["en", "de", "fr-CA"];
console.log(negotiate("de-CH,de;q=0.9,en;q=0.8", undefined, sup, "en"));
console.log(negotiate("fr-CA;q=0.5,en;q=0.7", undefined, sup, "en"));
console.log(negotiate("es,it;q=0.9", undefined, sup, "en"));
console.log(negotiate("de", "fr-CA", sup, "en"));
console.log(negotiate("", "xx", sup, "de"));
```

```text expect id=negotiate
de
en
en
fr-CA
de
```

```typescript solution id=negotiate
function negotiate(header: string, cookie: string | undefined, supported: string[], fallback: string): string {
  if (cookie && supported.includes(cookie)) return cookie;
  const prefs = header.split(",").map((p, i) => {
    const [tag, ...params] = p.trim().split(";");
    const q = params.find((x) => x.trim().startsWith("q="));
    return { tag: tag.trim(), q: q ? parseFloat(q.split("=")[1]) : 1, i };
  }).filter((p) => p.tag).sort((a, b) => b.q - a.q || a.i - b.i);
  for (const p of prefs) {
    if (supported.includes(p.tag)) return p.tag;
    const base = p.tag.split("-")[0];
    if (supported.includes(base)) return base;
  }
  return fallback;
}
const sup = ["en", "de", "fr-CA"];
console.log(negotiate("de-CH,de;q=0.9,en;q=0.8", undefined, sup, "en"));
console.log(negotiate("fr-CA;q=0.5,en;q=0.7", undefined, sup, "en"));
console.log(negotiate("es,it;q=0.9", undefined, sup, "en"));
console.log(negotiate("de", "fr-CA", sup, "en"));
console.log(negotiate("", "xx", sup, "de"));
```

## Exercise: next-intl hrefs and plurals

Two pieces of next-intl behaviour. `href(path, locale, mode, def)` returns the URL that next-intl's `Link` would
produce: with `"always"` every locale is prefixed; with `"as-needed"` only non-default locales are; with `"never"`
there is no prefix. A root path with a prefix is `/<locale>` (no trailing slash).
`plural(count)` implements `{count, plural, =0 {Your cart is empty} one {# item} other {# items}}` for English
(`#` is replaced by the number; `=0` wins over the category; `one` is exactly 1).

```typescript exercise id=next-intl-basics
function href(path: string, locale: string, mode: "always" | "as-needed" | "never", def: string): string {
  // TODO
  return path;
}
function plural(count: number): string {
  // TODO
  return "";
}
console.log(href("/about", "de", "always", "en"), href("/about", "en", "always", "en"));
console.log(href("/about", "en", "as-needed", "en"), href("/", "de", "as-needed", "en"));
console.log(href("/about", "de", "never", "en"));
console.log([0, 1, 2, 21].map(plural).join(" | "));
```

```text expect id=next-intl-basics
/de/about /en/about
/about /de
/about
Your cart is empty | 1 item | 2 items | 21 items
```

```typescript solution id=next-intl-basics
function href(path: string, locale: string, mode: "always" | "as-needed" | "never", def: string): string {
  const prefixed = mode === "always" || (mode === "as-needed" && locale !== def);
  if (!prefixed) return path;
  return path === "/" ? `/${locale}` : `/${locale}${path}`;
}
function plural(count: number): string {
  if (count === 0) return "Your cart is empty";
  return count === 1 ? `${count} item` : `${count} items`;
}
console.log(href("/about", "de", "always", "en"), href("/about", "en", "always", "en"));
console.log(href("/about", "en", "as-needed", "en"), href("/", "de", "as-needed", "en"));
console.log(href("/about", "de", "never", "en"));
console.log([0, 1, 2, 21].map(plural).join(" | "));
```

## Interview check

**Q: Walk me through a next-intl setup in the App Router.**
> `i18n/routing.ts` with `defineRouting` (locales, default, `localePrefix`), `proxy.ts` exporting `createMiddleware(routing)` for detection (prefix, `NEXT_LOCALE` cookie, `Accept-Language`) and redirects, `i18n/request.ts` with `getRequestConfig` loading messages for the locale (from `next/root-params`), the plugin in `next.config`, `app/[locale]/` routes with `generateStaticParams`, `useTranslations` / `getTranslations` in components and `createNavigation` for locale-aware links.

**Q: How does next-intl keep pages static?**
> Through root params: the locale comes from the `[locale]` segment above the root layout, so pages listed in `generateStaticParams` prerender per locale. Older code calls `setRequestLocale(locale)` in every layout and page for the same effect (now a legacy API); without either, using translations opts the route into dynamic rendering.


**Q: Does the App Router have built-in i18n routing?**
> No. The `i18n` config is Pages-Router-only. Use a `[lang]` segment with `generateStaticParams`, locale detection in proxy, and server-loaded dictionaries, or a library such as next-intl.

**Q: How do you keep translations out of the client bundle?**
> Load dictionaries in Server Components (`server-only` module, dynamic import per locale) and pass only the needed strings to Client Components.

**Q: How do you tell search engines about translations?**
> `alternates.languages` in metadata (hreflang links) plus `x-default`, and sitemap entries with alternates.

