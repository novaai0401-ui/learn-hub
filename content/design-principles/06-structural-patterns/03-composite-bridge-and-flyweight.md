---
title: Composite, bridge and flyweight
description: Composite treats trees and leaves uniformly, bridge separates an abstraction from its implementation axis, flyweight shares intrinsic state to save memory.
minutes: 14
objectives:
  - Model a tree with composite and compute over it recursively
  - Use bridge to avoid a cross-product of subclasses
  - Split intrinsic and extrinsic state for flyweight
---

## Explain it like I'm 10

Three more structural patterns. Composite lets you treat a group and a single item the same way. Bridge separates two things that vary independently. Flyweight saves memory by sharing what many objects have in common.

**Picture it:** composite: a folder can hold files or other folders, and "size" works on both. Bridge: a remote (abstraction) and a TV (implementation) can be mixed freely, any remote with any TV, instead of building one remote per TV. Flyweight: a forest in a game with 10,000 trees shares just three tree types (oak, pine, birch, each with its picture); each tree only stores its own position.

**Tiny example:** a menu with items and sub-menus. Asking the top menu "how many items?" adds up children, which add up their children, until single items answer 1.

**Words to know:**
- **Composite**: a tree where leaves and groups share one interface.
- **Leaf**: an item with no children.
- **Bridge**: splitting an abstraction from its implementation so both can vary.
- **Flyweight**: sharing common data among many objects.
- **Intrinsic state**: shared, unchanging data, like the tree picture.
- **Extrinsic state**: per-object data supplied from outside, like position.

## Composite

Intent: compose objects into tree structures and let clients treat **individual objects and
compositions uniformly**. Examples: the DOM, React element trees, file systems, menus, org charts,
an AST.

```typescript run
interface Node { name: string; size(): number; print(indent?: string): string[] }

class FileNode implements Node {
  constructor(public name: string, private bytes: number) {}
  size() { return this.bytes; }
  print(indent = "") { return [`${indent}${this.name} (${this.bytes})`]; }
}
class Folder implements Node {
  private children: Node[] = [];
  constructor(public name: string) {}
  add(...n: Node[]) { this.children.push(...n); return this; }
  size(): number { return this.children.reduce((s, c) => s + c.size(), 0); }   // recursion through the uniform interface
  print(indent = ""): string[] { return [`${indent}${this.name}/ (${this.size()})`, ...this.children.flatMap((c) => c.print(indent + "  "))]; }
}

const root = new Folder("src").add(
  new FileNode("index.ts", 120),
  new Folder("components").add(new FileNode("Button.tsx", 300), new FileNode("Modal.tsx", 500)),
);
console.log(root.print().join("\n"));
```

Design choice: put `add` only on `Folder` (type-safe, but clients must distinguish) or on the
`Node` interface (uniform, but leaves must throw). GoF calls this the transparency versus safety
trade-off.

## Bridge

Intent: decouple an abstraction from its implementation so the two can vary independently. Without
it you get a **cross product**: `CircleSvg`, `CircleCanvas`, `SquareSvg`, `SquareCanvas`...

```text
 Abstraction (what)          Implementor (how)
   Shape ──────has-a──────▶  Renderer
   ├ Circle                   ├ SvgRenderer
   └ Square                   └ CanvasRenderer
 m shapes + n renderers instead of m × n classes
```

```typescript run
interface Renderer { circle(r: number): string; rect(w: number, h: number): string }
const svg: Renderer = { circle: (r) => `<circle r="${r}"/>`, rect: (w, h) => `<rect w="${w}" h="${h}"/>` };
const canvas: Renderer = { circle: (r) => `ctx.arc(0,0,${r})`, rect: (w, h) => `ctx.fillRect(0,0,${w},${h})` };

abstract class Shape { constructor(protected renderer: Renderer) {} abstract draw(): string }
class Circle extends Shape { constructor(r: Renderer, private radius: number) { super(r); } draw() { return this.renderer.circle(this.radius); } }
class Square extends Shape { constructor(r: Renderer, private side: number) { super(r); } draw() { return this.renderer.rect(this.side, this.side); } }

for (const r of [svg, canvas]) console.log(new Circle(r, 5).draw(), new Square(r, 2).draw());
```

Bridge is designed **up front** to keep two axes independent; adapter is applied **after the fact**
to make mismatched interfaces fit. JDBC (API plus vendor driver) and React's renderer split
(`react` vs `react-dom` / `react-native`) are bridges.

## Flyweight

Intent: share fine-grained objects to support huge numbers of them. Split state into **intrinsic**
(shared, immutable: glyph shape, tree texture) and **extrinsic** (per use, passed in: position).

```typescript run
class TreeType {                      // intrinsic, shared
  constructor(readonly species: string, readonly texture: string) {}
  draw(x: number, y: number) { return `${this.species}@${x},${y}`; }
}
class TreeTypeFactory {
  private pool = new Map<string, TreeType>();
  get(species: string, texture: string) {
    const key = `${species}|${texture}`;
    if (!this.pool.has(key)) this.pool.set(key, new TreeType(species, texture));
    return this.pool.get(key)!;
  }
  get count() { return this.pool.size; }
}

const factory = new TreeTypeFactory();
const forest: { x: number; y: number; type: TreeType }[] = [];
const species = ["oak", "pine", "birch"];
for (let i = 0; i < 10000; i++) forest.push({ x: i % 100, y: Math.floor(i / 100), type: factory.get(species[i % 3], "tex.png") });
console.log("trees:", forest.length, "shared types:", factory.count);
console.log(forest[4].type.draw(forest[4].x, forest[4].y));
```

Front-end relatives: string interning, React reusing the same element object for constant JSX
(hoisted by the compiler), sprite sheets, and list **virtualisation** (render 20 row components
for 10,000 rows, feeding extrinsic data in).

## Exercise: menu composite

Implement `MenuItem(label, price)` and `Menu(label)` with `add(...)`, both with `total()` and
`count()` (number of leaf items). Build the menu below and print the results.

```typescript exercise id=menu-composite
interface Entry { total(): number; count(): number }

class MenuItem implements Entry {
  constructor(public label: string, private price: number) {}
  total() { return 0; } // TODO
  count() { return 0; } // TODO
}
class Menu implements Entry {
  private entries: Entry[] = [];
  constructor(public label: string) {}
  add(...e: Entry[]) { this.entries.push(...e); return this; }
  total() { return 0; } // TODO
  count() { return 0; } // TODO
}

const lunch = new Menu("lunch").add(
  new MenuItem("soup", 4),
  new Menu("mains").add(new MenuItem("pasta", 11), new MenuItem("salad", 8)),
  new Menu("drinks").add(new Menu("hot").add(new MenuItem("tea", 2))),
);
console.log(lunch.total(), lunch.count());
```

```text expect id=menu-composite
25 4
```

```typescript solution id=menu-composite
interface Entry { total(): number; count(): number }

class MenuItem implements Entry {
  constructor(public label: string, private price: number) {}
  total() { return this.price; }
  count() { return 1; }
}
class Menu implements Entry {
  private entries: Entry[] = [];
  constructor(public label: string) {}
  add(...e: Entry[]) { this.entries.push(...e); return this; }
  total(): number { return this.entries.reduce((s, e) => s + e.total(), 0); }
  count(): number { return this.entries.reduce((s, e) => s + e.count(), 0); }
}

const lunch = new Menu("lunch").add(
  new MenuItem("soup", 4),
  new Menu("mains").add(new MenuItem("pasta", 11), new MenuItem("salad", 8)),
  new Menu("drinks").add(new Menu("hot").add(new MenuItem("tea", 2))),
);
console.log(lunch.total(), lunch.count());
```

## Interview check

**Q: What problem does composite solve?**
> Treating leaves and containers through one interface so recursive structures (DOM, menus, file
> trees, ASTs) can be processed without type checks at every level.

**Q: What is the transparency vs safety trade-off in composite?**
> Putting child-management methods on the common interface makes clients uniform but leaves must
> reject them; putting them only on the composite is type-safe but clients must distinguish types.

**Q: Bridge vs adapter?**
> Bridge is designed up front to let an abstraction and its implementation vary independently,
> avoiding m×n subclasses. Adapter retrofits an existing incompatible interface.

**Q: Intrinsic vs extrinsic state in flyweight?**
> Intrinsic state is shared and immutable inside the flyweight (glyph, texture); extrinsic state is
> context-specific and supplied by the client on each call (position, size).

**Q: What is a front-end analogue of flyweight?**
> List virtualisation (a few row components recycled for thousands of rows), string interning, sprite
> sheets and hoisted constant React elements.
