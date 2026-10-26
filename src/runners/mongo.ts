import { buildResult } from "@/lib/normalize";
import type { Runner } from "@/lib/types";
import { isDeclaration, splitStatements } from "./jsShell";

/* eslint-disable @typescript-eslint/no-explicit-any */
type Doc = Record<string, any>;
type Mingo = typeof import("mingo");

let mingo: Mingo | null = null;
let idCounter = 0;

/** mongosh-style ObjectId stand-in: deterministic, readable, sortable. */
class ObjectId {
  readonly str: string;
  constructor(str?: string) {
    this.str = str ?? (Date.now().toString(16) + (++idCounter).toString(16).padStart(8, "0")).slice(0, 24).padEnd(24, "0");
  }
  toString() {
    return this.str;
  }
  toJSON() {
    return `ObjectId("${this.str}")`;
  }
}

class Cursor {
  private _sort?: Doc;
  private _limit?: number;
  private _skip?: number;
  constructor(private docs: Doc[], private query: Doc, private projection?: Doc) {}
  sort(s: Doc) {
    this._sort = s;
    return this;
  }
  limit(n: number) {
    this._limit = n;
    return this;
  }
  skip(n: number) {
    this._skip = n;
    return this;
  }
  count() {
    return this.toArray().length;
  }
  toArray(): Doc[] {
    let c = mingo!.find(this.docs, this.query, this.projection ?? {});
    if (this._sort) c = c.sort(this._sort);
    if (this._skip) c = c.skip(this._skip);
    if (this._limit) c = c.limit(this._limit);
    // Real MongoDB hands back copies: mutating a fetched document must never change stored data.
    return (c.all() as Doc[]).map(copyDoc);
  }
  pretty() {
    return this;
  }
  forEach(fn: (d: Doc) => void) {
    this.toArray().forEach(fn);
  }
  map<T>(fn: (d: Doc) => T) {
    return this.toArray().map(fn);
  }
  /** Marker so the shell knows to auto-print results. */
  get __isCursor() {
    return true;
  }
}

/** Deep-copies plain objects and arrays; keeps ObjectId, Date and other class instances as they are. */
function copyDoc<T>(v: T): T {
  if (Array.isArray(v)) return v.map(copyDoc) as T;
  if (v && typeof v === "object" && Object.getPrototypeOf(v) === Object.prototype) {
    const out: Record<string, unknown> = {};
    for (const [k, x] of Object.entries(v)) out[k] = copyDoc(x);
    return out as T;
  }
  return v;
}

class Collection {
  docs: Doc[] = [];
  constructor(public name: string) {}

  private withId(d: Doc): Doc {
    return "_id" in d ? { ...d } : { _id: new ObjectId(), ...d };
  }
  insertOne(d: Doc) {
    const doc = this.withId(d);
    if (this.docs.some((x) => String(x._id) === String(doc._id)))
      throw new Error(`E11000 duplicate key error collection: ${this.name} dup key: { _id: ${JSON.stringify(doc._id)} }`);
    this.docs.push(doc);
    return { acknowledged: true, insertedId: doc._id };
  }
  insertMany(ds: Doc[]) {
    const ids = ds.map((d) => this.insertOne(d).insertedId);
    return { acknowledged: true, insertedCount: ids.length, insertedIds: ids };
  }
  find(q: Doc = {}, p?: Doc) {
    return new Cursor(this.docs, q, p);
  }
  findOne(q: Doc = {}, p?: Doc) {
    return new Cursor(this.docs, q, p).limit(1).toArray()[0] ?? null;
  }
  countDocuments(q: Doc = {}) {
    return new Cursor(this.docs, q).count();
  }
  estimatedDocumentCount() {
    return this.docs.length;
  }
  distinct(field: string, q: Doc = {}) {
    const vals = new Cursor(this.docs, q).toArray().map((d) => d[field]).flat();
    return [...new Set(vals.map((v) => JSON.stringify(v)))].map((s) => JSON.parse(s));
  }
  updateOne(q: Doc, u: Doc, opts: Doc = {}) {
    const r = mingo!.updateOne(this.docs, q, u as any);
    if (r.matchedCount === 0 && opts.upsert) {
      const doc = this.applyUpsert(q, u);
      return { acknowledged: true, matchedCount: 0, modifiedCount: 0, upsertedId: doc._id, upsertedCount: 1 };
    }
    return { acknowledged: true, matchedCount: r.matchedCount, modifiedCount: r.modifiedCount, upsertedCount: 0 };
  }
  updateMany(q: Doc, u: Doc, opts: Doc = {}) {
    const r = mingo!.updateMany(this.docs, q, u as any);
    if (r.matchedCount === 0 && opts.upsert) {
      const doc = this.applyUpsert(q, u);
      return { acknowledged: true, matchedCount: 0, modifiedCount: 0, upsertedId: doc._id, upsertedCount: 1 };
    }
    return { acknowledged: true, matchedCount: r.matchedCount, modifiedCount: r.modifiedCount, upsertedCount: 0 };
  }
  private applyUpsert(q: Doc, u: Doc) {
    const base: Doc = {};
    for (const [k, v] of Object.entries(q)) if (typeof v !== "object" || v === null) base[k] = v;
    mingo!.update(base, u as any);
    return this.insertOne(base) && this.docs[this.docs.length - 1];
  }
  replaceOne(q: Doc, doc: Doc) {
    const idx = this.docs.findIndex((d) => mingo!.find([d], q).all().length > 0);
    if (idx === -1) return { acknowledged: true, matchedCount: 0, modifiedCount: 0 };
    this.docs[idx] = { _id: this.docs[idx]._id, ...doc };
    return { acknowledged: true, matchedCount: 1, modifiedCount: 1 };
  }
  deleteOne(q: Doc = {}) {
    const idx = this.docs.findIndex((d) => mingo!.find([d], q).all().length > 0);
    if (idx >= 0) this.docs.splice(idx, 1);
    return { acknowledged: true, deletedCount: idx >= 0 ? 1 : 0 };
  }
  deleteMany(q: Doc = {}) {
    const before = this.docs.length;
    const keep = this.docs.filter((d) => mingo!.find([d], q).all().length === 0);
    this.docs = keep;
    return { acknowledged: true, deletedCount: before - keep.length };
  }
  aggregate(pipeline: Doc[]) {
    const res = mingo!.aggregate(this.docs, pipeline, { collectionResolver: (n: string) => db.getCollection(n).docs } as any);
    return new ArrayResult(res as Doc[]);
  }
  createIndex(spec: Doc) {
    return Object.entries(spec)
      .map(([k, v]) => `${k}_${v}`)
      .join("_");
  }
  drop() {
    db.collections.delete(this.name);
    return true;
  }
  bulkWrite(ops: Doc[]) {
    let inserted = 0,
      modified = 0,
      deleted = 0;
    for (const op of ops) {
      if (op.insertOne) {
        this.insertOne(op.insertOne.document);
        inserted++;
      } else if (op.updateOne) modified += this.updateOne(op.updateOne.filter, op.updateOne.update, op.updateOne).modifiedCount;
      else if (op.updateMany) modified += this.updateMany(op.updateMany.filter, op.updateMany.update, op.updateMany).modifiedCount;
      else if (op.deleteOne) deleted += this.deleteOne(op.deleteOne.filter).deletedCount;
      else if (op.deleteMany) deleted += this.deleteMany(op.deleteMany.filter).deletedCount;
    }
    return { acknowledged: true, insertedCount: inserted, modifiedCount: modified, deletedCount: deleted };
  }
}

/** aggregate() result: array-like with toArray() so both `.toArray()` and direct echo work. */
class ArrayResult extends Array<Doc> {
  constructor(items: Doc[]) {
    super();
    this.push(...items);
  }
  toArray() {
    return [...this];
  }
  pretty() {
    return this;
  }
}

class Db {
  collections = new Map<string, Collection>();
  getCollection(name: string) {
    let c = this.collections.get(name);
    if (!c) {
      c = new Collection(name);
      this.collections.set(name, c);
    }
    return c;
  }
  getCollectionNames() {
    return [...this.collections.keys()].sort();
  }
  createCollection(name: string) {
    this.getCollection(name);
    return { ok: 1 };
  }
  dropDatabase() {
    this.collections.clear();
    return { ok: 1, dropped: "learn" };
  }
  stats() {
    return { db: "learn", collections: this.collections.size, objects: [...this.collections.values()].reduce((n, c) => n + c.docs.length, 0) };
  }
}

let db = new Db();

/** `db.users` style access via Proxy; `db.getCollection("x")` and methods still work. */
function makeDbProxy(target: Db) {
  return new Proxy(target, {
    get(t, prop) {
      if (typeof prop === "symbol" || prop in t) return (t as any)[prop];
      return t.getCollection(String(prop));
    },
  });
}

function fmt(v: unknown, indent = 2): string {
  if (v === undefined) return "undefined";
  if (v === null) return "null";
  if (v instanceof ObjectId) return v.toJSON();
  if (v instanceof Date) return `ISODate("${v.toISOString()}")`;
  if (Array.isArray(v) || (typeof v === "object" && v !== null)) {
    return JSON.stringify(
      v,
      (_k, x) => (x instanceof ObjectId ? x.toJSON() : x instanceof Date ? `ISODate("${x.toISOString()}")` : x),
      indent
    ).replace(/"(ObjectId\(\\"[0-9a-f]+\\"\))"/g, (_m, g) => g.replace(/\\"/g, '"')).replace(/"(ISODate\(\\"[^"]+\\"\))"/g, (_m, g) => g.replace(/\\"/g, '"'));
  }
  return typeof v === "string" ? v : String(v);
}

async function init(onStatus?: (m: string) => void) {
  if (mingo) return;
  onStatus?.("Loading MongoDB query engine…");
  mingo = await import("mingo");
}

export const mongoRunner: Runner = {
  id: "mongo",
  label: "MongoDB shell (in-browser)",
  note: "An in-memory MongoDB emulator with mongosh syntax: db.<collection>.find/insert/update/delete/aggregate. Query and aggregation operators are evaluated by the mingo engine, so $match, $group, $lookup, $unwind and friends behave like the real server.",
  init,
  async run(code, opts) {
    await init();
    const started = performance.now();
    const out: string[] = [];
    let stderr = "";
    const print = (...a: unknown[]) => out.push(a.map((x) => fmt(x)).join(" "));

    const runScript = async (src: string, echo: boolean) => {
      const scope: Doc = {};
      const proxy = makeDbProxy(db);
      // Shared scope across statements: declarations are hoisted onto `scope` by rewriting.
      for (const raw of splitStatements(src)) {
        const stmt = raw.replace(/^(const|let|var)\s+/, "scope.");
        const expression = !isDeclaration(raw) && !stmt.startsWith("scope.");
        const body = expression ? `return (${stmt});` : `${stmt};`;
        const fn = new Function("db", "print", "printjson", "ObjectId", "ISODate", "scope", "console", `with (scope) { ${body} }`);
        const result = await fn(proxy, print, print, (s?: string) => new ObjectId(s), (s?: string) => (s ? new Date(s) : new Date()), scope, { log: print });
        if (echo && expression && result !== undefined) {
          const val = result instanceof Cursor ? result.toArray() : result;
          out.push(fmt(val));
        }
      }
    };

    try {
      if (opts?.setup && opts.setup !== lastSetup) {
        db = new Db();
        lastSetup = opts.setup;
        await runScript(opts.setup, false);
      } else if (!opts?.setup && !lastSetup) {
        /* keep state between runs in free-play mode */
      }
      await runScript(code, true);
    } catch (e) {
      stderr = e instanceof Error ? `${e.name}: ${e.message}` : String(e);
    }
    return buildResult({ stdout: out.join("\n"), stderr, tables: [], durationMs: performance.now() - started });
  },
  async reset() {
    db = new Db();
    lastSetup = undefined;
  },
};

let lastSetup: string | undefined;
