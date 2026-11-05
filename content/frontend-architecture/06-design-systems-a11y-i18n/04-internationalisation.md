---
title: Internationalisation (i18n)
description: ICU MessageFormat and plural rules, the Intl APIs, locale negotiation and fallbacks, per-locale bundle loading, RTL with logical CSS properties, pseudo-localisation and translation workflow at scale.
minutes: 15
objectives:
  - Format messages with ICU syntax and CLDR plural categories through Intl.PluralRules
  - Negotiate a locale with a fallback chain and load message bundles per locale
  - Support RTL layouts with logical properties and dir
  - Set up a translation workflow (extraction, keys, pseudo-localisation, CI checks)
---

## Explain it like I'm 10

Internationalisation means building a site so it can be shown in many languages and regions: translated text, local number and date formats, the right plural forms, and right-to-left layouts.

**Picture it:** a cookbook printed for many countries. You cannot just swap words. "1 apple, 2 apples" works in English, but some languages have different word forms for 2, 5 or 21. Dates are 05/11 in one country and 11/05 in another. Arabic and Hebrew readers start from the right, so the page layout flips.

**Tiny example:** a message "{count, plural, one {# item} other {# items}}" gives "1 item" and "3 items". `Intl.NumberFormat("de-DE")` prints 1234.5 as "1.234,5". A user wanting "fr-CA" falls back to "fr" if Canadian French is missing. Only the chosen language's messages are downloaded.

**Words to know:**
- **i18n**: internationalisation, 18 letters between i and n.
- **Locale**: a language and region, such as en-GB.
- **ICU MessageFormat**: a syntax for messages with plurals and variables.
- **Plural rules**: each language's categories, like one, few, many, other.
- **Intl APIs**: JavaScript's built-in formatters.
- **RTL**: right-to-left scripts.
- **Logical CSS properties**: `margin-inline-start` instead of `margin-left`.
- **Pseudo-localisation**: fake translations to test layouts.

## Messages, not strings

Never build sentences with concatenation: word order, plurals and gender differ by language. Use **ICU MessageFormat** (FormatJS/react-intl, i18next with ICU plugin, Lingui, next-intl):

```text
{count, plural,
  =0 {No messages}
  one {# message from {sender}}
  other {# messages from {sender}}}
```

Plural **categories** come from CLDR: `zero, one, two, few, many, other`. English uses `one`/`other`; Polish uses `one`/`few`/`many`/`other`; Arabic uses all six. `Intl.PluralRules` gives the category for a number in a locale.

```js run
function format(message, values, locale) {
  // supports {name} and {n, plural, =N {...} cat {...}} with # for the number (no nesting of plurals)
  const plural = /\{(\w+),\s*plural,\s*((?:[^{}]*\{[^{}]*(?:\{[^{}]*\}[^{}]*)*\})+)\s*\}/g;
  let out = message.replace(plural, (_, key, body) => {
    const n = values[key];
    const branches = Object.fromEntries([...body.matchAll(/(=?\w+)\s*\{((?:[^{}]|\{[^{}]*\})*)\}/g)].map(m => [m[1], m[2]]));
    const cat = new Intl.PluralRules(locale).select(n);
    const chosen = branches[`=${n}`] ?? branches[cat] ?? branches.other;
    return chosen.replaceAll("#", new Intl.NumberFormat(locale).format(n));
  });
  return out.replace(/\{(\w+)\}/g, (_, k) => values[k]);
}
const msg = "{count, plural, =0 {No messages} one {# message from {sender}} other {# messages from {sender}}}";
for (const count of [0, 1, 5]) console.log(format(msg, { count, sender: "Ann" }, "en"));
for (const n of [1, 2, 5, 22, 25]) console.log(`pl ${n}: ${new Intl.PluralRules("pl").select(n)}`);
console.log("ar 0..3,11,100:", [0, 1, 2, 3, 11, 100].map(n => new Intl.PluralRules("ar").select(n)).join(" "));
```

## Intl for everything else

```js
new Intl.NumberFormat("de-DE", { style: "currency", currency: "EUR" }).format(1234.5);   // "1.234,50 €"
new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeZone: "Europe/London" }).format(date);
new Intl.RelativeTimeFormat("en", { numeric: "auto" }).format(-1, "day");                 // "yesterday"
new Intl.ListFormat("en", { type: "conjunction" }).format(["a", "b", "c"]);               // "a, b, and c"
new Intl.DisplayNames(["fr"], { type: "region" }).of("DE");                                // "Allemagne"
```

Pitfalls: format dates in the **user's time zone** but store UTC; SSR and the client must use the same locale and time zone or hydration mismatches appear; currency comes from the data, not the locale (a German user can pay in USD).

## Locale negotiation and loading

Order of precedence: explicit user choice (account setting, URL segment like `/fr-ca/`), then a cookie, then `Accept-Language` / `navigator.languages`, then the default. Put the locale in the URL for SEO, with `hreflang` alternates.

```js exercise id=fallback
// Implement lookup(bundles, locale, key): try the locale, then its parents by stripping subtags
// ("fr-CA" -> "fr"), then "en". Return the message or "[missing:<key>]".
// Also implement negotiate(requested, available): the first requested locale (or its parent)
// that is available, else "en".
function lookup(bundles, locale, key) {
  // TODO
  return `[missing:${key}]`;
}
function negotiate(requested, available) {
  // TODO
  return "en";
}
const bundles = {
  en: { hello: "Hello", bye: "Bye", cart: "Cart" },
  fr: { hello: "Bonjour", bye: "Au revoir" },
  "fr-CA": { hello: "Allo" },
};
console.log(["hello", "bye", "cart", "nope"].map(k => lookup(bundles, "fr-CA", k)).join(" | "));
console.log(negotiate(["de-AT", "fr-BE", "en-US"], Object.keys(bundles)));
console.log(negotiate(["ja"], Object.keys(bundles)));
```

```text expect id=fallback
Allo | Au revoir | Cart | [missing:nope]
fr
en
```

```js solution id=fallback
function chain(locale) {
  const parts = locale.split("-"), out = [];
  for (let i = parts.length; i > 0; i--) out.push(parts.slice(0, i).join("-"));
  if (!out.includes("en")) out.push("en");
  return out;
}
function lookup(bundles, locale, key) {
  for (const l of chain(locale)) if (bundles[l]?.[key] !== undefined) return bundles[l][key];
  return `[missing:${key}]`;
}
function negotiate(requested, available) {
  for (const r of requested) {
    const parts = r.split("-");
    for (let i = parts.length; i > 0; i--) {
      const cand = parts.slice(0, i).join("-");
      if (available.includes(cand)) return cand;
    }
  }
  return "en";
}
const bundles = {
  en: { hello: "Hello", bye: "Bye", cart: "Cart" },
  fr: { hello: "Bonjour", bye: "Au revoir" },
  "fr-CA": { hello: "Allo" },
};
console.log(["hello", "bye", "cart", "nope"].map(k => lookup(bundles, "fr-CA", k)).join(" | "));
console.log(negotiate(["de-AT", "fr-BE", "en-US"], Object.keys(bundles)));
console.log(negotiate(["ja"], Object.keys(bundles)));
```

(`Intl.LocaleMatcher` is a TC39 proposal; `@formatjs/intl-localematcher` implements the standard "best fit" algorithm.)

**Bundle strategy**: never ship every locale's messages in the main bundle. Load `messages/<locale>.json` per locale (dynamic import or fetched JSON, cached immutably with a content hash), ideally split per route/namespace. With SSR/RSC, render messages on the server and send only what client components need. Polyfill `Intl` only where RUM shows gaps.

## RTL

```css
.card { padding-inline-start: 16px; margin-inline-end: auto; border-inline-start: 4px solid var(--accent); }
/* instead of padding-left / margin-right / border-left */
```

Set `<html lang="ar" dir="rtl">`; use logical properties (`inline-start/end`, `block-start/end`, `inset-inline`), flip directional icons (arrows) but not logos or media controls; use `dir="auto"` on user-generated content.

## Workflow at scale

- **Keys**: stable semantic ids (`checkout.payment.title`) or generated ids from the default message (FormatJS `extract` with `idInterpolationPattern`). Always give translators **context** (description, screenshots).
- **Extraction** in CI produces the source catalogue; a TMS (Phrase, Lokalise, Crowdin, Smartling) syncs translations back by PR.
- **Pseudo-localisation** in dev/test (`[Ĥéļļö ŵöŕļð !!!]`, about 30 to 40 percent longer) exposes hard-coded strings, truncation and concatenation.
- **CI checks**: missing keys, unused keys, ICU syntax errors, placeholders consistent across locales.
- **Per-MFE namespaces**: each MFE owns its catalogue; the shell provides the locale.

## Interview check

**Q: Why not concatenate translated fragments?**
> Word order, plural forms, gender and grammatical case differ across languages, so translators need whole messages with placeholders. ICU MessageFormat expresses plurals and selects inside one translatable unit.

**Q: How do plurals work across languages?**
> CLDR defines categories (zero, one, two, few, many, other) and per-locale rules; `Intl.PluralRules(locale).select(n)` returns the category. Messages provide branches per category plus exact matches like `=0`.

**Q: How do you avoid shipping all translations to every user?**
> Load one locale's messages at runtime (dynamic import or fetch, content-hashed and cached), split by route or namespace, and with server rendering pass only the messages client components need.

**Q: How do you support RTL without a separate stylesheet?**
> Use CSS logical properties and `dir` on the root, mirror directional icons selectively, and test with pseudo-RTL. Tailwind and most DSs offer logical utilities (`ps-4`, `me-auto`).

**Q: What is pseudo-localisation and why run it in CI?**
> Replacing source strings with accented, expanded, bracketed versions. It reveals hard-coded strings, truncation, concatenation and font issues before real translations exist, and can run in visual tests.
