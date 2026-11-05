---
title: Content design and microcopy
description: Writing the interface, voice and tone, labels that act, and readability you can measure.
minutes: 12
objectives:
  - Write labels and buttons that say what happens
  - Separate voice from tone
  - Compute a readability score and know its limits
---

## Explain it like I'm 10

Content design is writing the words in an interface: buttons, labels, messages and help. Words are part of the design. Good microcopy is short, clear, says what happens next, and matches the product's voice. Readability can even be measured.

It is like signs in a school. "Exit" on a door is better than "Egress portal". A button that says "Send message" is clearer than "Submit". A friendly tone helps, but the sign must still be clear.

Tiny example: a button says "OK". Better: "Delete 3 photos". A readability score counts words per sentence and syllables per word; shorter sentences and simpler words score as easier to read.

Words to know:
- Content design: designing the words of a product.
- Microcopy: small bits of interface text, like button labels.
- Voice: the product's consistent personality in writing.
- Tone: how the voice adapts to the situation.
- Readability: how easy text is to read.
- Readability formula: a calculation of reading difficulty from sentence and word length.
- Plain language: simple words and short sentences.

## Words are interface

Most UI is text. NN/g's eye-tracking work shows people scan, so front-load the useful word. **Content design** decides what to say, where, and
whether to say it at all, in place of filling boxes after layout.

Rules that hold up:

- **Verb plus object** on buttons: "Delete 12 invoices", not "OK". (Heuristic 2, and it reduces slips.)
- **Sentence case** reads faster than title case and localises better.
- **Same term everywhere**: pick customer or client, and put it in a glossary.
- **Positive and plain**: "Keep me signed in", never a double negative.
- **Link text stands alone**: "Download the report", not "click here" (SC 2.4.4).

**Voice** is constant, the personality of the product. **Tone** shifts with the moment: playful on success is fine, and playful on a failed payment is not.

A plain-language floor matters for cognitive access too. WCAG 3.1.5 Reading Level (AAA) refers to lower secondary level, and it is a helpful aim even where AAA is not required.

```js run
const button = (verb, n, noun) => `${verb} ${n} ${noun}${n === 1 ? "" : "s"}`;
console.log(button("Delete", 1, "invoice"));
console.log(button("Delete", 12, "invoice"));
```

Real plurals differ across languages, so production code uses `Intl.PluralRules` or ICU messages, never `+ "s"`.

## Measuring readability

Flesch Reading Ease is `206.835 - 1.015 * (words/sentences) - 84.6 * (syllables/words)`. Higher is easier. It knows nothing of meaning and suits only English, so
use it to catch drift, not to approve copy.

## Exercise

```js exercise id=flesch
// Flesch Reading Ease, to 1 decimal.
function flesch(words, sentences, syllables) {
  return 0;
}
console.log(flesch(100, 5, 150).toFixed(1));
console.log(flesch(100, 2, 180).toFixed(1));
```

```text expect id=flesch
59.6
3.8
```

```js solution id=flesch
function flesch(words, sentences, syllables) {
  return 206.835 - 1.015 * (words / sentences) - 84.6 * (syllables / words);
}
console.log(flesch(100, 5, 150).toFixed(1));
console.log(flesch(100, 2, 180).toFixed(1));
```

## Interview check

**Q: Why does button text matter?**

> It sets the outcome before the action. A verb and object reduces errors and makes destructive actions clear; "OK" says nothing.

**Q: Voice versus tone?**

> Voice is the stable personality; tone adapts to the user's moment. Serious failures need a plain, calm tone.

**Q: How does engineering affect copy?**

> Keep strings externalised, allow for expansion, use ICU plurals, and never concatenate sentences.

**Q: Who owns microcopy without a writer?**

> Whoever designs the flow drafts it, using a shared glossary, and it is reviewed with the design.

**Q: Can a readability score approve text?**

> No. It catches long sentences, and ignores meaning. Test comprehension with real readers.
