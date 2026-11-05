---
title: Snapshot testing and a snapshot differ
description: How snapshots work, when they help, and an LCS line differ from scratch.
minutes: 13
objectives:
  - Explain the snapshot lifecycle
  - Decide when a snapshot beats an explicit assertion
  - Implement a line differ
---

## Explain it like I'm 10

A snapshot test saves the output the first time, then fails if the output ever changes. It is quick to write, but people often approve changes without reading them. This lesson also builds a differ, which shows exactly which lines changed.

It is like taking a photo of your tidy room. Later you compare a new photo with the old one. It is easy to spot changes, but if you just say "fine, use the new photo" every time, you might accept a mess.

Tiny example: the old output is lines "a, b, c" and the new one "a, x, c". The differ finds the longest shared sequence, "a, c", and reports that x was added and b was removed. Shared lines stay unchanged.

Words to know:
- Snapshot: a saved copy of output.
- Snapshot test: a test comparing output to the saved copy.
- Update: replacing the saved snapshot with new output.
- Differ: code that shows what changed between two texts.
- LCS: longest common subsequence, the longest list of items both texts share in order.
- Snapshot store: where snapshots are kept.

## How it works

`expect(value).toMatchSnapshot()` serialises the value. The first run writes it to a `.snap` file; later runs compare
strings, and a difference fails. `toMatchInlineSnapshot()` stores it in the test file itself, which reviewers actually read.
You accept a change with `vitest -u`.

## The problem with snapshots

A large snapshot of a component tree fails on every markup change, so people run `-u` without reading it. It then asserts
only that "the output is whatever the output is". Use them when:

* The output is small and stable (an error message, a CLI output, a generated SQL string).
* It is reviewable, ideally inline.
* You also mask volatile values such as ids and dates, with property matchers or serializers:

```ts
expect(user).toMatchSnapshot({ id: expect.any(String), createdAt: expect.any(Date) });
```

Prefer explicit assertions for behaviour. In Playwright, `toMatchAriaSnapshot` compares the accessibility tree, which changes
far less than HTML.

## A differ from scratch

A snapshot tool needs a readable diff. The classic method computes a **longest common subsequence** of lines. Lines in the
LCS are unchanged, the rest are removed or added.

```ts run
function diff(a: string[], b: string[]) {
  const dp = Array.from({ length: a.length + 1 }, () => new Array(b.length + 1).fill(0));
  for (let i = a.length - 1; i >= 0; i--)
    for (let j = b.length - 1; j >= 0; j--)
      dp[i][j] = a[i] === b[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
  const out: string[] = [];
  let i = 0, j = 0;
  while (i < a.length || j < b.length) {
    if (i < a.length && j < b.length && a[i] === b[j]) { out.push(`  ${a[i]}`); i++; j++; }
    else if (j < b.length && (i === a.length || dp[i][j + 1] >= dp[i + 1][j])) out.push(`+ ${b[j++]}`);
    else out.push(`- ${a[i++]}`);
  }
  return out;
}
const stored = ["<ul>", "<li>a</li>", "<li>b</li>", "</ul>"];
const actual = ["<ul>", "<li>a</li>", "<li>c</li>", "</ul>"];
console.log(diff(stored, actual).join("\n"));
```

## Exercise: a snapshot store

Implement `matchSnapshot(key, value)`: if the key is absent, store it and return `written`; if it matches, return `pass`;
otherwise return the count of changed lines as `fail N`, where N is the number of positions whose lines differ (compare
line by line). Then add CI behaviour: when `ci` is true, an absent key returns `missing`.

```ts exercise id=snap
const store = new Map<string, string>();
function matchSnapshot(key: string, value: string, ci = false): string {
  // TODO
  return "";
}
console.log(matchSnapshot("a", "x\ny"));
console.log(matchSnapshot("a", "x\ny"));
console.log(matchSnapshot("a", "x\nz"));
console.log(matchSnapshot("b", "new", true));
```

```text expect id=snap
written
pass
fail 1
missing
```

```ts solution id=snap
const store = new Map<string, string>();
function matchSnapshot(key: string, value: string, ci = false): string {
  const old = store.get(key);
  if (old === undefined) {
    if (ci) return "missing";
    store.set(key, value);
    return "written";
  }
  if (old === value) return "pass";
  const a = old.split("\n"), b = value.split("\n");
  let n = 0;
  for (let i = 0; i < Math.max(a.length, b.length); i++) if (a[i] !== b[i]) n++;
  return `fail ${n}`;
}
console.log(matchSnapshot("a", "x\ny"));
console.log(matchSnapshot("a", "x\ny"));
console.log(matchSnapshot("a", "x\nz"));
console.log(matchSnapshot("b", "new", true));
```

## Interview check

**Q: Why do teams come to distrust snapshot tests?**
> Large snapshots break on every change, reviewers do not read the diff, and `-u` becomes a reflex. The test then records rather than specifies.

**Q: When would you use one?**
> For small, stable, reviewable output: error text, serialized config, generated queries. Inline is best, because the expected value sits with the test.

**Q: How do you handle dynamic values?**
> Property matchers such as `expect.any(String)`, custom serializers, or a fixed clock and seed. Never commit a snapshot containing a timestamp.

**Q: Why should CI fail on a missing snapshot?**
> Otherwise a forgotten snapshot file gets written in CI and thrown away, and the test passes without comparing anything.

**Q: What complexity is the LCS differ?**
> O(n×m) time and space. Real tools use Myers' algorithm, O((n+m)D), which is fast when the difference D is small.
