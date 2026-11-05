---
title: Contract testing in depth
description: Pact consumers and providers, provider states, the broker, can-i-deploy, pending pacts and bi-directional contracts.
minutes: 14
objectives:
  - Trace a pact from consumer test to deployment gate
  - Use provider states and flexible matching correctly
  - Explain can-i-deploy, pending and WIP pacts
---

## Explain it like I'm 10

When two services talk, one asks and one answers. A contract test checks they agree on what the questions and answers look like, without running both together. The asking side records what it needs, and the answering side checks it can provide that.

It is like ordering food for a party. You write down exactly what you expect: "10 pizzas, each with a name and price". The pizza shop reads your list and checks it can deliver exactly that. Nobody needs to hold the actual party to find a mismatch.

Tiny example: the web app expects a user with "id" and "name". The users service renames "name" to "fullName". Its contract check fails before release, and the can-i-deploy check says "no, this breaks the web app".

Words to know:
- Contract: the agreed shape of requests and responses.
- Consumer: the service that asks for data.
- Provider: the service that answers.
- Pact: a popular contract testing tool.
- Provider state: setup data the provider needs before a check, like "user 1 exists".
- Broker: a shared store of contracts and results.
- can-i-deploy: a check that asks whether a version is safe to release.
- Pending pact: a new contract that does not yet fail the provider's build.

## The full loop

1. The consumer test runs against Pact's mock server, which records the requests and the responses the consumer relies on.
2. The run writes a pact file, published to a **Pact Broker** with the consumer's version and branch.
3. The provider's pipeline fetches the pacts, replays each request against the real provider, and publishes the results.
4. Before deploying, either side asks `can-i-deploy`, which reads the matrix of verified version pairs.
5. After deploying, `record-deployment` tells the broker what is live in each environment.

```typescript
import { Pact, Matchers } from "@pact-foundation/pact";

const provider = new Pact({ consumer: "web", provider: "orders" });

it("reads an order", async () => {
  await provider
    .addInteraction()
    .given("order 1 exists")
    .uponReceiving("a request for order 1")
    .withRequest("GET", "/orders/1")
    .willRespondWith(200, (b) => b.jsonBody({ id: Matchers.like(1), total: Matchers.like(10) }))
    .executeTest(async (mock) => {
      const order = await fetchOrder(mock.url, 1); // your real API client
      expect(order.total).toBe(10);
    });
});
```

```bash
pact-broker can-i-deploy --pacticipant web --version "$GIT_SHA" --to-environment production
pact-broker record-deployment --pacticipant web --version "$GIT_SHA" --environment production
```

Exact flags vary by CLI version, so check `--help`.

## Details interviewers press on

- **Provider states**: `given("order 1 exists")` names a precondition. The provider registers a handler that sets it up before replay. It is a name for data, not a test script.
- **Matchers, not values**: `like(10)` means "a number", so the provider need not hold your exact data. Exact bodies make contracts brittle.
- **Test through your real client**: the test must exercise your API client code. Otherwise you have only written a document.
- **Keep it about shape**: contracts check that the two sides understand each other, not business rules. "A 400 for an expired coupon" is fine; every coupon rule is a provider test.
- **Who drives it**: consumer-driven works when consumers and providers can talk. It is a poor fit for a public API with unknown consumers, where OpenAPI plus schema-compatibility checks serve better.

## Evolving a contract safely

A new consumer expectation must not block the provider's main build. **Pending pacts** (`enablePending`) make a not-yet-verified pact fail softly for the provider: the result is reported and the build stays green. **WIP pacts** build on this, automatically including recent unverified pacts in pending mode. **Bi-directional contract testing** (PactFlow) compares a consumer pact with the provider's OpenAPI document statically: cheaper to adopt, but it proves only that the documents match, so the provider must separately prove its spec is true.

## Simulate the check

```typescript run
// Flexible matching: type, not value. Extra provider fields are allowed.
const like = (v: unknown) => ({ like: typeof v });
const expected: Record<string, { like: string }> = { id: like(1), total: like(10) };
function verify(actual: Record<string, unknown>): string[] {
  return Object.entries(expected).flatMap(([k, m]) =>
    typeof actual[k] === m.like ? [] : [`${k}: wanted ${m.like}, got ${typeof actual[k]}`]);
}
console.log(verify({ id: 7, total: 99, extra: true }));
console.log(verify({ id: "7", amount: 99 }));
```

The first response has different values and an extra field, and it passes. The second fails twice: a type change and a rename.

## Exercise: can-i-deploy

The matrix holds verified pairs. A version can deploy only if it is verified against every version of the other side live in that environment. Print `yes`, or `no: ` plus the first missing pair.

```typescript exercise id=deploy
const verified = new Set(["web1|orders3", "web2|orders3", "web2|orders4"]);
const live = { orders: ["orders3", "orders4"] };
function canDeploy(web: string): string {
  return "TODO";
}
console.log(canDeploy("web2"));
console.log(canDeploy("web1"));
```

```text expect id=deploy
yes
no: web1|orders4
```

```typescript solution id=deploy
const verified = new Set(["web1|orders3", "web2|orders3", "web2|orders4"]);
const live = { orders: ["orders3", "orders4"] };
function canDeploy(web: string): string {
  const missing = live.orders.map((o) => `${web}|${o}`).find((p) => !verified.has(p));
  return missing ? `no: ${missing}` : "yes";
}
console.log(canDeploy("web2"));
console.log(canDeploy("web1"));
```

## Interview check

**Q: Walk me through consumer-driven contract testing.**
> The consumer's test against a mock server produces a pact, published to a broker. The provider replays it against the real service and publishes results. `can-i-deploy` then gates each deployment on the verified matrix.

**Q: What is a provider state?**
> A named precondition. The provider has a handler that arranges the data before replaying that interaction.

**Q: A consumer adds a new expectation and the provider's build goes red. How do you avoid that?**
> Pending pacts: unverified pacts report without failing the provider. The consumer then waits on `can-i-deploy` until the provider has shipped support.

**Q: When is Pact the wrong tool?**
> Public APIs with unknown consumers, or teams that will not collaborate. Use OpenAPI compatibility checks there.

**Q: How does bi-directional differ?**
> It compares a consumer contract with the provider's OpenAPI statically, instead of replaying against the running provider, so the provider must verify its spec separately.
