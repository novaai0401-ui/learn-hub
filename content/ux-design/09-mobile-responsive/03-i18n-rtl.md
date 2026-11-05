---
title: Internationalisation and RTL
description: Text expansion, right-to-left layout, locale formats and Indian languages.
minutes: 12
objectives:
  - Design for text expansion
  - Build layouts that mirror for RTL
  - Avoid locale assumptions in formats and names
---

## Explain it like I'm 10

Internationalisation means building a product so it works in many languages and regions. Text can get much longer when translated, some languages read right to left, and dates, numbers and money are written differently. Indian languages have their own scripts and needs.

It is like a school notice board for a school with many languages. A label that fits in English may need twice the space in German. Arabic notices read from right to left, so the whole board flips. And dates may be written day first or month first.

Tiny example: "Save" in English is 4 letters, but some translations are much longer, so buttons must grow. In Arabic or Hebrew, the back arrow points right. The number one lakh is written 1,00,000 in Indian format and 100,000 in US format.

Words to know:
- Internationalisation, or i18n: preparing a product for many languages and regions.
- Localisation: adapting it for one specific language and region.
- Locale: a language and region setting, like Hindi in India.
- RTL: right-to-left scripts, like Arabic and Hebrew.
- Text expansion: translated text becoming longer.
- Logical properties: CSS like margin-inline-start that flips with direction.
- Script: a writing system, like Devanagari.

## Design for the longest string

English is short. Translated labels grow: short strings can double, and longer sentences commonly grow 30% or so. German, and many Indian languages in their native
scripts, push on button and tab widths. Do not fix widths on text. Test with **pseudo-localisation**, which swaps strings for accented, padded versions and exposes hard-coded text and clipping.

## Right to left

Arabic, Hebrew, Persian and Urdu run right to left. Set `dir="rtl"` on the root, plus `lang`, then let logical properties work.

```css
.card { margin-inline-start: 16px; padding-inline: 12px; border-inline-start: 4px solid; text-align: start; }
[dir="rtl"] .icon-next { transform: scaleX(-1); }
```

Mirror direction-bearing icons (back, next), and leave clocks, logos, phone icons, and media controls alone. Numbers stay left to right inside RTL text.

## Formats and content

Use `Intl.NumberFormat`, `Intl.DateTimeFormat` and `Intl.PluralRules`, never string templates. India groups digits as 12,34,567, dates vary in order, names may lack a surname, and addresses vary, so a free-form field usually beats a rigid split.
Never build a sentence from fragments, since word order changes. Devanagari and other Indic scripts need more line height for marks above and below, and they make `text-transform: uppercase` meaningless. Set `lang` for correct screen reader pronunciation (SC 3.1.1, 3.1.2).

```js run
// Indian digit grouping by hand: last three digits, then pairs.
function inGroup(n) {
  const s = String(n), last = s.slice(-3), rest = s.slice(0, -3);
  return rest ? rest.replace(/\B(?=(\d{2})+$)/g, ",") + "," + last : last;
}
console.log(inGroup(1234567), inGroup(999));
```

## Exercise

```js exercise id=expand
// Does a label still fit? width grows by the factor; report labels that overflow max (in chars).
function overflow(labels, factor, max) {
  return [];
}
console.log(overflow(["Save", "Download report", "Settings"], 1.4, 12).join(", "));
```

```text expect id=expand
Download report
```

```js solution id=expand
function overflow(labels, factor, max) {
  return labels.filter(l => Math.ceil(l.length * factor) > max);
}
console.log(overflow(["Save", "Download report", "Settings"], 1.4, 12).join(", "));
```

"Settings" needs ceil(8 × 1.4) = 12, which fits exactly; "Download report" needs 21.

## Interview check

**Q: How do you prepare a UI for translation?**

> Flexible layout, no text in images, externalised strings with ICU, pseudo-localisation in CI, and real-language review.

**Q: How do you support RTL?**

> `dir` on the root, logical properties, mirror only directional icons, and test with a native reader.

**Q: Why not concatenate strings?**

> Word order and agreement change, so fragments are untranslatable.

**Q: What goes wrong with Indian languages?**

> Line height clipping marks, fonts missing glyphs or inflating payload, and casing rules that do not apply. Subset fonts per script.

**Q: Which formats trip teams?**

> Digit grouping, date order, name and address shapes, currency placement. Use Intl.
