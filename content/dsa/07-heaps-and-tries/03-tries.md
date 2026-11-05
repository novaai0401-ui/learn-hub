---
title: Tries (prefix trees)
description: Implementing a trie with insert, search, startsWith and delete, autocomplete with ranked suggestions, and wildcard search.
minutes: 15
objectives:
  - Implement a trie and state its O(L) costs
  - Build autocomplete that returns top suggestions for a prefix
  - Support wildcard search with DFS over children
---

## Explain it like I'm 10

A trie, or prefix tree, stores words letter by letter in a tree, so words that start the same share a path. It is perfect for autocomplete and "does any word start with this?".

**Picture it:** a tree of road signs. From the start, a sign for "c" leads to a junction with signs "a" and "o". Following c, a, t reaches a flag saying "a word ends here: cat". Following c, a, r reaches "car". The shared "ca" road is built only once.

**Tiny example:** insert "car", "cat", "dog". Searching "ca" as a prefix: yes, two words below it. Searching "ca" as a whole word: no, there is no end flag after "a". A wildcard search for "c.t" tries every letter at the dot.

For autocomplete, each node can keep its top 3 most popular words.

**Words to know:**
- **Trie**: a tree keyed by characters.
- **Prefix**: the start of a word.
- **End-of-word marker**: a flag saying a full word ends at this node.
- **startsWith**: checking if any stored word has a prefix.
- **Autocomplete**: suggesting completions for what has been typed.
- **Wildcard**: a symbol, like a dot, that matches any letter.

## Structure

Each node has a map of children (character to node) and an `end` flag. A word of length L takes O(L) to insert or search, **independent of how many words are stored**. Shared prefixes are stored once.

```text
 words: car, cart, cat, dog
        (root)
        /    \
       c      d
       |      |
       a      o
      / \     |
    r*   t*   g*        * = end of word
    |
    t*
```

| Operation | Trie | Hash set of words |
|---|---|---|
| exact lookup | O(L) | O(L) to hash |
| all words with prefix p | O(|p| + output) | O(n·L) scan |
| memory | can be large (a node per char) | compact |

```js run
class Trie {
  constructor() { this.root = { kids: new Map(), end: false }; }
  insert(w) { let n = this.root; for (const c of w) { if (!n.kids.has(c)) n.kids.set(c, { kids: new Map(), end: false }); n = n.kids.get(c); } n.end = true; }
  walk(s) { let n = this.root; for (const c of s) { n = n.kids.get(c); if (!n) return null; } return n; }
  search(w) { return this.walk(w)?.end === true; }
  startsWith(p) { return this.walk(p) !== null; }
}
const t = new Trie();
for (const w of ["car", "cart", "cat", "dog"]) t.insert(w);
console.log(t.search("car"), t.search("ca"), t.startsWith("ca"), t.startsWith("do"), t.search("dot"));
```

## Exercise: trie with delete and count by prefix

Implement `insert`, `countPrefix(p)` (the number of stored words starting with p) and `delete(w)` (returns true if it was present). Store a `pass` count on each node so that `countPrefix` is O(|p|). On delete, decrement the counts along the path and prune nodes that reach 0.

```js exercise id=dsa-trie-count
class Trie {
  constructor() { this.root = { kids: new Map(), end: 0, pass: 0 }; }
  insert(w) {}
  countPrefix(p) { return 0; }
  delete(w) { return false; }
}
const t = new Trie();
for (const w of ["apple", "app", "apply", "ape", "bat", "app"]) t.insert(w);
console.log(t.countPrefix("ap"), t.countPrefix("app"), t.countPrefix("b"), t.countPrefix("z"));
console.log(t.delete("app"), t.countPrefix("app"), t.delete("app"), t.countPrefix("app"), t.delete("app"));
console.log(t.delete("bat"), t.countPrefix("b"), t.root.kids.has("b"));
```

```text expect id=dsa-trie-count
5 4 1 0
true 3 true 2 false
true 0 false
```

```js solution id=dsa-trie-count
class Trie {
  constructor() { this.root = { kids: new Map(), end: 0, pass: 0 }; }
  insert(w) {
    let n = this.root; n.pass++;
    for (const c of w) {
      if (!n.kids.has(c)) n.kids.set(c, { kids: new Map(), end: 0, pass: 0 });
      n = n.kids.get(c); n.pass++;
    }
    n.end++;
  }
  countPrefix(p) {
    let n = this.root;
    for (const c of p) { n = n.kids.get(c); if (!n) return 0; }
    return n.pass;
  }
  delete(w) {
    const path = [this.root];
    let n = this.root;
    for (const c of w) { n = n.kids.get(c); if (!n) return false; path.push(n); }
    if (n.end === 0) return false;
    n.end--;
    for (let i = 0; i < path.length; i++) path[i].pass--;
    for (let i = path.length - 1; i > 0; i--) if (path[i].pass === 0) path[i - 1].kids.delete(w[i - 1]);
    return true;
  }
}
const t = new Trie();
for (const w of ["apple", "app", "apply", "ape", "bat", "app"]) t.insert(w);
console.log(t.countPrefix("ap"), t.countPrefix("app"), t.countPrefix("b"), t.countPrefix("z"));
console.log(t.delete("app"), t.countPrefix("app"), t.delete("app"), t.countPrefix("app"), t.delete("app"));
console.log(t.delete("bat"), t.countPrefix("b"), t.root.kids.has("b"));
```

## Exercise: autocomplete top 3

Given `(word, weight)` pairs, `suggest(prefix)` returns up to 3 words by weight descending, ties alphabetical. A simple approach: walk to the prefix node, DFS to collect the words, then sort. Production systems precompute the top-k at each node, which makes a query O(|p|) at the cost of extra memory and update work.

```js exercise id=dsa-autocomplete
class Autocomplete {
  constructor(pairs) { this.root = { kids: new Map(), w: null }; }
  suggest(prefix) { return []; }
}
const ac = new Autocomplete([["react", 90], ["redux", 70], ["regex", 70], ["remix", 40], ["rust", 85], ["ruby", 10], ["re", 5]]);
for (const p of ["re", "r", "ru", "x", "redux"]) console.log(p, JSON.stringify(ac.suggest(p)));
```

```text expect id=dsa-autocomplete
re ["react","redux","regex"]
r ["react","rust","redux"]
ru ["rust","ruby"]
x []
redux ["redux"]
```

```js solution id=dsa-autocomplete
class Autocomplete {
  constructor(pairs) {
    this.root = { kids: new Map(), w: null };
    for (const [word, weight] of pairs) {
      let n = this.root;
      for (const c of word) { if (!n.kids.has(c)) n.kids.set(c, { kids: new Map(), w: null }); n = n.kids.get(c); }
      n.w = weight;
    }
  }
  suggest(prefix) {
    let n = this.root;
    for (const c of prefix) { n = n.kids.get(c); if (!n) return []; }
    const found = [];
    const dfs = (node, s) => {
      if (node.w !== null) found.push([s, node.w]);
      for (const [c, k] of node.kids) dfs(k, s + c);
    };
    dfs(n, prefix);
    found.sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1));
    return found.slice(0, 3).map((x) => x[0]);
  }
}
const ac = new Autocomplete([["react", 90], ["redux", 70], ["regex", 70], ["remix", 40], ["rust", 85], ["ruby", 10], ["re", 5]]);
for (const p of ["re", "r", "ru", "x", "redux"]) console.log(p, JSON.stringify(ac.suggest(p)));
```

## Wildcard search

For `"b.d"`, where `.` matches any letter, DFS from the root. On `.`, try every child, and on a letter, follow one edge. The worst case is O(26^dots · L), but it is fast in practice. This is LeetCode 211, "Add and Search Word".

## Interview check

**Q: Trie vs hash set for a dictionary?**
> Both give O(L) exact lookup. A trie adds prefix queries, sorted iteration and shared-prefix compression, but uses much more memory per character (an object or Map per node). Use a hash set unless you need prefix operations.

**Q: How do you reduce a trie's memory?**
> Use arrays of 26 instead of Maps for a fixed alphabet (faster, but sparse). Compress chains of single-child nodes into a **radix tree** (Patricia trie). Or use a DAWG/FST that also shares suffixes (Lucene's FST term dictionary does this).

**Q: Design a typeahead that returns the top 5 suggestions quickly.**
> A trie where each node caches its top 5 (word, score) entries. A query is O(|prefix|). Updates propagate up the path, O(L·k). Add debouncing on the client (module 11), a CDN or edge cache for hot prefixes, and periodic offline rebuilds from query logs.

**Q: Where are tries used in routing?**
> HTTP routers (find-my-way, used by Fastify; httprouter in Go) use radix trees to match path segments and parameters in O(path length). IP routing uses binary tries for longest-prefix match.

**Q: Word Search II complexity with a trie?**
> O(R·C·4·3^(L−1)) worst case, but all words share one DFS. Pruning found words from the trie keeps later searches cheap. Without the trie it's that cost multiplied by the number of words.
