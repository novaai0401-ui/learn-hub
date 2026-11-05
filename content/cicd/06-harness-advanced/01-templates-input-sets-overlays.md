---
title: Templates, input sets and overlays
description: Step, step group, stage and pipeline templates with versioning, input sets, overlay input sets and how runtime inputs are merged.
minutes: 16
objectives:
  - Design a template hierarchy that platform teams govern and app teams consume
  - Explain input sets and overlay input sets and their precedence
  - Implement the overlay merge of runtime inputs
---

## Explain it like I'm 10

Templates let many teams reuse the same pipeline pieces. Input sets are saved answers for a pipeline's runtime inputs, and overlays combine several input sets, with later ones overriding earlier ones.

Think of a cake recipe card used by every bakery in a chain (template). Each shop keeps a sticky note with its usual choices: "chocolate, 2 layers" (input set). For a birthday they add another sticky note on top, "add candles, 3 layers", and where notes disagree, the top note wins (overlay).

Tiny example: a stage template "deploy-k8s" version 2 is used by 30 pipelines. Input set "qa" sets env=qa and replicas=2. Input set "big" sets replicas=4. Overlay [qa, big] gives env=qa and replicas=4.

Words to know:
- **Template**: a reusable step, step group, stage or pipeline.
- **Template version**: a labelled release of a template that pipelines pin to.
- **Input set**: a saved set of runtime input values.
- **Overlay input set**: an ordered list of input sets merged together.
- **Merge / override**: combining values / a later value replacing an earlier one.

## Templates

Templates are reusable, versioned pieces of pipeline YAML: **Step**, **Step Group**, **Stage**, **Pipeline**, plus secrets manager, monitored service and artifact source templates. They can live at account, org or project scope, and in Git (Git Experience).

```yaml
template:
  name: k8s-canary-deploy
  identifier: k8s_canary_deploy
  versionLabel: "2.1.0"
  type: Stage
  spec:
    type: Deployment
    spec:
      deploymentType: Kubernetes
      service: { serviceRef: <+input> }
      environment:
        environmentRef: <+input>
        infrastructureDefinitions: <+input>
      execution:
        steps:
          - step: { type: K8sCanaryDeploy, name: canary, identifier: canary, spec: { instanceSelection: { type: Count, spec: { count: 1 } }, skipDryRun: false }, timeout: 10m }
          - step: { type: Verify, name: verify, identifier: verify, spec: { type: Canary, monitoredService: { type: Default, spec: {} }, spec: { sensitivity: Medium, duration: 15m } }, timeout: 2h }
          - step: { type: K8sCanaryDelete, name: canary delete, identifier: canary_delete, spec: {}, timeout: 10m }
          - step: { type: K8sRollingDeploy, name: rolling, identifier: rolling, spec: { skipDryRun: false }, timeout: 10m }
        rollbackSteps:
          - step: { type: K8sCanaryDelete, name: canary delete, identifier: rb_canary_delete, spec: {}, timeout: 10m }
          - step: { type: K8sRollingRollback, name: rollback, identifier: rb_rolling, spec: {}, timeout: 10m }
```

A pipeline uses it:

```yaml
- stage:
    name: deploy prod
    identifier: deploy_prod
    template:
      templateRef: account.k8s_canary_deploy
      versionLabel: "2.1.0"     # omit to always use the template's stable version
      templateInputs:
        type: Deployment
        spec:
          service: { serviceRef: shop_web }
          environment: { environmentRef: prod, infrastructureDefinitions: [{ identifier: prod_eu_ocp }] }
```

Governance pattern: the platform team owns account-level stage templates containing mandatory steps (scan, verify, approval); app teams only fill `templateInputs`. Pin `versionLabel` for predictability, or follow the **stable** version to receive fixes automatically; changing a template's stable version affects every pipeline that does not pin.

## Input sets

An **input set** is a saved set of values for a pipeline's runtime inputs (`<+input>` fields). Instead of typing 15 values for every run you pick `prod-eu` or `qa`. Triggers reference input sets too.

An **overlay input set** is an ordered list of input sets. Harness merges them in order; if the same field is defined in several, **the last one wins**; fields not defined in a later set keep the earlier value.

```yaml
inputSet:
  name: common
  identifier: common
  pipeline:
    identifier: shop_web_cd
    variables:
      - { name: replicas, type: Number, value: 1 }
      - { name: logLevel, type: String, value: info }
---
inputSet:
  name: prod
  identifier: prod
  pipeline:
    identifier: shop_web_cd
    variables:
      - { name: replicas, type: Number, value: 5 }
---
overlayInputSet:
  name: prod-eu
  identifier: prod_eu
  pipelineIdentifier: shop_web_cd
  inputSetReferences: [common, prod, eu]
```

On top of input sets, a trigger's own `inputYaml` takes precedence over values from the input sets it references.

## Simulation: overlay merge

The real merge walks the pipeline's runtime-input template. Lists of named things (variables, stages, steps) merge by `name`/`identifier`, not by index. That detail matters.

```js run
function merge(base, over) {
  if (Array.isArray(base) && Array.isArray(over)) {
    const key = x => x && (x.identifier ?? x.name);
    if (base.every(x => key(x) !== undefined)) {
      const out = base.map(b => { const o = over.find(x => key(x) === key(b)); return o ? merge(b, o) : b; });
      over.filter(o => !base.some(b => key(b) === key(o))).forEach(o => out.push(o));
      return out;
    }
    return over;
  }
  if (base && over && typeof base === "object" && typeof over === "object") {
    const out = { ...base };
    for (const k of Object.keys(over)) out[k] = k in base ? merge(base[k], over[k]) : over[k];
    return out;
  }
  return over === undefined ? base : over;
}
const common = { variables: [{ name: "replicas", value: 1 }, { name: "logLevel", value: "info" }] };
const prod = { variables: [{ name: "replicas", value: 5 }] };
const eu = { variables: [{ name: "region", value: "eu-west-1" }] };
console.log([common, prod, eu].reduce(merge));
```

## Exercise: resolve runtime inputs for a run

`resolveRun(template, overlayRefs, inputSets, triggerYaml)` returns the final values for each runtime input name in `template` (an object of `name -> "<+input>"` or `name -> "<+input>.default(x)"`). Merge input sets in `overlayRefs` order (last wins), then apply `triggerYaml` (wins over all). Fields still missing use the default; missing with no default become `"MISSING"`. Input sets here are flat objects `name -> value`.

```js exercise id=overlay-merge
function resolveRun(template, overlayRefs, inputSets, triggerYaml = {}) {
  // TODO
  return {};
}
const template = { replicas: "<+input>.default(2)", logLevel: "<+input>.default(info)", region: "<+input>", imageTag: "<+input>" };
const inputSets = {
  common: { replicas: 1, logLevel: "info", region: "eu-west-1" },
  prod: { replicas: 5, logLevel: "warn" },
  us: { region: "us-east-1" },
};
console.log(resolveRun(template, ["common", "prod"], inputSets, { imageTag: "1.8.0" }));
console.log(resolveRun(template, ["prod", "common", "us"], inputSets));
console.log(resolveRun(template, [], inputSets, { region: "ap-south-1" }));
```

```text expect id=overlay-merge
{
  "replicas": 5,
  "logLevel": "warn",
  "region": "eu-west-1",
  "imageTag": "1.8.0"
}
{
  "replicas": 1,
  "logLevel": "info",
  "region": "us-east-1",
  "imageTag": "MISSING"
}
{
  "replicas": "2",
  "logLevel": "info",
  "region": "ap-south-1",
  "imageTag": "MISSING"
}
```

```js solution id=overlay-merge
function resolveRun(template, overlayRefs, inputSets, triggerYaml = {}) {
  const merged = Object.assign({}, ...overlayRefs.map(r => inputSets[r]), triggerYaml);
  const out = {};
  for (const [name, spec] of Object.entries(template)) {
    if (name in merged) out[name] = merged[name];
    else { const m = spec.match(/\.default\((.*?)\)/); out[name] = m ? m[1] : "MISSING"; }
  }
  return out;
}
const template = { replicas: "<+input>.default(2)", logLevel: "<+input>.default(info)", region: "<+input>", imageTag: "<+input>" };
const inputSets = {
  common: { replicas: 1, logLevel: "info", region: "eu-west-1" },
  prod: { replicas: 5, logLevel: "warn" },
  us: { region: "us-east-1" },
};
console.log(resolveRun(template, ["common", "prod"], inputSets, { imageTag: "1.8.0" }));
console.log(resolveRun(template, ["prod", "common", "us"], inputSets));
console.log(resolveRun(template, [], inputSets, { region: "ap-south-1" }));
```

Note: a default parsed from YAML text is a string here (`"2"`); Harness casts by the variable's declared type. Order in overlays matters: `["prod", "common"]` silently undoes the prod values.

## Interview check

**Q: What is an overlay input set?**
> An ordered list of input sets merged into one set of runtime inputs; for any field defined in several, the last in the list wins, and fields absent from later sets keep earlier values.

**Q: What takes precedence: an input set referenced by a trigger or the trigger's own inputYaml?**
> The trigger's inputYaml overrides the corresponding input set values.

**Q: How do platform teams enforce mandatory steps with templates?**
> Account- or org-level stage or pipeline templates containing required steps (scans, verification, approvals) with only selected fields exposed as runtime inputs, plus OPA policies that reject pipelines not using the approved template.

**Q: Pin a template version or follow stable?**
> Pinning gives reproducibility and controlled upgrades; following stable gives automatic fixes but a single change can break many pipelines. Common compromise: pin in production pipelines, roll out template versions progressively.

**Q: Why should list merges be keyed by identifier?**
> Index-based merging breaks when one set lists variables in a different order or omits some; keying by name or identifier merges the intended fields.
