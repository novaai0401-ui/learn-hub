---
title: user-event versus fireEvent
description: Why a click is many events, and how to drive keyboard, hover and paste.
minutes: 11
objectives:
  - Explain what user-event simulates
  - Use userEvent.setup correctly
  - Test keyboard and focus behaviour
---

## Explain it like I'm 10

fireEvent sends one single event to an element. user-event acts like a real person, sending the whole chain of events that a real click or key press makes. That catches bugs fireEvent misses.

It is like the difference between poking a doorbell's wire and actually pressing the button. A real press involves moving your finger over, pushing down, letting go, and the bell ringing.

Tiny example: one real click sends pointer down, mouse down, focus, pointer up, mouse up, and click. fireEvent sends only the click. Typing "hi" into a box sends key down, input and key up for each letter. A disabled button ignores a user-event click, as it would for a real user.

Words to know:
- Event: a signal that something happened, like a click.
- fireEvent: sends one chosen event directly.
- user-event: simulates full user interactions.
- Focus: which element receives keyboard input.
- Hover: moving the pointer over an element.
- Paste: inserting clipboard text.
- Pointer events: events for mouse, pen or touch movement.

## One click, many events

`fireEvent.click(el)` dispatches exactly one event. A real click is `pointerdown`, `mousedown`, focus change, `pointerup`,
`mouseup`, `click`. **user-event 14** simulates the interaction, respects `disabled` and `pointer-events: none`, moves focus, and types
key by key.

```ts run
function fireClick(log: string[]) { log.push("click"); }
function userClick(el: { disabled: boolean; focusable: boolean }, log: string[]) {
  if (el.disabled) return; // a user cannot click a disabled button
  log.push("pointerdown", "mousedown");
  if (el.focusable) log.push("focus");
  log.push("pointerup", "mouseup", "click");
}
const a: string[] = [], b: string[] = [];
fireClick(a);
userClick({ disabled: false, focusable: true }, b);
console.log(a.join(" "));
console.log(b.join(" "));
const c: string[] = [];
userClick({ disabled: true, focusable: true }, c);
console.log(c.length);
```

## The real API

```tsx
import userEvent from "@testing-library/user-event";

test("adds", async () => {
  const user = userEvent.setup(); // before render
  render(<Form />);
  await user.type(screen.getByLabelText("Name"), "Ada{Enter}");
  await user.keyboard("{Shift>}A{/Shift}");
  await user.tab();
  expect(screen.getByRole("button", { name: "Save" })).toHaveFocus();
  await user.selectOptions(screen.getByRole("combobox"), "IN");
  await user.upload(screen.getByLabelText("Photo"), new File(["x"], "a.png", { type: "image/png" }));
  await user.hover(screen.getByText("Help"));
  await user.paste("pasted");
});
```

All methods are **async**, so always `await` them. Call `setup()` per test, before rendering, so that one session keeps pointer and
keyboard state. Use `fireEvent` for events with no user equivalent, like `scroll` or a custom event.

## Exercise: type into an input

`user.type` clicks, then types each character, firing `keydown`, `input`, `keyup`. Maxlength is respected: past it, no `input`
fires. Simulate typing `abcd` into an input with `maxLength` 3. Print the final value and how many `input` events fired.

```ts exercise id=typing
const maxLength = 3;
let value = "", inputs = 0;
// TODO
console.log(value);
console.log(inputs);
```

```text expect id=typing
abc
3
```

```ts solution id=typing
const maxLength = 3;
let value = "", inputs = 0;
for (const ch of "abcd") {
  if (value.length < maxLength) { value += ch; inputs++; }
}
console.log(value);
console.log(inputs);
```

## Interview check

**Q: Why prefer user-event?**
> It reproduces the sequence and rules of real input, so tests catch bugs such as a disabled button that still fires, or focus logic. `fireEvent` dispatches a single synthetic event.

**Q: Why is `userEvent.setup()` called per test?**
> It creates a session sharing input state. Direct calls such as `userEvent.click` are possible but each builds a separate session, and the methods don't keep state.

**Q: How do you combine user-event with fake timers?**
> `userEvent.setup({ advanceTimers: vi.advanceTimersByTime })`, or `delay: null`. Otherwise its internal delay waits for a timer that never fires, and the test hangs.

**Q: How do you test keyboard navigation?**
> `user.tab()` and `user.keyboard("{ArrowDown}")`, then `toHaveFocus()`. jsdom does simple focus, so real focus traps deserve a browser test as well.

**Q: When is `fireEvent` still right?**
> For events no user action generates directly in jsdom, such as `scroll` or `transitionEnd`.
