---
title: "Fastify: schemas, hooks and encapsulation"
description: The request lifecycle and its hooks, JSON Schema validation with Ajv, response schemas for fast and safe serialisation, and plugin encapsulation.
minutes: 15
objectives:
  - Order Fastify's lifecycle hooks and say what each is for
  - Explain why response schemas make Fastify both faster and safer
  - Use plugins, decorators and encapsulation (and fastify-plugin to break it)
---

## Explain it like I'm 10

Fastify is a Node web framework focused on speed and structure. Each request goes through a fixed series of stages called hooks, where you can add logic. You describe request and response shapes with JSON Schema: requests are validated, and responses are turned into JSON faster and without leaking extra fields. Plugins keep their additions private unless you choose to share them.

Think of a car assembly line with fixed stations. At each station you can add your own step. A template at the end checks the car matches the design and removes anything not on the spec sheet.

Example: a response schema listing only id and name means a user object that also has passwordHash is sent as just { id, name }.

**Words to know**
- **Hook**: a function run at a lifecycle stage, like onRequest or preHandler.
- **JSON Schema**: a standard format describing JSON data shapes.
- **Ajv**: the validator Fastify uses for JSON Schema.
- **Response schema**: a schema used to serialise responses quickly and safely.
- **Plugin**: a reusable unit registering routes, hooks or decorators.
- **Encapsulation**: plugin changes stay inside its scope unless explicitly shared.

## Why Fastify

Fastify (v5 since Sept 2024, Node 20+) is built around **schemas**: route input is validated by Ajv-compiled functions and output is serialised by `fast-json-stringify` functions generated from the response schema. Routing is a radix tree (find-my-way) instead of a regex list. Result: typically 2-3x Express's throughput on JSON APIs, plus the safety of declared contracts. It also has first-class async handlers and a structured logger (pino) built in.

```js
import Fastify from "fastify";
const app = Fastify({ logger: true });

app.post("/users", {
  schema: {
    body: { type: "object", required: ["email"], additionalProperties: false,
            properties: { email: { type: "string", format: "email" }, name: { type: "string", maxLength: 80 } } },
    response: { 201: { type: "object", properties: { id: { type: "string" }, email: { type: "string" } } } },
  },
}, async (req, reply) => {
  const user = await db.createUser(req.body);   // user also has passwordHash...
  reply.code(201);
  return user;                                  // ...but only id and email are serialised
});
await app.listen({ port: 3000, host: "0.0.0.0" });  // host matters in containers: default is localhost
```

## The lifecycle

```text
Incoming request
  └─ onRequest          auth checks that need no body, request-id, rate limit
     └─ preParsing      transform the raw body stream (decompress, decrypt)
        └─ (parse body by content-type)
           └─ preValidation
              └─ (validate params/query/headers/body with Ajv)  → 400 on failure
                 └─ preHandler     authorisation needing the body, loading entities
                    └─ handler     return value or reply.send()
                       └─ preSerialization   reshape the payload (not called for strings/buffers)
                          └─ (serialise with the response schema)
                             └─ onSend        change the final payload / headers
                                └─ onResponse  after the response is sent: metrics
onError (when anything throws)  → then setErrorHandler builds the reply
onTimeout, onRequestAbort        → client side problems
```

```js run
// Model of the lifecycle: each hook may short-circuit by sending a reply.
// Simplified: synchronous hooks, one hook per stage, validation is a predicate.
function runLifecycle(route, req) {
  const trace = [];
  const reply = { sent: false, status: 200, payload: undefined, send(p) { this.payload = p; this.sent = true; } };
  const stages = ["onRequest", "preParsing", "preValidation"];
  try {
    for (const s of stages) { trace.push(s); route.hooks[s]?.(req, reply); if (reply.sent) return finish(); }
    trace.push("validate");
    if (!route.validate(req.body)) { reply.status = 400; reply.send({ message: "body/email must be string" }); return finish(); }
    trace.push("preHandler"); route.hooks.preHandler?.(req, reply); if (reply.sent) return finish();
    trace.push("handler"); reply.payload = route.handler(req, reply);
    trace.push("preSerialization", "serialize", "onSend");
    reply.payload = route.serialize(reply.payload);
  } catch (e) { trace.push("onError"); reply.status = e.statusCode ?? 500; reply.payload = { message: e.message }; }
  return finish();
  function finish() { trace.push("onResponse"); return `${reply.status} ${JSON.stringify(reply.payload)}\n   ${trace.join(" > ")}`; }
}
const route = {
  hooks: { onRequest: (req, reply) => { if (!req.headers.authorization) { reply.status = 401; reply.send({ message: "unauthorized" }); } } },
  validate: (b) => typeof b?.email === "string",
  handler: (req) => ({ id: "u1", email: req.body.email, passwordHash: "$argon2id$..." }),
  serialize: (o) => ({ id: o.id, email: o.email }),            // what the response schema does
};
console.log(runLifecycle(route, { headers: {}, body: {} }));
console.log(runLifecycle(route, { headers: { authorization: "Bearer x" }, body: { email: 42 } }));
console.log(runLifecycle(route, { headers: { authorization: "Bearer x" }, body: { email: "a@b.co" } }));
```

## Response schemas: speed and safety

`fast-json-stringify` compiles the response schema into a function that concatenates only the declared properties, avoiding `JSON.stringify`'s generic object walk. Fields not in the schema are **dropped**, which prevents accidentally leaking `passwordHash`, internal flags or another tenant's ID when a handler returns a whole DB row.

```js exercise id=fastify-serializer
// Write compileSerializer(schema) that returns a function emitting a JSON string with
// ONLY the schema's properties (in schema order), skipping undefined values, and
// supporting nested objects. Expected output:
// {"id":"u1","email":"a@b.co","profile":{"name":"Ada"}}
function compileSerializer(schema) {
  // TODO
  return (obj) => JSON.stringify(obj);
}
const schema = { type: "object", properties: { id: { type: "string" }, email: { type: "string" },
  profile: { type: "object", properties: { name: { type: "string" } } } } };
const ser = compileSerializer(schema);
console.log(ser({ id: "u1", passwordHash: "secret", email: "a@b.co", profile: { name: "Ada", ssn: "123" }, isAdmin: true }));
```

```text expect id=fastify-serializer
{"id":"u1","email":"a@b.co","profile":{"name":"Ada"}}
```

```js solution id=fastify-serializer
function compileSerializer(schema) {
  if (schema.type !== "object") return (v) => JSON.stringify(v);
  const fields = Object.entries(schema.properties ?? {}).map(([k, s]) => [k, JSON.stringify(k), compileSerializer(s)]);
  return (obj) => {
    const parts = [];
    for (const [k, quoted, ser] of fields) if (obj[k] !== undefined) parts.push(`${quoted}:${ser(obj[k])}`);
    return `{${parts.join(",")}}`;
  };
}
const schema = { type: "object", properties: { id: { type: "string" }, email: { type: "string" },
  profile: { type: "object", properties: { name: { type: "string" } } } } };
const ser = compileSerializer(schema);
console.log(ser({ id: "u1", passwordHash: "secret", email: "a@b.co", profile: { name: "Ada", ssn: "123" }, isAdmin: true }));
```

## Plugins and encapsulation

Everything in Fastify is a plugin: `app.register(plugin, { prefix: "/v1" })`. Each `register` creates a **child context**: decorators (`app.decorate("db", pool)`), hooks and schemas added inside are visible to that plugin and its children, **not** to siblings or the parent. That is how you scope an auth hook to `/admin` routes only.

To share something globally (a DB pool, an auth decorator), wrap the plugin with `fastify-plugin`, which skips encapsulation. Plugins load in order and asynchronously; `await app.ready()` waits for all of them, which is also how tests boot an app without listening (`app.inject({ method: "GET", url: "/health" })`).

## Interview check

**Q: Why is Fastify faster than Express?**
> Radix-tree routing, Ajv-compiled validators, and `fast-json-stringify` serialisers generated from response schemas, plus a lean core and pino logging. Express walks a linear regex middleware stack and uses `JSON.stringify`.

**Q: What does a response schema do besides speed?**
> It acts as an allow-list for output: properties not in the schema are not serialised, preventing data leaks like password hashes or internal fields.

**Q: Where would you put authentication vs authorisation in Fastify?**
> Authentication (token check) in `onRequest`, which runs before body parsing so unauthenticated requests are cheap to reject. Authorisation needing the body or a loaded entity in `preHandler`.

**Q: What is encapsulation in Fastify and how do you share a decorator app-wide?**
> Each `register` creates a child context whose decorators/hooks do not leak to the parent or siblings. Wrap the plugin with `fastify-plugin` to register into the parent context.

**Q: How do you test a Fastify app without opening a port?**
> `await app.ready()` then `app.inject({ method, url, payload })`, which drives the full lifecycle in memory (light-my-request). Supertest works too via `app.server`.
