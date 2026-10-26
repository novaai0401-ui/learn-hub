import { buildResult } from "@/lib/normalize";
import type { Runner } from "@/lib/types";

/**
 * In-memory Redis emulator with redis-cli style output. Supports the commands used by
 * the Redis track: strings, hashes, lists, sets, sorted sets, keys/TTL, transactions.
 */

type Val =
  | { t: "string"; v: string }
  | { t: "hash"; v: Map<string, string> }
  | { t: "list"; v: string[] }
  | { t: "set"; v: Set<string> }
  | { t: "zset"; v: Map<string, number> };

class Store {
  data = new Map<string, Val>();
  expires = new Map<string, number>();
  /** Virtual clock so TTL lessons are deterministic; advanced with the DEBUG SLEEP command. */
  now = 0;

  get(k: string): Val | undefined {
    const exp = this.expires.get(k);
    if (exp !== undefined && exp <= this.now) {
      this.data.delete(k);
      this.expires.delete(k);
      return undefined;
    }
    return this.data.get(k);
  }
  set(k: string, v: Val) {
    this.data.set(k, v);
  }
  del(k: string) {
    this.expires.delete(k);
    return this.data.delete(k);
  }
  typed<V>(k: string, t: Val["t"], create: () => V): V {
    const cur = this.get(k);
    if (!cur) {
      const v = create();
      this.set(k, { t, v } as unknown as Val);
      return v;
    }
    if (cur.t !== t) throw new Error("WRONGTYPE Operation against a key holding the wrong kind of value");
    return cur.v as unknown as V;
  }
}

let store = new Store();
let lastSetup: string | undefined;

/** Tokenize a redis-cli line, honoring double and single quotes. */
export function tokenize(line: string): string[] {
  const out: string[] = [];
  let cur = "";
  let q: string | null = null;
  let has = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (q) {
      if (c === "\\" && q === '"') {
        const n = line[++i];
        cur += n === "n" ? "\n" : n === "t" ? "\t" : n ?? "";
      } else if (c === q) q = null;
      else cur += c;
      continue;
    }
    if (c === '"' || c === "'") {
      q = c;
      has = true;
      continue;
    }
    if (/\s/.test(c)) {
      if (cur || has) out.push(cur);
      cur = "";
      has = false;
      continue;
    }
    cur += c;
  }
  if (cur || has) out.push(cur);
  return out;
}

type Reply = { kind: "int"; v: number } | { kind: "str"; v: string | null } | { kind: "arr"; v: Reply[] } | { kind: "ok"; v: string } | { kind: "err"; v: string };

const int = (v: number): Reply => ({ kind: "int", v });
const str = (v: string | null): Reply => ({ kind: "str", v });
const arr = (v: (string | number | Reply)[]): Reply => ({ kind: "arr", v: v.map((x) => (typeof x === "number" ? int(x) : typeof x === "string" ? str(x) : x)) });
const ok = (v = "OK"): Reply => ({ kind: "ok", v });
const err = (v: string): Reply => ({ kind: "err", v });

function format(r: Reply, indent = ""): string {
  switch (r.kind) {
    case "int":
      return `${indent}(integer) ${r.v}`;
    case "str":
      return r.v === null ? `${indent}(nil)` : `${indent}"${r.v.replace(/"/g, '\\"')}"`;
    case "ok":
      return `${indent}${r.v}`;
    case "err":
      return `${indent}(error) ${r.v}`;
    case "arr":
      if (r.v.length === 0) return `${indent}(empty array)`;
      return r.v
        .map((x, i) => {
          const prefix = `${indent}${i + 1}) `;
          const inner = format(x, "");
          return x.kind === "arr" ? `${prefix}${inner.replace(/\n/g, "\n" + " ".repeat(prefix.length))}` : `${prefix}${inner}`;
        })
        .join("\n");
  }
}

function glob(pattern: string): RegExp {
  return new RegExp("^" + pattern.replace(/[.+^${}()|\\]/g, "\\$&").replace(/\*/g, ".*").replace(/\?/g, ".") + "$");
}

function num(s: string, what = "value"): number {
  const n = Number(s);
  if (!Number.isFinite(n) || !/^-?\d+$/.test(s)) throw new Error(`ERR ${what} is not an integer or out of range`);
  return n;
}
function flt(s: string): number {
  const n = Number(s);
  if (!Number.isFinite(n)) throw new Error("ERR value is not a valid float");
  return n;
}

function exec(argv: string[]): Reply {
  const [cmdRaw, ...a] = argv;
  const cmd = cmdRaw.toUpperCase();
  const need = (n: number) => {
    if (a.length < n) throw new Error(`ERR wrong number of arguments for '${cmd.toLowerCase()}' command`);
  };
  switch (cmd) {
    case "PING":
      return a[0] ? str(a[0]) : ok("PONG");
    case "ECHO":
      need(1);
      return str(a[0]);
    case "FLUSHALL":
    case "FLUSHDB":
      store = new Store();
      return ok();
    case "DBSIZE":
      return int([...store.data.keys()].filter((k) => store.get(k)).length);
    case "DEBUG": {
      // DEBUG SLEEP <seconds> advances the virtual clock so TTL demos are instant.
      if (a[0]?.toUpperCase() === "SLEEP") {
        store.now += flt(a[1] ?? "0") * 1000;
        return ok();
      }
      throw new Error("ERR unknown DEBUG subcommand");
    }
    // ---------- keys ----------
    case "KEYS": {
      need(1);
      const re = glob(a[0]);
      return arr([...store.data.keys()].filter((k) => store.get(k) && re.test(k)).sort());
    }
    case "SCAN": {
      const m = a.indexOf("MATCH");
      const re = glob(m >= 0 ? a[m + 1] : "*");
      return arr([str("0"), arr([...store.data.keys()].filter((k) => store.get(k) && re.test(k)).sort())]);
    }
    case "EXISTS":
      need(1);
      return int(a.filter((k) => store.get(k)).length);
    case "DEL":
    case "UNLINK":
      need(1);
      return int(a.filter((k) => store.get(k) && store.del(k)).length);
    case "TYPE":
      need(1);
      return ok(store.get(a[0])?.t ?? "none");
    case "RENAME": {
      need(2);
      const v = store.get(a[0]);
      if (!v) throw new Error("ERR no such key");
      store.del(a[0]);
      store.set(a[1], v);
      return ok();
    }
    case "EXPIRE":
    case "PEXPIRE": {
      need(2);
      if (!store.get(a[0])) return int(0);
      store.expires.set(a[0], store.now + num(a[1]) * (cmd === "EXPIRE" ? 1000 : 1));
      return int(1);
    }
    case "TTL":
    case "PTTL": {
      need(1);
      if (!store.get(a[0])) return int(-2);
      const e = store.expires.get(a[0]);
      if (e === undefined) return int(-1);
      const ms = e - store.now;
      return int(cmd === "TTL" ? Math.ceil(ms / 1000) : ms);
    }
    case "PERSIST":
      need(1);
      return int(store.get(a[0]) && store.expires.delete(a[0]) ? 1 : 0);
    // ---------- strings ----------
    case "SET": {
      need(2);
      const opts = a.slice(2).map((x) => x.toUpperCase());
      const exists = !!store.get(a[0]);
      if (opts.includes("NX") && exists) return str(null);
      if (opts.includes("XX") && !exists) return str(null);
      store.set(a[0], { t: "string", v: a[1] });
      store.expires.delete(a[0]);
      const ex = opts.indexOf("EX");
      if (ex >= 0) store.expires.set(a[0], store.now + num(a[ex + 3]) * 1000);
      const px = opts.indexOf("PX");
      if (px >= 0) store.expires.set(a[0], store.now + num(a[px + 3]));
      return ok();
    }
    case "SETNX":
      need(2);
      if (store.get(a[0])) return int(0);
      store.set(a[0], { t: "string", v: a[1] });
      return int(1);
    case "SETEX":
      need(3);
      store.set(a[0], { t: "string", v: a[2] });
      store.expires.set(a[0], store.now + num(a[1]) * 1000);
      return ok();
    case "GET": {
      need(1);
      const v = store.get(a[0]);
      if (!v) return str(null);
      if (v.t !== "string") throw new Error("WRONGTYPE Operation against a key holding the wrong kind of value");
      return str(v.v);
    }
    case "GETSET":
    case "GETDEL": {
      need(1);
      const old = store.get(a[0]);
      if (cmd === "GETSET") store.set(a[0], { t: "string", v: a[1] });
      else store.del(a[0]);
      return str(old && old.t === "string" ? old.v : null);
    }
    case "MSET":
      need(2);
      for (let i = 0; i < a.length; i += 2) store.set(a[i], { t: "string", v: a[i + 1] });
      return ok();
    case "MGET":
      need(1);
      return arr(a.map((k) => {
        const v = store.get(k);
        return str(v && v.t === "string" ? v.v : null);
      }));
    case "INCR":
    case "DECR":
    case "INCRBY":
    case "DECRBY": {
      need(cmd.endsWith("BY") ? 2 : 1);
      const cur = store.get(a[0]);
      if (cur && cur.t !== "string") throw new Error("WRONGTYPE Operation against a key holding the wrong kind of value");
      const base = cur ? num(cur.v) : 0;
      const delta = (cmd.endsWith("BY") ? num(a[1]) : 1) * (cmd.startsWith("DECR") ? -1 : 1);
      store.set(a[0], { t: "string", v: String(base + delta) });
      return int(base + delta);
    }
    case "INCRBYFLOAT": {
      need(2);
      const cur = store.get(a[0]);
      const base = cur && cur.t === "string" ? flt(cur.v) : 0;
      const v = String(base + flt(a[1]));
      store.set(a[0], { t: "string", v });
      return str(v);
    }
    case "APPEND": {
      need(2);
      const cur = store.get(a[0]);
      const v = (cur && cur.t === "string" ? cur.v : "") + a[1];
      store.set(a[0], { t: "string", v });
      return int(v.length);
    }
    case "STRLEN": {
      need(1);
      const cur = store.get(a[0]);
      return int(cur && cur.t === "string" ? cur.v.length : 0);
    }
    case "GETRANGE": {
      need(3);
      const cur = store.get(a[0]);
      const s = cur && cur.t === "string" ? cur.v : "";
      const st = num(a[1]), en = num(a[2]);
      return str(s.slice(st < 0 ? s.length + st : st, (en < 0 ? s.length + en : en) + 1));
    }
    // ---------- hashes ----------
    case "HSET":
    case "HMSET": {
      need(3);
      const h = store.typed<Map<string, string>>(a[0], "hash", () => new Map());
      let added = 0;
      for (let i = 1; i < a.length; i += 2) {
        if (!h.has(a[i])) added++;
        h.set(a[i], a[i + 1]);
      }
      return cmd === "HMSET" ? ok() : int(added);
    }
    case "HSETNX": {
      need(3);
      const h = store.typed<Map<string, string>>(a[0], "hash", () => new Map());
      if (h.has(a[1])) return int(0);
      h.set(a[1], a[2]);
      return int(1);
    }
    case "HGET": {
      need(2);
      const v = store.get(a[0]);
      if (!v) return str(null);
      if (v.t !== "hash") throw new Error("WRONGTYPE Operation against a key holding the wrong kind of value");
      return str(v.v.get(a[1]) ?? null);
    }
    case "HMGET": {
      need(2);
      const v = store.get(a[0]);
      return arr(a.slice(1).map((f) => str(v && v.t === "hash" ? v.v.get(f) ?? null : null)));
    }
    case "HGETALL": {
      need(1);
      const v = store.get(a[0]);
      if (!v) return arr([]);
      if (v.t !== "hash") throw new Error("WRONGTYPE Operation against a key holding the wrong kind of value");
      return arr([...v.v.entries()].flat());
    }
    case "HDEL": {
      need(2);
      const v = store.get(a[0]);
      if (!v || v.t !== "hash") return int(0);
      const n = a.slice(1).filter((f) => v.v.delete(f)).length;
      if (v.v.size === 0) store.del(a[0]);
      return int(n);
    }
    case "HEXISTS": {
      need(2);
      const v = store.get(a[0]);
      return int(v && v.t === "hash" && v.v.has(a[1]) ? 1 : 0);
    }
    case "HKEYS":
    case "HVALS":
    case "HLEN": {
      need(1);
      const v = store.get(a[0]);
      const h = v && v.t === "hash" ? v.v : new Map<string, string>();
      if (cmd === "HLEN") return int(h.size);
      return arr(cmd === "HKEYS" ? [...h.keys()] : [...h.values()]);
    }
    case "HINCRBY":
    case "HINCRBYFLOAT": {
      need(3);
      const h = store.typed<Map<string, string>>(a[0], "hash", () => new Map());
      const cur = h.get(a[1]) ?? "0";
      const v = cmd === "HINCRBY" ? String(num(cur) + num(a[2])) : String(flt(cur) + flt(a[2]));
      h.set(a[1], v);
      return cmd === "HINCRBY" ? int(Number(v)) : str(v);
    }
    // ---------- lists ----------
    case "LPUSH":
    case "RPUSH": {
      need(2);
      const l = store.typed<string[]>(a[0], "list", () => []);
      for (const v of a.slice(1)) cmd === "LPUSH" ? l.unshift(v) : l.push(v);
      return int(l.length);
    }
    case "LPOP":
    case "RPOP": {
      need(1);
      const v = store.get(a[0]);
      if (!v || v.t !== "list") return str(null);
      const count = a[1] ? num(a[1]) : undefined;
      const take = () => (cmd === "LPOP" ? v.v.shift() : v.v.pop());
      if (count === undefined) {
        const x = take();
        if (v.v.length === 0) store.del(a[0]);
        return str(x ?? null);
      }
      const out: string[] = [];
      for (let i = 0; i < count && v.v.length; i++) out.push(take()!);
      if (v.v.length === 0) store.del(a[0]);
      return arr(out);
    }
    case "LRANGE": {
      need(3);
      const v = store.get(a[0]);
      const l = v && v.t === "list" ? v.v : [];
      let s = num(a[1]), e = num(a[2]);
      if (s < 0) s = Math.max(l.length + s, 0);
      if (e < 0) e = l.length + e;
      return arr(l.slice(s, e + 1));
    }
    case "LLEN": {
      need(1);
      const v = store.get(a[0]);
      return int(v && v.t === "list" ? v.v.length : 0);
    }
    case "LINDEX": {
      need(2);
      const v = store.get(a[0]);
      const l = v && v.t === "list" ? v.v : [];
      const i = num(a[1]);
      return str(l[i < 0 ? l.length + i : i] ?? null);
    }
    case "LSET": {
      need(3);
      const v = store.get(a[0]);
      if (!v || v.t !== "list") throw new Error("ERR no such key");
      const i = num(a[1]);
      const idx = i < 0 ? v.v.length + i : i;
      if (idx < 0 || idx >= v.v.length) throw new Error("ERR index out of range");
      v.v[idx] = a[2];
      return ok();
    }
    case "LREM": {
      need(3);
      const v = store.get(a[0]);
      if (!v || v.t !== "list") return int(0);
      let count = num(a[1]);
      let removed = 0;
      if (count === 0) {
        const before = v.v.length;
        v.v = v.v.filter((x) => x !== a[2]);
        removed = before - v.v.length;
      } else {
        const fromRight = count < 0;
        count = Math.abs(count);
        const idxs: number[] = [];
        for (let i = 0; i < v.v.length && idxs.length < count; i++) {
          const j = fromRight ? v.v.length - 1 - i : i;
          if (v.v[j] === a[2]) idxs.push(j);
        }
        v.v = v.v.filter((_, i) => !idxs.includes(i));
        removed = idxs.length;
      }
      if (v.v.length === 0) store.del(a[0]);
      return int(removed);
    }
    case "LTRIM": {
      need(3);
      const v = store.get(a[0]);
      if (!v || v.t !== "list") return ok();
      let s = num(a[1]), e = num(a[2]);
      if (s < 0) s = Math.max(v.v.length + s, 0);
      if (e < 0) e = v.v.length + e;
      v.v = v.v.slice(s, e + 1);
      if (v.v.length === 0) store.del(a[0]);
      return ok();
    }
    case "RPOPLPUSH":
    case "LMOVE": {
      const src = store.get(a[0]);
      if (!src || src.t !== "list") return str(null);
      const fromLeft = cmd === "LMOVE" ? a[2]?.toUpperCase() === "LEFT" : false;
      const toLeft = cmd === "LMOVE" ? a[3]?.toUpperCase() === "LEFT" : true;
      const x = fromLeft ? src.v.shift() : src.v.pop();
      if (x === undefined) return str(null);
      if (src.v.length === 0) store.del(a[0]);
      const dst = store.typed<string[]>(a[1], "list", () => []);
      toLeft ? dst.unshift(x) : dst.push(x);
      return str(x);
    }
    // ---------- sets ----------
    case "SADD": {
      need(2);
      const s = store.typed<Set<string>>(a[0], "set", () => new Set());
      let n = 0;
      for (const v of a.slice(1)) if (!s.has(v)) (s.add(v), n++);
      return int(n);
    }
    case "SREM": {
      need(2);
      const v = store.get(a[0]);
      if (!v || v.t !== "set") return int(0);
      const n = a.slice(1).filter((x) => v.v.delete(x)).length;
      if (v.v.size === 0) store.del(a[0]);
      return int(n);
    }
    case "SMEMBERS": {
      need(1);
      const v = store.get(a[0]);
      return arr(v && v.t === "set" ? [...v.v].sort() : []);
    }
    case "SISMEMBER": {
      need(2);
      const v = store.get(a[0]);
      return int(v && v.t === "set" && v.v.has(a[1]) ? 1 : 0);
    }
    case "SCARD": {
      need(1);
      const v = store.get(a[0]);
      return int(v && v.t === "set" ? v.v.size : 0);
    }
    case "SINTER":
    case "SUNION":
    case "SDIFF": {
      need(1);
      const sets = a.map((k) => {
        const v = store.get(k);
        return v && v.t === "set" ? v.v : new Set<string>();
      });
      let res = new Set(sets[0]);
      for (const s of sets.slice(1)) {
        if (cmd === "SINTER") res = new Set([...res].filter((x) => s.has(x)));
        else if (cmd === "SUNION") s.forEach((x) => res.add(x));
        else s.forEach((x) => res.delete(x));
      }
      return arr([...res].sort());
    }
    case "SPOP":
    case "SRANDMEMBER": {
      need(1);
      const v = store.get(a[0]);
      if (!v || v.t !== "set") return str(null);
      const first = [...v.v].sort()[0];
      if (cmd === "SPOP") {
        v.v.delete(first);
        if (v.v.size === 0) store.del(a[0]);
      }
      return str(first ?? null);
    }
    case "SMOVE": {
      need(3);
      const v = store.get(a[0]);
      if (!v || v.t !== "set" || !v.v.has(a[2])) return int(0);
      v.v.delete(a[2]);
      store.typed<Set<string>>(a[1], "set", () => new Set()).add(a[2]);
      return int(1);
    }
    // ---------- sorted sets ----------
    case "ZADD": {
      need(3);
      const z = store.typed<Map<string, number>>(a[0], "zset", () => new Map());
      let i = 1;
      const flags = new Set<string>();
      while (["NX", "XX", "GT", "LT", "CH", "INCR"].includes(a[i]?.toUpperCase())) flags.add(a[i++].toUpperCase());
      let added = 0, changed = 0;
      for (; i < a.length; i += 2) {
        const score = flt(a[i]), member = a[i + 1];
        const had = z.has(member);
        if (flags.has("NX") && had) continue;
        if (flags.has("XX") && !had) continue;
        if (flags.has("INCR")) {
          const nv = (z.get(member) ?? 0) + score;
          z.set(member, nv);
          return str(String(nv));
        }
        if (!had) added++;
        else if (z.get(member) !== score) changed++;
        z.set(member, score);
      }
      return int(flags.has("CH") ? added + changed : added);
    }
    case "ZINCRBY": {
      need(3);
      const z = store.typed<Map<string, number>>(a[0], "zset", () => new Map());
      const nv = (z.get(a[2]) ?? 0) + flt(a[1]);
      z.set(a[2], nv);
      return str(String(nv));
    }
    case "ZSCORE": {
      need(2);
      const v = store.get(a[0]);
      const s = v && v.t === "zset" ? v.v.get(a[1]) : undefined;
      return str(s === undefined ? null : String(s));
    }
    case "ZCARD": {
      need(1);
      const v = store.get(a[0]);
      return int(v && v.t === "zset" ? v.v.size : 0);
    }
    case "ZREM": {
      need(2);
      const v = store.get(a[0]);
      if (!v || v.t !== "zset") return int(0);
      const n = a.slice(1).filter((m) => v.v.delete(m)).length;
      if (v.v.size === 0) store.del(a[0]);
      return int(n);
    }
    case "ZRANK":
    case "ZREVRANK": {
      need(2);
      const v = store.get(a[0]);
      if (!v || v.t !== "zset" || !v.v.has(a[1])) return str(null);
      const sorted = zsorted(v.v, cmd === "ZREVRANK");
      return int(sorted.findIndex(([m]) => m === a[1]));
    }
    case "ZRANGE":
    case "ZREVRANGE": {
      need(3);
      const v = store.get(a[0]);
      if (!v || v.t !== "zset") return arr([]);
      const opts = a.slice(3).map((x) => x.toUpperCase());
      const rev = cmd === "ZREVRANGE" || opts.includes("REV");
      const byScore = opts.includes("BYSCORE");
      let items: [string, number][];
      if (byScore) {
        const [lo, hi] = rev ? [parseBound(a[2]), parseBound(a[1])] : [parseBound(a[1]), parseBound(a[2])];
        items = zsorted(v.v, rev).filter(([, s]) => inRange(s, lo, hi));
      } else {
        const sorted = zsorted(v.v, rev);
        let s = num(a[1]), e = num(a[2]);
        if (s < 0) s = Math.max(sorted.length + s, 0);
        if (e < 0) e = sorted.length + e;
        items = sorted.slice(s, e + 1);
      }
      const li = opts.indexOf("LIMIT");
      if (li >= 0) items = items.slice(num(a[3 + li + 1]), num(a[3 + li + 1]) + num(a[3 + li + 2]));
      return arr(opts.includes("WITHSCORES") ? items.flatMap(([m, s]) => [m, String(s)]) : items.map(([m]) => m));
    }
    case "ZRANGEBYSCORE":
    case "ZREVRANGEBYSCORE": {
      need(3);
      const v = store.get(a[0]);
      if (!v || v.t !== "zset") return arr([]);
      const rev = cmd === "ZREVRANGEBYSCORE";
      const lo = parseBound(rev ? a[2] : a[1]), hi = parseBound(rev ? a[1] : a[2]);
      let items = zsorted(v.v, rev).filter(([, s]) => inRange(s, lo, hi));
      const rest = a.slice(3).map((x) => x.toUpperCase());
      const li = rest.indexOf("LIMIT");
      if (li >= 0) {
        const off = num(a[3 + li + 1]), cnt = num(a[3 + li + 2]);
        items = items.slice(off, cnt < 0 ? undefined : off + cnt);
      }
      const withScores = rest.includes("WITHSCORES");
      return arr(withScores ? items.flatMap(([m, s]) => [m, String(s)]) : items.map(([m]) => m));
    }
    case "ZCOUNT": {
      need(3);
      const v = store.get(a[0]);
      if (!v || v.t !== "zset") return int(0);
      const lo = parseBound(a[1]), hi = parseBound(a[2]);
      return int([...v.v.values()].filter((s) => inRange(s, lo, hi)).length);
    }
    case "ZPOPMIN":
    case "ZPOPMAX": {
      need(1);
      const v = store.get(a[0]);
      if (!v || v.t !== "zset") return arr([]);
      const n = a[1] ? num(a[1]) : 1;
      const items = zsorted(v.v, cmd === "ZPOPMAX").slice(0, n);
      items.forEach(([m]) => v.v.delete(m));
      if (v.v.size === 0) store.del(a[0]);
      return arr(items.flatMap(([m, s]) => [m, String(s)]));
    }
    default:
      throw new Error(`ERR unknown command '${cmdRaw}'`);
  }
}

function zsorted(z: Map<string, number>, rev: boolean): [string, number][] {
  const items = [...z.entries()].sort((x, y) => x[1] - y[1] || (x[0] < y[0] ? -1 : x[0] > y[0] ? 1 : 0));
  return rev ? items.reverse() : items;
}
function parseBound(s: string): { v: number; excl: boolean } {
  if (s === "-inf") return { v: -Infinity, excl: false };
  if (s === "+inf" || s === "inf") return { v: Infinity, excl: false };
  if (s.startsWith("(")) return { v: flt(s.slice(1)), excl: true };
  return { v: flt(s), excl: false };
}
function inRange(s: number, lo: { v: number; excl: boolean }, hi: { v: number; excl: boolean }) {
  return (lo.excl ? s > lo.v : s >= lo.v) && (hi.excl ? s < hi.v : s <= hi.v);
}

function runScript(src: string, echo: boolean): { out: string[]; error?: string } {
  const out: string[] = [];
  let queue: string[][] | null = null;
  for (const rawLine of src.split("\n")) {
    const line = rawLine.replace(/#.*$/, "").trim();
    if (!line) continue;
    const argv = tokenize(line);
    if (!argv.length) continue;
    const cmd = argv[0].toUpperCase();
    try {
      if (cmd === "MULTI") {
        queue = [];
        if (echo) out.push("OK");
        continue;
      }
      if (cmd === "EXEC") {
        if (!queue) throw new Error("ERR EXEC without MULTI");
        const replies = queue.map((q) => {
          try {
            return exec(q);
          } catch (e) {
            return err(e instanceof Error ? e.message : String(e));
          }
        });
        queue = null;
        if (echo) out.push(format(arr(replies)));
        continue;
      }
      if (cmd === "DISCARD") {
        queue = null;
        if (echo) out.push("OK");
        continue;
      }
      if (queue) {
        queue.push(argv);
        if (echo) out.push("QUEUED");
        continue;
      }
      const r = exec(argv);
      if (echo) out.push(format(r));
    } catch (e) {
      const m = e instanceof Error ? e.message : String(e);
      if (echo) out.push(`(error) ${m}`);
      else return { out, error: m };
    }
  }
  return { out };
}

export const redisRunner: Runner = {
  id: "redis",
  label: "Redis (in-browser)",
  note: "An in-memory Redis emulator with redis-cli syntax and output. One command per line; # starts a comment. TTLs use a virtual clock: DEBUG SLEEP 10 advances time by 10 seconds instantly.",
  async init() {},
  async run(code, opts) {
    const started = performance.now();
    if (opts?.setup && opts.setup !== lastSetup) {
      store = new Store();
      lastSetup = opts.setup;
      const s = runScript(opts.setup, false);
      if (s.error) return buildResult({ stdout: "", stderr: `Setup failed: ${s.error}`, tables: [], durationMs: 0 });
    }
    const r = runScript(code, true);
    return buildResult({ stdout: r.out.join("\n"), stderr: "", tables: [], durationMs: performance.now() - started });
  },
  async reset() {
    store = new Store();
    lastSetup = undefined;
  },
};
