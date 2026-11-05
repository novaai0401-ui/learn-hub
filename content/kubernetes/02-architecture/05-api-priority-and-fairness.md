---
title: API Priority and Fairness
description: How the API server protects itself from overload with FlowSchemas and PriorityLevelConfigurations, seats, fair queuing and shuffle sharding, what a 429 means, and how to debug a noisy client.
minutes: 14
objectives:
  - Explain why max-inflight limits alone were not enough
  - Describe FlowSchemas, priority levels, flows, seats and queues
  - Compute each priority level's concurrency limit from shares
  - Diagnose 429s and protect the control plane from a noisy controller
---

## Explain it like I'm 10

Every action in Kubernetes goes through the API server. If one program floods it with requests, everyone else could suffer. API Priority and Fairness sorts requests into groups and gives each group a fair share, so one noisy client cannot starve the rest.

Think of a school canteen at lunch. Teachers have their own short line, important visitors have another, and pupils share the rest, with each class getting turns so one huge class cannot block everyone. When a line is completely full, latecomers are told "come back in a minute".

Tiny example: a buggy controller lists all Pods 50 times a second. Its requests match a FlowSchema that puts them in the "workload-low" level, which has a few seats. Those queues fill, and the controller starts getting HTTP 429 "too many requests", while kubectl from admins, in a higher level, keeps working.

Words to know:
- **FlowSchema**: rules sorting requests into priority levels.
- **PriorityLevelConfiguration**: a level with its own share of capacity.
- **Seat**: one unit of concurrent request capacity.
- **Fair queuing**: taking turns between flows.
- **Shuffle sharding**: assigning flows to a few random queues to isolate noisy ones.
- **429**: the HTTP code for "too many requests".

## The problem

Every client of the API server shares one pool of concurrency: kubelets, controllers, operators, CI pipelines and
humans. Before APF, two flags capped it (`--max-requests-inflight`, default 400, and `--max-mutating-requests-inflight`,
default 200). A single buggy operator doing `LIST pods` across the cluster in a loop could fill that pool, and then
**leader-election renewals and kubelet heartbeats failed**, nodes went NotReady and controllers lost their leases. An
overload of one tenant became a cluster outage.

**API Priority and Fairness** (APF; `flowcontrol.apiserver.k8s.io/v1`, GA in 1.29, on by default since 1.20) splits
that capacity into isolated **priority levels** and shares each level fairly between **flows**.

## The objects

```yaml
apiVersion: flowcontrol.apiserver.k8s.io/v1
kind: FlowSchema
metadata: { name: ci-pipelines }
spec:
  priorityLevelConfiguration: { name: workload-low }
  matchingPrecedence: 1000             # lower number = checked first
  distinguisherMethod: { type: ByUser } # each user / ServiceAccount is its own flow
  rules:
    - subjects:
        - kind: ServiceAccount
          serviceAccount: { name: "*", namespace: tekton-pipelines }
      resourceRules:
        - verbs: ["*"]
          apiGroups: ["*"]
          resources: ["*"]
          namespaces: ["*"]
---
apiVersion: flowcontrol.apiserver.k8s.io/v1
kind: PriorityLevelConfiguration
metadata: { name: workload-low }
spec:
  type: Limited
  limited:
    nominalConcurrencyShares: 100      # share of the server's total seats
    lendablePercent: 90                # may lend idle seats to busier levels
    limitResponse:
      type: Queue                      # or Reject
      queuing: { queues: 128, handSize: 6, queueLengthLimit: 50 }
```

* Each request is matched to the **first FlowSchema** by `matchingPrecedence`, which assigns a **priority level** and
  a **flow** (for example per user or per namespace).
* A priority level has a **concurrency limit in seats**. Its nominal limit is
  `ceil(serverTotal * shares / sum of all shares)`, where `serverTotal` is the sum of the two max-inflight flags (600 by
  default). Levels can lend and borrow idle seats.
* Most requests take one seat. **LIST and WATCH are charged more** (based on the estimated number of objects), so a
  cluster-wide LIST is expensive in APF terms, as it is in reality.
* When a level is full, requests **queue**. A flow is hashed onto a few queues out of many (**shuffle sharding**:
  `handSize` of `queues`) and joins the shortest one, so one heavy flow fills only its own queues and other flows keep
  moving. When the queue is full, or the request waits too long, the client gets **HTTP 429** with `Retry-After`.
* Built-in configuration ships levels such as `exempt` (system:masters, health checks: never limited),
  `leader-election`, `node-high` (kubelets), `system`, `workload-high` (controllers), `workload-low` (ServiceAccounts in
  general), `global-default` and `catch-all`. The API server keeps the mandatory ones and re-creates them if deleted.

## Simulation: seats per level

**Simplifications:** illustrative shares (look at `kubectl get prioritylevelconfigurations` for the real ones on your
version) and no borrowing.

```js run
const total = 400 + 200;   // --max-requests-inflight + --max-mutating-requests-inflight
const levels = { "leader-election": 10, "node-high": 40, system: 30, "workload-high": 40, "workload-low": 100, "global-default": 20, "catch-all": 5 };
const sum = Object.values(levels).reduce((a, b) => a + b, 0);
for (const [name, shares] of Object.entries(levels))
  console.log(`${name.padEnd(16)} shares=${String(shares).padStart(3)} seats=${Math.ceil(total * shares / sum)}`);
```

`workload-low` gets the largest pool because it has the most shares, but it is still a fixed slice: an operator
flooding it cannot take `node-high`'s seats, so kubelets keep heart-beating.

## Exercise: shuffle sharding and 429s

Implement queue selection for one priority level. Each flow has a fixed **hand** of queue indexes (in real APF, derived
from a hash of the flow). A request joins the **shortest** queue in its hand (ties go to the earlier index in the
hand). If that queue already holds `queueLengthLimit` requests, the request is rejected with 429. Process the requests
in order and print the outcome, then the final queue lengths.

```js exercise id=apf-shuffle
function admit(queues, hands, requests, queueLengthLimit) {
  const out = [];
  // TODO: for each flow name in requests, pick the shortest queue in hands[flow]
  return out;
}
const queues = [0, 0, 0, 0, 0, 0];
const hands = { "operator-x": [0, 1], "ci": [1, 2], "alice": [3, 4], "bob": [4, 5] };
const requests = ["operator-x", "operator-x", "operator-x", "operator-x", "operator-x", "ci", "ci", "alice", "bob"];
admit(queues, hands, requests, 2).forEach(l => console.log(l));
console.log(queues.join(","));
```

```text expect id=apf-shuffle
operator-x -> queue 0
operator-x -> queue 1
operator-x -> queue 0
operator-x -> queue 1
operator-x -> 429 Too Many Requests
ci -> queue 2
ci -> queue 2
alice -> queue 3
bob -> queue 4
2,2,2,1,1,0
```

```js solution id=apf-shuffle
function admit(queues, hands, requests, queueLengthLimit) {
  const out = [];
  for (const flow of requests) {
    const q = hands[flow].reduce((best, i) => queues[i] < queues[best] ? i : best, hands[flow][0]);
    if (queues[q] >= queueLengthLimit) { out.push(`${flow} -> 429 Too Many Requests`); continue; }
    queues[q]++;
    out.push(`${flow} -> queue ${q}`);
  }
  return out;
}
const queues = [0, 0, 0, 0, 0, 0];
const hands = { "operator-x": [0, 1], "ci": [1, 2], "alice": [3, 4], "bob": [4, 5] };
const requests = ["operator-x", "operator-x", "operator-x", "operator-x", "operator-x", "ci", "ci", "alice", "bob"];
admit(queues, hands, requests, 2).forEach(l => console.log(l));
console.log(queues.join(","));
```

The noisy `operator-x` filled queues 0 and 1 and got throttled. `ci` shares queue 1 with it but its hand also has
queue 2, so it got through. Nobody else noticed. That is the point of shuffle sharding.

**Simplification:** nothing is dequeued here. Real APF dispatches from the queues fairly as seats free up, and
requests also time out of the queue.

## Debugging

```bash
kubectl get flowschemas
kubectl get prioritylevelconfigurations
kubectl get --raw /debug/api_priority_and_fairness/dump_priority_levels   # seats in use, queued, per level
kubectl get --raw /debug/api_priority_and_fairness/dump_queues
```

Every response carries `X-Kubernetes-PF-FlowSchema-UID` and `X-Kubernetes-PF-PriorityLevel-UID` headers, so
`kubectl get pods -v=8` shows which schema a request hit. Metrics: `apiserver_flowcontrol_rejected_requests_total`
(by level and reason), `apiserver_flowcontrol_current_inqueue_requests`,
`apiserver_flowcontrol_request_wait_duration_seconds`.

Fixes, in order: fix the client (use informers and watches instead of polling LISTs, add back-off), give the noisy
client its own FlowSchema on a small level so it only hurts itself, and only then add capacity.

## Interview check

**Q: What problem does API Priority and Fairness solve?**
> One shared pool of API server concurrency let a single misbehaving client starve critical traffic such as leader election and kubelet heartbeats. APF classifies requests into priority levels with their own seat budgets and shares each level fairly between flows, so overload stays contained.

**Q: A team's operator gets HTTP 429s. What do you check?**
> The response headers or `-v=8` output to see which FlowSchema and priority level it lands in, then `apiserver_flowcontrol_rejected_requests_total` and the debug dump for that level. Usually the operator polls with LISTs instead of using an informer cache. Fix the client first, then consider a dedicated FlowSchema.

**Q: What is shuffle sharding and why use it here?**
> Each flow is hashed to a small hand of queues out of many and joins the shortest. A heavy flow only fills its own few queues, and the chance that another flow shares its whole hand is tiny, so other flows keep getting service without one queue per flow.

**Q: Why is a cluster-wide LIST expensive under APF?**
> APF charges LIST and WATCH by the estimated number of objects they return, so a big LIST takes many seats for its duration, which matches the real memory and CPU cost on the API server and etcd.

**Q: Can you exempt a client from APF?**
> Yes, by matching it to the `exempt` priority level, which the default configuration uses for `system:masters` and health probes. Doing it for an application is a bad idea: you remove the only thing that protects the control plane from it.
