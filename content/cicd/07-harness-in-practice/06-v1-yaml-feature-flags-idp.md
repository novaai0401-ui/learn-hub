---
title: Harness v1 pipeline YAML, Feature Flags SDK, IDP and Gitspaces
description: The Harness New Experience (3.0) v1 pipeline schema compared with v0, its status, Feature Flags server SDK basics, and what IDP and Gitspaces are.
minutes: 18
objectives:
  - Explain what the v1 pipeline schema is, its status and how it differs from v0
  - Translate a small v0 pipeline into v1 YAML and v0 expressions into CEL
  - Use the Harness Feature Flags Node.js server SDK correctly
  - Describe Harness IDP and Gitspaces at awareness level
---

## Explain it like I'm 10

This lesson looks at newer Harness pieces: a simpler pipeline file format (v1) compared with the original (v0), how apps check feature flags with Harness's SDK, and what the developer portal and cloud workspaces are.

Think of a school switching from long official forms to a shorter, cleaner version that asks the same questions. Both forms are accepted for a while. Separately, the feature flag SDK is like a pupil who keeps a copy of the class rules in their pocket, updated now and then, instead of running to the office every time they need to check one.

Tiny example: a v0 Run step has many nested fields; v1 writes it as a short "run:" block. In the app, the server SDK starts once, downloads flag rules, keeps them in memory and gets updates by streaming, so evaluating "new-checkout" for user 42 is instant.

Words to know:
- **v0 / v1 YAML**: the original and the newer pipeline schemas.
- **Schema**: the rules for a file's structure.
- **Feature Flags SDK**: a library apps use to check flags.
- **Server SDK**: evaluates flags in your backend using cached rules.
- **Streaming updates**: the server pushes flag changes to the SDK.
- **IDP**: Internal Developer Portal, a catalog of services and templates.
- **Gitspaces**: cloud development environments.

## v0 and v1 pipelines

Everything earlier in this module is **v0** YAML: the schema Harness NextGen has used for years, now called the **Classic Experience**. Harness's newer **New Experience** (docs under `/3.0/` paths on developer.harness.io) introduces a **v1** pipeline format ("pipeline YAML v1", "simplified YAML").

Status, as the Harness docs describe it in October 2026:

- v0 and v1 pipelines run **side by side** in the same account. Services, environments, infrastructure definitions, connectors, secrets and RBAC carry over unchanged. Existing v0 pipelines keep running.
- General availability is scoped to **CI and CD parity first**; other modules move to the New Experience progressively, so confirm timing with Harness for anything else.
- v1 runs on the Classic Delegate. The new **Delegate 3.x** is mentioned for v1 pipelines, but the platform delegate docs label it **closed beta**. The docs are not consistent on this point, so say so if asked.
- Migration needs work: `<+input>` runtime inputs become **typed inputs**, and v1 does not support templates that reference other templates, so nested templates must be inlined first. Harness provides a pipeline converter.

What changes (from the CD 3.0 overview):

| | v0 (Classic) | v1 (New Experience) |
|---|---|---|
| Nesting | `pipeline > stages > stage > spec > execution > steps > step > spec` | `pipeline > stages[] > steps[]` |
| Stage types | `CI`, `Deployment`, `Approval`, `Custom`, `Pipeline`... each allows only its own steps | One stage type; build, scan, deploy and verify steps can share a stage |
| Steps | `type: K8sRollingDeploy` + `spec`, logic built into the delegate | `run:` for scripts, or `template: uses: <stepTemplate>` with `with:` inputs; every step is a versioned plugin image from the **Global Template Library** |
| Expressions | JEXL `<+pipeline.variables.x>` | CEL `${{ pipeline.variables.x }}` recommended; JEXL still evaluates |
| Inputs | `<+input>.default(qa).allowedValues(...)` on any field | Typed `inputs:` block at the top (`string`, `number`, `boolean`, `secret`, `connector`, `service`, `environment`, `infrastructure`) |
| Rollback | `execution.rollbackSteps` | `rollback:` as a sibling of `steps:` |
| Failure strategy | `failureStrategies: - onFailure: { errors: [...], action: ... }` | `on-failure:` with one-line forms such as `errors: all` |
| Runtime | `infrastructure` / `platform` + `runtime` per stage type | A `runtime` block per stage (Kubernetes or Harness Cloud) |
| Parallel stages | `- parallel: [...]` | `group:` of stages, parallel by default with a shared failure strategy |
| Compatibility | Harness-only | Docs describe v1 as a superset of Drone YAML and GitHub Actions workflow syntax |

## Side by side

The same CI step, from the Harness New Experience getting-started page:

```yaml
# v0 (Classic Experience)
pipeline:
  name: build-and-deploy
  identifier: build_and_deploy
  projectIdentifier: my-project
  orgIdentifier: default
  stages:
    - stage:
        name: Build
        identifier: build
        type: CI
        spec:
          cloneCodebase: true
          infrastructure:
            type: KubernetesDirect
            spec: { connectorRef: k8s-connector, namespace: harness-build }
          execution:
            steps:
              - step:
                  type: Run
                  name: Unit Tests
                  identifier: unit_tests
                  spec:
                    connectorRef: dockerhub
                    image: golang:1.21
                    command: go test ./...
```

```yaml
# v1 (New Experience)
pipeline:
  stages:
    - name: build
      steps:
        - name: unit-tests
          run:
            script: go test ./...
            container: golang:1.21
```

A v1 Helm canary deploy, trimmed from the CD 3.0 docs. Note the template-based steps and the rollback block:

```yaml
pipeline:
  name: helm-canary-deploy
  stages:
    - name: helm-canary-deploy
      id: helm_canary_deploy
      service:
        type: helm
        items: [cart_api]
      environment:
        id: prod
        deploy-to: prod_eu_ocp
      steps:
        - name: Helm Canary Deploy
          id: helmDeployCanaryStep
          template: { uses: helmDeployCanaryStep }
        - name: Helm Canary Delete
          id: helmCanaryDeleteStep
          template: { uses: helmCanaryDeleteStep }
          with:
            release: <+stage.steps.helmDeployCanaryStep.output.outputVariables.canaryRelease>
        - name: Helm Basic Deploy
          id: helmDeployBasicStep
          template: { uses: helmDeployBasicStep }
      rollback:
        - group:
            steps:
              - if: ${{rollback.data.PLUGIN_CANARY_RELEASE_NAME != ''}}
                name: Helm Canary Delete Rollback
                id: helmCanaryDeleteStepRollback
                template: { uses: helmCanaryDeleteStep }
                with:
                  release: ${{rollback.data.PLUGIN_CANARY_RELEASE_NAME}}
```

The step library page also shows the versioned form, for example `uses: k8sCanaryDeployStep@1.0.0` with `with: { namespace, manifests, instances: 1 }`. Pinning a step version is the v1 answer to "a delegate upgrade changed step behaviour under me", because steps no longer ship inside the delegate.

How to talk about it in an interview for a team on Harness today: their pipelines are almost certainly v0; know v0 deeply, know that v1 exists, what it simplifies, and the migration costs (typed inputs, nested templates, step plugins and a new delegate model).

## Simulation: v0 Run step to v1

```js run
function v0RunStepToV1(stage) {
  const s = stage.stage;
  return {
    name: s.identifier,
    steps: s.spec.execution.steps.map(({ step }) => ({
      name: step.identifier.replace(/_/g, "-"),
      run: { script: step.spec.command, container: step.spec.image },
    })),
  };
}
const v0 = {
  stage: {
    name: "Build", identifier: "build", type: "CI",
    spec: { execution: { steps: [
      { step: { type: "Run", name: "Unit Tests", identifier: "unit_tests", spec: { connectorRef: "dockerhub", image: "golang:1.21", command: "go test ./..." } } },
      { step: { type: "Run", name: "Lint", identifier: "go_vet", spec: { connectorRef: "dockerhub", image: "golang:1.21", command: "go vet ./..." } } },
    ] } },
  },
};
console.log({ pipeline: { stages: [v0RunStepToV1(v0)] } });
```

The converter is lossy on purpose: `connectorRef` (the registry credential) moves to the runtime or connector configuration in v1, and anything without a v1 equivalent needs a human decision.

## Exercise: JEXL to CEL

Convert v0 JEXL expressions to v1 CEL. Rules: `<+X>` becomes `${{X}}` for every expression in the string; a bare runtime input `<+input>` cannot be converted and the function returns `"needs typed input"`; `.default(...)`, `.allowedValues(...)` and similar suffixes after `<+input>` also mean `"needs typed input"`.

```js exercise id=jexl-to-cel
function toCel(str) {
  // TODO
  return str;
}
console.log(toCel("<+pipeline.variables.region>"));
console.log(toCel("myorg/myapp:<+artifacts.primary.tag>"));
console.log(toCel("<+env.name>-<+infra.namespace>"));
console.log(toCel("<+input>"));
console.log(toCel("<+input>.default(qa).allowedValues(dev,qa)"));
console.log(toCel("no expressions here"));
```

```text expect id=jexl-to-cel
${{pipeline.variables.region}}
myorg/myapp:${{artifacts.primary.tag}}
${{env.name}}-${{infra.namespace}}
needs typed input
needs typed input
no expressions here
```

```js solution id=jexl-to-cel
function toCel(str) {
  if (/<\+input>/.test(str)) return "needs typed input";
  return str.replace(/<\+([^>]+)>/g, (_, expr) => "${{" + expr + "}}");
}
console.log(toCel("<+pipeline.variables.region>"));
console.log(toCel("myorg/myapp:<+artifacts.primary.tag>"));
console.log(toCel("<+env.name>-<+infra.namespace>"));
console.log(toCel("<+input>"));
console.log(toCel("<+input>.default(qa).allowedValues(dev,qa)"));
console.log(toCel("no expressions here"));
```

The simple regex works because these expressions contain no `>`; real JEXL with comparisons (`<+a> > 3`) or nested expressions needs a parser, which is one reason Harness ships a converter.

## Feature Flags SDK basics

Harness has two flag products: the original **Feature Flags** (FF) module and **Feature Management & Experimentation** (FME), the Split-based product after Harness acquired Split in 2024. Interviews on a Harness team usually mean FF SDKs.

Server-side Node.js SDK:

```bash
npm install @harnessio/ff-nodejs-server-sdk
```

```ts
import { Client } from "@harnessio/ff-nodejs-server-sdk";

const client = new Client(process.env.FF_SERVER_SDK_KEY!, {
  enableStream: true,      // default true: SSE stream pushes flag changes
  pollInterval: 60_000,    // ms; polling is the fallback and refresh
});
await client.waitForInitialization();   // otherwise the first evaluations return defaults

const target = { identifier: "user-42", name: "Ana", attributes: { plan: "pro", country: "IN" } };
const showNewCart = await client.boolVariation("new_cart", target, false);  // returns a Promise
const theme = await client.stringVariation("checkout_theme", target, "classic");

process.on("SIGTERM", () => client.close());
```

What to know:

- **Server SDK key vs client SDK key**: server keys are secrets, held by backend services, and the SDK downloads all flag rules and evaluates **locally** in memory. Client (browser, mobile) SDKs use a client key that is safe to ship, and evaluations are done by the Harness service for that one target.
- **Targets** are the "who" (user, tenant, device) with an `identifier` and attributes used by **target groups** and rules. Percentage rollouts bucket by target identifier, so a user gets a stable answer across requests.
- **Always pass a safe default**. If the SDK is not initialised, the flag does not exist or evaluation fails, you get the default (Harness logs code 6001). The default is your kill-switch fallback.
- **Streaming plus polling**: streaming gives near-instant changes; polling (and a reconnect) covers stream loss. In a locked-down network, the **Relay Proxy** sits inside your network and SDKs point their `baseUrl` at it.
- **Next.js**: evaluate server-side (route handlers, server components) with the server SDK so the flag decision is not visible or spoofable in the browser, and so cached pages do not mix users; if a flag changes what a cached page renders, it must be part of the cache key.
- Flags change through Harness with audit, RBAC and OPA policies (Policy as Code covers Feature Flags), and pipelines can flip flags with FF steps, which ties releases into the same governance as deploys.

## Exercise: flag evaluation order

Implement `evaluate(flag, target)` for a simplified Harness-style flag: if `flag.state` is `"off"` return `flag.offVariation`; else if the target's identifier is in `flag.targets` return that mapped variation; else the first rule in `flag.rules` whose `group` contains the target (groups are functions) wins, where a rule has either `variation` or `rollout` (a map variation -> percent); else `flag.defaultOnVariation`. For rollouts use `bucket(id) = (sum of char codes of id) % 100` and walk the rollout entries in order until the cumulative percent exceeds the bucket.

```js exercise id=ff-evaluate
function bucket(id) { return [...id].reduce((a, c) => a + c.charCodeAt(0), 0) % 100; }
function evaluate(flag, target) {
  // TODO
  return flag.defaultOnVariation;
}
const flag = {
  state: "on", offVariation: "false", defaultOnVariation: "false",
  targets: { "qa-bot": "true" },
  rules: [
    { group: t => t.attributes.plan === "internal", variation: "true" },
    { group: t => t.attributes.country === "IN", rollout: { true: 30, false: 70 } },
  ],
};
for (const t of [
  { identifier: "qa-bot", attributes: {} },
  { identifier: "emp-7", attributes: { plan: "internal" } },
  { identifier: "ab", attributes: { country: "IN" } },
  { identifier: "k", attributes: { country: "IN" } },
  { identifier: "u-1", attributes: { country: "US" } },
]) console.log(t.identifier, bucket(t.identifier), evaluate(flag, t));
console.log("off:", evaluate({ ...flag, state: "off" }, { identifier: "qa-bot", attributes: {} }));
```

```text expect id=ff-evaluate
qa-bot 80 true
emp-7 22 true
ab 95 false
k 7 true
u-1 11 false
off: false
```

```js solution id=ff-evaluate
function bucket(id) { return [...id].reduce((a, c) => a + c.charCodeAt(0), 0) % 100; }
function evaluate(flag, target) {
  if (flag.state === "off") return flag.offVariation;
  if (target.identifier in flag.targets) return flag.targets[target.identifier];
  for (const rule of flag.rules) {
    if (!rule.group(target)) continue;
    if (rule.variation) return rule.variation;
    const b = bucket(target.identifier);
    let cumulative = 0;
    for (const [variation, pct] of Object.entries(rule.rollout)) {
      cumulative += pct;
      if (b < cumulative) return variation;
    }
  }
  return flag.defaultOnVariation;
}
const flag = {
  state: "on", offVariation: "false", defaultOnVariation: "false",
  targets: { "qa-bot": "true" },
  rules: [
    { group: t => t.attributes.plan === "internal", variation: "true" },
    { group: t => t.attributes.country === "IN", rollout: { true: 30, false: 70 } },
  ],
};
for (const t of [
  { identifier: "qa-bot", attributes: {} },
  { identifier: "emp-7", attributes: { plan: "internal" } },
  { identifier: "ab", attributes: { country: "IN" } },
  { identifier: "k", attributes: { country: "IN" } },
  { identifier: "u-1", attributes: { country: "US" } },
]) console.log(t.identifier, bucket(t.identifier), evaluate(flag, t));
console.log("off:", evaluate({ ...flag, state: "off" }, { identifier: "qa-bot", attributes: {} }));
```

Real Harness SDKs hash the identifier (MurmurHash3) into buckets; the character-sum hash here only keeps the example checkable by hand. The property that matters is the same: the same identifier always lands in the same bucket.

## IDP and Gitspaces (awareness)

- **Internal Developer Portal (IDP)**: Harness's managed portal built on **Backstage**. It gives a **software catalog** (services, APIs, owners, dependencies; populated from `catalog-info.yaml` in repos and from Harness CD), **self-service workflows** (golden-path templates that create a repo, pipeline and environment through Harness pipelines), **scorecards** (checks such as "has an owner", "runs a scan", "uses the canary template") and plugins. For a platform lead it is where templates and policies become visible, adoptable paths for 30 teams.
- **Gitspaces**: Harness's **cloud development environments**. A Gitspace is a ready-to-code workspace started from a repository and its `devcontainer.json`, opened in a browser VS Code or a local IDE, on Harness-hosted or your own infrastructure. The selling point is the same reproducibility argument as CI containers, applied to the developer's machine.

At this level, know what each is for and how it connects to the pipeline story; nobody expects YAML for them in a CI/CD interview.

## Interview check

**Q: What is Harness v1 pipeline YAML and should a team migrate now?**
> The New Experience pipeline format: flat `stages[].steps[]`, one stage type that can mix build and deploy steps, steps as versioned plugin templates (`uses:`), CEL `${{ }}` expressions, typed inputs and rollback as a sibling block. It runs side by side with v0 and GA covers CI and CD first. Migrate deliberately: runtime inputs must become typed inputs, nested templates must be inlined, and the new delegate is still closed beta, so start with new pipelines rather than a big-bang conversion.

**Q: Rewrite `<+pipeline.variables.region>` for v1 and tell me if the v0 form still works.**
> `${{pipeline.variables.region}}` in CEL, which Harness recommends for new pipelines because CEL is sandboxed. v1 still evaluates the JEXL form, so existing expressions do not break.

**Q: Why might a feature flag check return the default value in production?**
> The SDK was not initialised yet (no `waitForInitialization`), the key is wrong or a client key was used server-side, the flag identifier is misspelt or not in that environment, the network blocks the stream and polling, or evaluation errored. The default is returned by design, which is why it must be the safe value.

**Q: Server-side vs client-side Feature Flags SDKs?**
> Server SDKs use a secret server key, download all rules and evaluate locally with streaming updates, so they are fast and do not leak targeting logic. Client SDKs use a public client key and get evaluations for a single target from Harness. For a Next.js app, evaluate in server code where possible.

**Q: What are Harness IDP and Gitspaces, in one breath each?**
> IDP is a managed Backstage portal with a catalog, scorecards and self-service workflows that run Harness pipelines to create golden-path services. Gitspaces are cloud development environments started from a repo's devcontainer definition, so every developer gets the same toolchain.
