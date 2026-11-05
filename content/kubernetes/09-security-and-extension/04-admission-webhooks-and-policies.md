---
title: Admission webhooks and CEL admission policies
description: Where mutating and validating admission run, webhook configuration (rules, selectors, matchConditions, failurePolicy, timeouts, sideEffects, reinvocation), how a webhook outage takes a cluster down, and ValidatingAdmissionPolicy and MutatingAdmissionPolicy as in-process alternatives.
minutes: 16
objectives:
  - Place mutating and validating webhooks in the request pipeline and say which run in parallel
  - Configure a webhook that cannot take the cluster down
  - Choose between a webhook, ValidatingAdmissionPolicy, MutatingAdmissionPolicy and a policy engine
  - Simulate webhook ordering, failure policies and latency
---

## Explain it like I'm 10

Before the API server saves an object, admission controllers can change it or reject it. Webhooks let you add your own checks as outside services, and newer built-in policies written in CEL do the same without a separate service.

Think of a school entry gate with two desks. At the first desk, a helper may add things to your bag, like a name tag (mutating). At the second, a guard checks your bag and may refuse entry (validating). If the guard's desk is empty and the rule says "nobody enters without a check", the whole school stops letting people in.

Tiny example: a validating webhook rejects images not from registry.acme.example. Its failurePolicy is Fail and its service crashes: now no Pods can be created anywhere it applies, including in kube-system. Safer: exclude system namespaces, set a short timeout, or use a ValidatingAdmissionPolicy with the CEL rule "object.spec.containers.all(c, c.image.startsWith('registry.acme.example/'))".

Words to know:
- **Admission**: checks after authentication and authorisation, before saving.
- **Mutating / validating**: may change / may only accept or reject.
- **Webhook**: an HTTP service called by the API server.
- **failurePolicy**: Fail or Ignore when the webhook cannot be reached.
- **namespaceSelector / matchConditions**: limit which requests are sent.
- **sideEffects / reinvocation**: whether it changes other things / whether it runs again after other mutations.
- **ValidatingAdmissionPolicy / MutatingAdmissionPolicy**: in-process CEL policies.

## Where admission runs

```text
authn -> authz -> MUTATING admission:  built-in plugins (defaults, LimitRanger, ServiceAccount...)
                                        -> MutatingAdmissionPolicies (CEL) and mutating webhooks,
                                           called ONE AFTER ANOTHER (do not rely on their relative order)
                                        -> reinvocation if a later mutation changed the object
       -> schema validation
       -> VALIDATING admission:         built-in (PodSecurity, ResourceQuota...)
                                        -> ValidatingAdmissionPolicies (CEL)
                                        -> validating webhooks, called IN PARALLEL; any deny rejects
       -> etcd
```

Validating webhooks see the final object, so policy that must not be bypassed belongs there, not in a mutating
webhook that a later mutator could undo.

## A webhook configuration that will not page you at 3 a.m.

```yaml
apiVersion: admissionregistration.k8s.io/v1
kind: ValidatingWebhookConfiguration
metadata: { name: image-policy }
webhooks:
  - name: images.policy.example.com
    clientConfig:
      service: { name: image-policy, namespace: policy, path: /validate, port: 443 }
      caBundle: <base64 CA>               # or injected by cert-manager's CA injector
    rules:
      - operations: ["CREATE", "UPDATE"]
        apiGroups: [""]
        apiVersions: ["v1"]
        resources: ["pods"]
        scope: Namespaced
    namespaceSelector:                    # never police the control plane or yourself
      matchExpressions:
        - { key: kubernetes.io/metadata.name, operator: NotIn, values: [kube-system, policy] }
    matchConditions:                      # CEL pre-filter (GA 1.30): skip requests you do not care about
      - name: not-node-users
        expression: "!request.userInfo.username.startsWith('system:node:')"
    failurePolicy: Fail                   # Fail (default in v1) | Ignore
    timeoutSeconds: 3                     # default 10, max 30
    sideEffects: None                     # required: None or NoneOnDryRun for dry-run to work
    admissionReviewVersions: ["v1"]
    matchPolicy: Equivalent               # also catch the same resource via other API versions
```

The outage pattern: `failurePolicy: Fail`, a webhook that matches **everything** (including Pods in `kube-system`),
and the webhook's own Pods on one node that dies. Now nothing can create Pods, including the webhook's replacement Pods
and CoreDNS, and the cluster cannot heal itself. Rules:

* Exclude `kube-system` and the webhook's own namespace with `namespaceSelector`.
* Run 2 or more replicas with a PDB and anti-affinity, and keep it fast: **every** matching request waits for it.
* Short `timeoutSeconds`. A timeout counts as a failure, and then `failurePolicy` decides.
* `Fail` for security policy (fail closed), `Ignore` for convenience mutations (fail open).
* Mutating webhooks must be **idempotent**, because `reinvocationPolicy: IfNeeded` may call them again after other
  mutators changed the object.
* Monitor `apiserver_admission_webhook_admission_duration_seconds` and
  `apiserver_admission_webhook_rejection_count`. Break-glass: delete the webhook configuration
  (`kubectl delete validatingwebhookconfiguration image-policy`).

## CEL policies instead of webhooks

**ValidatingAdmissionPolicy** (GA 1.30) and **MutatingAdmissionPolicy** (GA in 1.36) run CEL **inside the API server**:
no service to deploy, no TLS, no network hop, no availability risk.

```yaml
apiVersion: admissionregistration.k8s.io/v1
kind: ValidatingAdmissionPolicy
metadata: { name: trusted-registry }
spec:
  failurePolicy: Fail
  matchConstraints:
    resourceRules:
      - { apiGroups: ["apps"], apiVersions: ["v1"], operations: ["CREATE", "UPDATE"], resources: ["deployments"] }
  validations:
    - expression: "object.spec.template.spec.containers.all(c, c.image.startsWith('registry.example.com/'))"
      messageExpression: "'images must come from registry.example.com, got ' + object.spec.template.spec.containers.map(c, c.image).join(', ')"
---
apiVersion: admissionregistration.k8s.io/v1
kind: ValidatingAdmissionPolicyBinding
metadata: { name: trusted-registry-prod }
spec:
  policyName: trusted-registry
  validationActions: [Deny]          # or [Warn, Audit] while rolling out
  matchResources:
    namespaceSelector: { matchLabels: { env: prod } }
```

| Need | Best tool |
|---|---|
| Field checks on the object itself | ValidatingAdmissionPolicy |
| Add labels, defaults, a sidecar-free mutation | MutatingAdmissionPolicy (1.36+) |
| Calls to external systems (image signatures, CMDB, quotas in another system) | A webhook (Kyverno, Gatekeeper, your own) |
| Reporting, background scans, generating resources | Kyverno or Gatekeeper |

Roll policies out with `validationActions: [Warn, Audit]` first, read the warnings and audit events, then switch to
`Deny`. Webhooks have no built-in equivalent, which is another reason to prefer the CEL policies for simple rules.

## Simulation: one request through the chain

**Simplifications:** webhooks are plain functions, latency is given, and reinvocation runs at most once.

```js run
function admit(obj, mutators, validators) {
  const log = [];
  let latency = 0;
  for (const m of mutators) { obj = m.fn(obj); latency += m.ms; log.push(`mutate ${m.name} (+${m.ms}ms)`); }
  const v = validators.map(x => ({ x, res: x.fn(obj) }));
  latency += Math.max(0, ...validators.map(x => x.ms));        // validating webhooks run in parallel
  const denied = v.find(r => r.res !== true);
  log.push(denied ? `denied by ${denied.x.name}: ${denied.res}` : "admitted");
  log.push(`admission latency ${latency}ms`);
  return log;
}
const mutators = [
  { name: "add-team-label", ms: 15, fn: o => ({ ...o, labels: { ...o.labels, team: o.labels.team ?? "unknown" } }) },
  { name: "inject-proxy", ms: 40, fn: o => ({ ...o, containers: [...o.containers, "envoy:1.31"] }) },
];
const validators = [
  { name: "registry", ms: 20, fn: o => o.containers.every(c => c.startsWith("registry.example.com/") || c.startsWith("envoy")) || "untrusted image" },
  { name: "team-label", ms: 35, fn: o => o.labels.team !== "unknown" || "team label required" },
];
console.log(admit({ labels: { team: "shop" }, containers: ["registry.example.com/web:1.4"] }, mutators, validators));
console.log(admit({ labels: {}, containers: ["registry.example.com/web:1.4"] }, mutators, validators));
```

Mutators add up (55 ms) and the slowest validator adds 35 ms, so each Pod create pays 90 ms of admission. Ten slow
webhooks turn into seconds per Pod, and into a slower rollout.

## Exercise: what happens when webhooks fail?

Each webhook has `matches` (does its selector match this request), `status` (`"allow"`, `"deny"`, `"down"` or
`"timeout"`), and `failurePolicy`. Evaluate the mutating ones first, in order, then the validating ones. A webhook that
does not match is skipped. `"down"` or `"timeout"` with `Ignore` is skipped too. With `Fail` it rejects the request
with `"Internal error: failed calling webhook <name>"`. A `deny` rejects with `"denied by <name>"`. Otherwise return
`"admitted"`.

```js exercise id=webhook-failure
function evaluate(webhooks) {
  // TODO
  return "admitted";
}
const cases = {
  "all healthy": [
    { name: "label-mutator", type: "mutating", matches: true, status: "allow", failurePolicy: "Ignore" },
    { name: "image-policy", type: "validating", matches: true, status: "allow", failurePolicy: "Fail" },
  ],
  "mutator down, Ignore": [
    { name: "label-mutator", type: "mutating", matches: true, status: "down", failurePolicy: "Ignore" },
    { name: "image-policy", type: "validating", matches: true, status: "allow", failurePolicy: "Fail" },
  ],
  "policy timeout, Fail": [
    { name: "image-policy", type: "validating", matches: true, status: "timeout", failurePolicy: "Fail" },
    { name: "label-mutator", type: "mutating", matches: true, status: "allow", failurePolicy: "Ignore" },
  ],
  "kube-system excluded": [
    { name: "image-policy", type: "validating", matches: false, status: "down", failurePolicy: "Fail" },
  ],
  "deny wins": [
    { name: "cost-labels", type: "validating", matches: true, status: "deny", failurePolicy: "Ignore" },
    { name: "image-policy", type: "validating", matches: true, status: "allow", failurePolicy: "Fail" },
  ],
};
for (const [name, whs] of Object.entries(cases)) console.log(`${name}: ${evaluate(whs)}`);
```

```text expect id=webhook-failure
all healthy: admitted
mutator down, Ignore: admitted
policy timeout, Fail: Internal error: failed calling webhook image-policy
kube-system excluded: admitted
deny wins: denied by cost-labels
```

```js solution id=webhook-failure
function evaluate(webhooks) {
  const ordered = [...webhooks.filter(w => w.type === "mutating"), ...webhooks.filter(w => w.type === "validating")];
  for (const w of ordered) {
    if (!w.matches) continue;
    if (w.status === "down" || w.status === "timeout") {
      if (w.failurePolicy === "Ignore") continue;
      return `Internal error: failed calling webhook ${w.name}`;
    }
    if (w.status === "deny") return `denied by ${w.name}`;
  }
  return "admitted";
}
const cases = {
  "all healthy": [
    { name: "label-mutator", type: "mutating", matches: true, status: "allow", failurePolicy: "Ignore" },
    { name: "image-policy", type: "validating", matches: true, status: "allow", failurePolicy: "Fail" },
  ],
  "mutator down, Ignore": [
    { name: "label-mutator", type: "mutating", matches: true, status: "down", failurePolicy: "Ignore" },
    { name: "image-policy", type: "validating", matches: true, status: "allow", failurePolicy: "Fail" },
  ],
  "policy timeout, Fail": [
    { name: "image-policy", type: "validating", matches: true, status: "timeout", failurePolicy: "Fail" },
    { name: "label-mutator", type: "mutating", matches: true, status: "allow", failurePolicy: "Ignore" },
  ],
  "kube-system excluded": [
    { name: "image-policy", type: "validating", matches: false, status: "down", failurePolicy: "Fail" },
  ],
  "deny wins": [
    { name: "cost-labels", type: "validating", matches: true, status: "deny", failurePolicy: "Ignore" },
    { name: "image-policy", type: "validating", matches: true, status: "allow", failurePolicy: "Fail" },
  ],
};
for (const [name, whs] of Object.entries(cases)) console.log(`${name}: ${evaluate(whs)}`);
```

Note "deny wins": `failurePolicy` only matters when the webhook cannot answer. An answer of "deny" always rejects.

## Interview check

**Q: Mutating vs validating webhooks: order and concurrency?**
> Mutating admission runs first, webhooks one after another, and may be reinvoked if a later mutation changed the object. Then schema validation. Then validating admission, where validating webhooks are called in parallel and any denial rejects. So validation sees the final object.

**Q: A webhook outage stopped all Pod creation. How do you prevent that?**
> Exclude `kube-system` and the webhook's own namespace with a namespaceSelector, narrow the rules and add matchConditions, run several replicas with a PDB and anti-affinity, set short timeouts, use `Ignore` for non-security mutations, monitor webhook latency and rejections, and document the break-glass step of deleting the webhook configuration. Better still, move simple rules to ValidatingAdmissionPolicy, which has no service to fail.

**Q: When would you still write a webhook instead of a CEL admission policy?**
> When the decision needs data outside the object and request, such as verifying an image signature against a registry, checking an external inventory, or complex logic that CEL expresses badly. For field checks and simple mutations, ValidatingAdmissionPolicy and, from 1.36, MutatingAdmissionPolicy run in-process with no availability risk.

**Q: What does `sideEffects` mean and why does it matter?**
> It declares whether calling the webhook changes anything outside the object. With `None` or `NoneOnDryRun`, the API server can call it for dry-run requests. A webhook with side effects breaks `kubectl apply --dry-run=server` and `kubectl diff`.

**Q: How do you roll out a new admission policy without breaking teams?**
> Start a ValidatingAdmissionPolicyBinding with `validationActions: [Warn, Audit]` (or Kyverno and Gatekeeper audit modes), read the warnings and audit results, fix or exempt workloads, then switch to `Deny`, namespace by namespace if needed.
