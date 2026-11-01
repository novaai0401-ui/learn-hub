---
title: Consumer-driven contract testing with Pact
description: Why contracts, the Pact flow, and can-i-deploy.
minutes: 14
objectives:
  - Explain consumer-driven contracts
  - Write a consumer test and verify a provider
  - Gate deployment with can-i-deploy
---

## The problem

Each team mocks the other's API. Both suites are green, and the integration breaks in production. End-to-end environments catch it, but they are slow, flaky and shared. A **contract test** checks the
boundary in isolation.

## The flow

1. The **consumer** test states what it needs, runs against a Pact mock server, and writes a pact file (JSON).
2. The pact goes to a **Pact Broker** (or PactFlow).
3. The **provider** replays each interaction against its real code in its own CI, using state handlers to set up data.
4. **can-i-deploy** asks the broker whether this version is verified against what is in the target environment.

It is *consumer-driven*: only fields actually used are locked, so the provider can change anything else freely. Compared to OpenAPI validation, Pact checks real usage, while a schema checks the shape of everything.

## Consumer test (`@pact-foundation/pact` 17)

```ts
import path from "node:path";
import { Pact, Matchers, SpecificationVersion } from "@pact-foundation/pact";

const { eachLike } = Matchers;

const provider = new Pact({
  dir: path.resolve(process.cwd(), "pacts"),
  consumer: "Web",
  provider: "TodoApi",
  spec: SpecificationVersion.SPECIFICATION_VERSION_V4,
});

it("lists todos", async () => {
  await provider
    .addInteraction()
    .given("a todo exists")
    .uponReceiving("a request for todos")
    .withRequest("GET", "/todos", (b) => b.headers({ Accept: "application/json" }))
    .willRespondWith(200, (b) => {
      b.headers({ "Content-Type": "application/json" });
      b.jsonBody(eachLike({ id: 1, title: "Write tests" }));
    })
    .executeTest(async (mock) => {
      const todos = await new TodoClient(mock.url).list();
      expect(todos[0].title).toBe("Write tests");
    });
});
```

`eachLike` and other matchers check **type and shape**, not exact values. Otherwise the provider would need exactly that data.

## Provider verification

```ts
import { Verifier } from "@pact-foundation/pact";

await new Verifier({
  provider: "TodoApi",
  providerBaseUrl: "http://localhost:3000",
  pactBrokerUrl: process.env.PACT_BROKER_URL,
  pactBrokerToken: process.env.PACT_BROKER_TOKEN,
  publishVerificationResult: !!process.env.CI,
  providerVersion: process.env.GIT_SHA,
  stateHandlers: { "a todo exists": async () => seedTodo() },
}).verifyProvider();
```

## The gate

```bash
pact-broker publish pacts --consumer-app-version "$GIT_SHA" --branch "$GIT_BRANCH"
pact-broker can-i-deploy --pacticipant Web --version "$GIT_SHA" --to-environment production
pact-broker record-deployment --pacticipant Web --version "$GIT_SHA" --environment production
```

## From scratch: shape matching

```ts run
const like = (v: unknown) => ({ __like: v });
const eachLike = (v: unknown) => ({ __each: v });
type P = any;
function verify(p: P, actual: P, path = "$"): string[] {
  if (p && p.__each !== undefined) {
    if (!Array.isArray(actual) || !actual.length) return [`${path}: expected non-empty array`];
    return verify(p.__each, actual[0], `${path}[0]`);
  }
  const shape = p && p.__like !== undefined ? p.__like : p;
  if (typeof shape !== "object" || shape === null) {
    return typeof actual === typeof shape ? [] : [`${path}: expected ${typeof shape}, got ${typeof actual}`];
  }
  return Object.keys(shape).flatMap((k) =>
    k in (actual ?? {}) ? verify(shape[k], actual[k], `${path}.${k}`) : [`${path}.${k}: missing`]);
}
const contract = eachLike({ id: like(1), title: like("x") });
console.log(verify(contract, [{ id: 7, title: "real", extra: true }]));
console.log(verify(contract, [{ id: "7" }]));
```

Extra provider fields pass, which is the point (the tolerant reader).

## Exercise: can-i-deploy

A matrix records which provider versions have verified each consumer version. Print `yes` if the consumer version is verified against the provider version in production, else `no`.

```ts exercise id=cid
const matrix = [
  { consumer: "c2", provider: "p5", ok: true },
  { consumer: "c3", provider: "p5", ok: false },
  { consumer: "c3", provider: "p6", ok: true },
];
const prod = "p5";
const canDeploy = (c: string) => "no"; // TODO
console.log(canDeploy("c2"));
console.log(canDeploy("c3"));
console.log(canDeploy("c4"));
```

```text expect id=cid
yes
no
no
```

```ts solution id=cid
const matrix = [
  { consumer: "c2", provider: "p5", ok: true },
  { consumer: "c3", provider: "p5", ok: false },
  { consumer: "c3", provider: "p6", ok: true },
];
const prod = "p5";
const canDeploy = (c: string) => (matrix.some((m) => m.consumer === c && m.provider === prod && m.ok) ? "yes" : "no");
console.log(canDeploy("c2"));
console.log(canDeploy("c3"));
console.log(canDeploy("c4"));
```

## Interview check

**Q: Contract test versus integration test?**
> A contract test checks one interface's agreement with each side tested alone, in its own CI. An integration test runs the two together and needs an environment.

**Q: Why "consumer-driven"?**
> Consumers declare what they use. The provider knows exactly which fields matter, and can evolve the rest.

**Q: Does Pact replace functional API tests?**
> No. It should check the shape of communication, not business rules. Over-specifying behaviours makes contracts brittle.

**Q: What are provider states?**
> Named preconditions, such as "a todo exists". The provider's state handler seeds the data before an interaction is replayed.

**Q: What does `can-i-deploy` do?**
> It queries the broker's verification matrix to see whether this version is compatible with what is deployed in the target environment, and fails the pipeline if not.
