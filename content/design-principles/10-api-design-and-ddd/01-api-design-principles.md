---
title: API design principles
description: Principles for designing interfaces others depend on, from function signatures and component props to HTTP APIs - consistency, least astonishment, evolvability and idempotency.
minutes: 15
objectives:
  - Apply the principle of least astonishment and "easy to use correctly, hard to misuse"
  - Evolve an API without breaking clients (additive change, versioning, deprecation)
  - Design idempotent operations and consistent error contracts
---

## Explain it like I'm 10

An API is the "menu" one piece of software offers others: functions, component props or web endpoints. Good APIs are consistent, unsurprising, able to grow without breaking users, and safe to retry.

**Picture it:** a restaurant menu. Every dish is described the same way, nothing on it surprises you (soup is not served in a shoe), new dishes can be added without removing old ones, and if you accidentally order the same dish twice by pressing the button twice, the kitchen recognises the repeat.

**Tiny example:** a payment request with an idempotency key "abc". The network drops, the client retries with "abc", and the server returns the first result instead of charging twice. Paging with a cursor ("give me items after id 50") stays correct even when new items arrive.

**Words to know:**
- **API**: the interface other code uses to talk to yours.
- **Least astonishment**: behave the way users would expect.
- **Evolvability**: being able to add features without breaking existing users.
- **Idempotent**: repeating a request has the same effect as doing it once.
- **Idempotency key**: a client-chosen id that marks repeats.
- **Cursor pagination**: fetching the next page from a marker, not a page number.

## Principles that apply at every scale

An API is any contract another developer depends on: a function, a hook, a component's props, a
package's exports, an HTTP endpoint.

1. **Least astonishment**: behave as the name and conventions suggest. `Array.prototype.sort`
   mutating in place (and sorting numbers as strings by default) is the famous counter-example, hence
   ES2023's `toSorted`.
2. **Easy to use correctly, hard to use incorrectly** (Scott Meyers): make illegal states
   unrepresentable with types; options objects over positional booleans; required things required.
3. **Consistency**: one naming scheme, one pagination style, one error shape, one casing.
4. **Small surface**: every export is a promise you must keep. Hyrum's Law: "With a sufficient number
   of users of an API, all observable behaviours of your system will be depended on by somebody."
5. **Evolvability**: design for additive change; never repurpose a field.
6. **Robustness** (Postel's law, "be liberal in what you accept"), now often reversed in practice:
   tolerant readers yes, but strict validation at boundaries prevents ambiguity and security holes.

```typescript run
// Hard to misuse: a discriminated union makes invalid combinations unrepresentable
type FetchState<T> =
  | { status: "idle" }
  | { status: "loading" }
  | { status: "success"; data: T }
  | { status: "error"; error: string };

function describe<T>(s: FetchState<T>): string {
  switch (s.status) {
    case "idle": return "nothing yet";
    case "loading": return "spinner";
    case "success": return `data: ${JSON.stringify(s.data)}`;   // data only exists here
    case "error": return `error: ${s.error}`;
  }
}
console.log([{ status: "idle" }, { status: "success", data: [1, 2] }, { status: "error", error: "timeout" }].map((s) => describe(s as FetchState<number[]>)).join(" | "));
```

## HTTP API essentials

| Topic | Principle |
|---|---|
| Resources | Nouns, plural, hierarchical: `GET /orders/42/items` |
| Methods | Safe: GET, HEAD. Idempotent: GET, PUT, DELETE (and HEAD, OPTIONS). POST and PATCH are not idempotent by definition (RFC 9110) |
| Status codes | 201 + `Location` on create, 204 no content, 400 validation, 401 unauthenticated, 403 forbidden, 404, 409 conflict, 422 semantic validation, 429 rate limited (with `Retry-After`) |
| Errors | One machine-readable shape, e.g. RFC 9457 Problem Details (`type`, `title`, `status`, `detail`, `instance`) |
| Pagination | Cursor-based for large or changing sets (offset pagination skips/duplicates rows on inserts) |
| Versioning | Prefer additive change; when breaking, version (URL `/v2`, header or media type) and run both with a deprecation window (`Deprecation` / `Sunset` headers) |
| Concurrency | `ETag` + `If-Match` for optimistic locking (412 on mismatch) |
| Idempotency for POST | Client-sent `Idempotency-Key` header (popularised by Stripe; IETF draft) |

## Idempotency keys: a simulation

```typescript run
type Resp = { status: number; body: string };
class PaymentsApi {
  private processed = new Map<string, { fingerprint: string; resp: Resp }>();
  private charges = 0;
  post(key: string, body: { amount: number }): Resp {
    const fingerprint = JSON.stringify(body);
    const prev = this.processed.get(key);
    if (prev) {
      if (prev.fingerprint !== fingerprint) return { status: 422, body: "key reused with different payload" };
      return prev.resp;                                  // replay the stored response, no second charge
    }
    this.charges++;
    const resp = { status: 201, body: `charge #${this.charges} for ${body.amount}` };
    this.processed.set(key, { fingerprint, resp });
    return resp;
  }
  get totalCharges() { return this.charges; }
}

const api = new PaymentsApi();
console.log(api.post("k-1", { amount: 50 }));   // first attempt
console.log(api.post("k-1", { amount: 50 }));   // client retry after a timeout: same response
console.log(api.post("k-1", { amount: 99 }));   // misuse detected
console.log("charges:", api.totalCharges);
```

Simplification: a real implementation stores keys durably with a TTL (Stripe keeps them 24 hours),
and must handle concurrent requests with the same key (lock, or return 409 while in progress).

## Component and library APIs

- Props: controlled + uncontrolled pairs (`value`/`onChange` and `defaultValue`), consistent event
  naming (`onX`), `className`/`style`/`...rest` passthrough, `ref` access.
- Semantic versioning: MAJOR for breaking changes; but per Hyrum's Law, even "fixes" can break someone.
  Changesets, deprecation warnings in dev builds and codemods ease migrations.
- Expose types; keep internal modules out of `exports` in `package.json`.

## Exercise: cursor pagination

Implement `page(items, limit, cursor?)` returning `{ items, nextCursor }` where the cursor is the
last returned id (items are sorted by id). `nextCursor` is `null` on the last page. Show that an
insert between calls does not cause duplicates or skips.

```typescript exercise id=cursor-pagination
type Row = { id: number };

function page(rows: Row[], limit: number, cursor: number | null = null): { items: number[]; nextCursor: number | null } {
  return { items: [], nextCursor: null }; // TODO
}

let rows: Row[] = [1, 2, 3, 4, 5].map((id) => ({ id }));
const p1 = page(rows, 2);
console.log(p1);
rows = [{ id: 0 }, ...rows];              // a new row inserted at the front
const p2 = page(rows, 2, p1.nextCursor);
const p3 = page(rows, 2, p2.nextCursor);
console.log(p2.items.join(), p3.items.join(), p3.nextCursor);
```

```text expect id=cursor-pagination
{
  "items": [
    1,
    2
  ],
  "nextCursor": 2
}
3,4 5 null
```

```typescript solution id=cursor-pagination
type Row = { id: number };

function page(rows: Row[], limit: number, cursor: number | null = null): { items: number[]; nextCursor: number | null } {
  const after = rows.filter((r) => cursor === null || r.id > cursor).sort((a, b) => a.id - b.id);
  const items = after.slice(0, limit).map((r) => r.id);
  const nextCursor = after.length > limit ? items[items.length - 1] : null;
  return { items, nextCursor };
}

let rows: Row[] = [1, 2, 3, 4, 5].map((id) => ({ id }));
const p1 = page(rows, 2);
console.log(p1);
rows = [{ id: 0 }, ...rows];
const p2 = page(rows, 2, p1.nextCursor);
const p3 = page(rows, 2, p2.nextCursor);
console.log(p2.items.join(), p3.items.join(), p3.nextCursor);
```

## Interview check

**Q: Which HTTP methods are idempotent, and why does it matter?**
> GET, HEAD, OPTIONS, PUT and DELETE are idempotent (RFC 9110); POST and PATCH are not. Clients and
> proxies can safely retry idempotent requests after timeouts; for POST you add an idempotency key.

**Q: What is Hyrum's Law and how does it affect API design?**
> Every observable behaviour will eventually be depended on. Keep the surface small, document what is
> guaranteed, and treat even bug fixes in widely used APIs as potentially breaking.

**Q: Offset vs cursor pagination?**
> Offset is simple and supports jumping to page N, but is slow for deep pages and skips or duplicates
> rows when data changes. Cursor (keyset) pagination is stable and index-friendly but only goes forward
> and back.

**Q: How do you make a breaking change to a public API?**
> Prefer an additive alternative; otherwise ship a new version alongside the old, announce deprecation
> (headers, changelog, runtime warnings), provide migration tooling, monitor usage and remove after a
> sunset date.

**Q: What does "make illegal states unrepresentable" look like in TypeScript?**
> Model alternatives as discriminated unions so data exists only in the state where it is valid
> (`data` only on `success`), use branded types for validated values, and avoid parallel booleans.
