---
title: Consumer-driven contract testing
description: Why end-to-end tests fail at scale, and the Pact flow from a mock to can-i-deploy.
minutes: 13
objectives:
  - Explain the Pact workflow
  - Verify a provider against a contract
  - Place contract tests in the test strategy
---

## Explain it like I'm 10

With many services, full end-to-end tests become slow and flaky. Contract testing checks each pair of services separately: the consumer states what it needs, and the provider proves it delivers that.

Think of a shop and a supplier. Instead of rebuilding the whole high street to test one delivery, the shop writes a list: "every box must have a label, a weight and fit through our door". The supplier checks each box against that list before sending.

Tiny example: the web app's test uses a mock Orders service and records that GET /orders/7 must return id and total. That recording, called a pact, is shared. The Orders team runs it against the real service. Before deploying, a can-i-deploy check confirms the new version satisfies every consumer's pact.

Words to know:
- **End-to-end test**: testing the whole system together.
- **Flaky test**: a test that sometimes fails for random reasons.
- **Contract test**: checks an agreed interface between two parties.
- **Consumer / provider**: the service that calls, and the one that answers.
- **Pact**: a tool, and the recorded contract file it produces.
- **Pact Broker**: a server that stores and shares pacts.
- **can-i-deploy**: a check that a version is compatible before release.

## Test strategy

Unit, then component (service with fakes), then **contract**, then a few end-to-end. Full E2E environments for 50 services are slow and flaky, so contract tests give the integration confidence cheaply.

**Consumer-driven contract (CDC):** the consumer states what it actually uses. Pact flow:

1. Consumer test runs against a Pact mock and records a pact file.
2. Publish to a broker.
3. Provider replays each interaction against the real service, with state handlers.
4. `pact-broker can-i-deploy` gates release.

Providers then know precisely which fields are used, so unused fields can go. Provider-driven alternative: Spring Cloud Contract, or schema tests from OpenAPI. Contracts test shape, not business logic.

```python run
contract = [{"req": "/orders/1", "needs": {"id": int, "total": int}}]
def provider(path):
    return {"id": 1, "total": 500, "extra": "x"}
for c in contract:
    r = provider(c["req"])
    print(all(isinstance(r.get(k), t) for k, t in c["needs"].items()))
```

```python exercise id=pact
# Print each consumer whose contract fails if the provider removes "total".
contracts = {"web": ["id", "total"], "mobile": ["id"], "ads": ["total"]}
fields = {"id"}
print("TODO")
```
```text expect id=pact
web
ads
```
```python solution id=pact
contracts = {"web": ["id", "total"], "mobile": ["id"], "ads": ["total"]}
fields = {"id"}
for c, need in contracts.items():
    if not set(need) <= fields:
        print(c)
```

**TypeScript (Pact JS)**
```ts
const pact = new PactV3({ consumer: "web", provider: "orders" });
pact.given("order 1 exists").uponReceiving("get order")
  .withRequest({ method: "GET", path: "/orders/1" })
  .willRespondWith({ status: 200, body: MatchersV3.like({ id: "1" }) });
await pact.executeTest(async (s) => { await client(s.url).get("1"); });
```
**Java (Pact JVM provider)**
```java
@Provider("orders") @PactBroker
class OrdersPactTest {
  @TestTemplate @ExtendWith(PactVerificationInvocationContextProvider.class)
  void verify(PactVerificationContext ctx) { ctx.verifyInteraction(); }
  @State("order 1 exists") void seed() { repo.save(new Order("1")); }
}
```
**Python (pact-python)**
```python
# pact-python 3+ (Rust core; 4.x current). The 2.x API differs.
from pact import Pact, Verifier, match
pact = Pact("web", "orders").with_specification("V4")
(pact.upon_receiving("get order").given("order 1 exists")
     .with_request("GET", "/orders/1").will_respond_with(200)
     .with_body({"id": match.str("1")}, content_type="application/json"))
with pact.serve() as srv:
    assert OrderClient(str(srv.url)).get("1").id == "1"
pact.write_file("pacts")
# provider side
Verifier("orders").add_source("./pacts/").add_transport(url="http://localhost:8080").verify()
```
**Go (pact-go v2)**
```go
mock, _ := consumer.NewV2Pact(consumer.MockHTTPProviderConfig{Consumer: "web", Provider: "orders"})
mock.AddInteraction().Given("order 1 exists").UponReceiving("get order").
  WithRequest("GET", "/orders/1").WillRespondWith(200)
err := mock.ExecuteTest(t, func(cfg consumer.MockServerConfig) error { return callClient(cfg.Port) })
```

```bash
pact-broker can-i-deploy --pacticipant orders --version $GIT_SHA --to-environment production
```

## Interview check

**Q: Contract vs integration test?**
> Contract checks agreed shape without running both together. Integration runs them together.

**Q: Why consumer-driven?**
> It captures real usage, so providers know what can change.

**Q: Downside?**
> Overhead, and consumers can over-specify. Use matchers, not exact values.

**Q: How do you test events?**
> Message pacts, or schema registry compatibility checks.

**Q: Do contract tests replace E2E?**
> Mostly; keep a few smoke journeys and rely on canary with monitoring.
