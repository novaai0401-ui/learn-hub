---
title: Form design
description: Labels, layout, input types, autofill and when to validate.
minutes: 13
objectives:
  - Lay out a form that converts
  - Choose the right input types and autocomplete
  - Time validation correctly
---

## Explain it like I'm 10

Forms are how people give information, like signing up or paying. Good forms have clear visible labels, one column, the right input types so phones show the right keyboard, autofill support, and checks at a sensible moment.

It is like filling in a school trip permission slip. Each box has a clear title above it. You go top to bottom. The phone number box only takes numbers. And the teacher does not shout "wrong" while you are still writing.

Tiny example: an email box with type email shows an at sign on phone keyboards. Autocomplete set to email lets the browser fill it. Validation waits until you leave the box, not after each letter, and shows "Enter an email like name@example.com".

Words to know:
- Form: a set of fields for entering information.
- Label: the visible name of a field.
- Placeholder: hint text inside an empty field, which should not replace a label.
- Input type: the kind of field, like email or number.
- Autofill: the browser filling saved details.
- Validation: checking entered data is acceptable.
- Inline validation: showing errors next to the field.

## Rules

- A **visible label** on every input. Placeholder is not a label: it vanishes and has low contrast.
- **Single column**: eye path is simple, except for related pairs such as city and postcode.
- Labels on top scan fastest; right-aligned suit dense data entry.
- Ask less. Each field costs. Mark optional fields rather than required when most are required.
- Use `type`, `inputmode` and `autocomplete` so mobile keyboards and password managers work. WCAG 1.3.5 and 3.3.7 touch these.
- Avoid splitting phone or date into many fields, and use sensible formats.
- Multi-step suits long forms: show progress, keep input on back.

```html
<form>
  <label for="e">Email</label><br>
  <input id="e" type="email" autocomplete="email" required aria-describedby="eh"><br>
  <small id="eh">We send the receipt here.</small><br><br>
  <label for="c">Card number</label><br>
  <input id="c" inputmode="numeric" autocomplete="cc-number"><br><br>
  <button>Pay</button>
</form>
```

## When to validate

Reward early, punish late. Do not error while a person is still typing. Validate on blur. Once a field is in error, validate on each
keystroke, so the error clears immediately. Always revalidate on the server.

```js run
function show(state) {
  if (!state.valid && state.blurred) return "show error";
  if (state.valid && state.hadError) return "show success";
  return "stay quiet";
}
console.log(show({ valid: false, blurred: false }));
console.log(show({ valid: false, blurred: true }));
console.log(show({ valid: true, hadError: true }));
```

## Exercise

```js exercise id=phone
// Postel: accept many formats. Return 10-digit India mobile or null; strip spaces, dashes, +91 or leading 0.
function normal(s) {
  return null;
}
console.log(normal("+91 98765-43210"));
console.log(normal("098765 43210"));
console.log(normal("12345"));
```

```text expect id=phone
9876543210
9876543210
null
```

```js solution id=phone
function normal(s) {
  const d = s.replace(/\D/g, "").replace(/^(91|0)(?=\d{10}$)/, "");
  return /^[6-9]\d{9}$/.test(d) ? d : null;
}
console.log(normal("+91 98765-43210"));
console.log(normal("098765 43210"));
console.log(normal("12345"));
```

## Interview check

**Q: Why are placeholders bad labels?**

> They vanish on input, burden memory, and often fail contrast.

**Q: When should validation fire?**

> On blur for new input, live once an error is showing, and always on submit and on the server.

**Q: Should Submit be disabled until valid?**

> Generally no: users cannot learn what is wrong, and disabled buttons often fail focus and contrast. Let them submit and show errors, moving focus to the summary.

**Q: Why autocomplete attributes?**

> Faster input, fewer errors, password manager help, and WCAG 1.3.5.

**Q: Multi-step or a long page?**

> Multi-step for long or branching input, with saved state.

