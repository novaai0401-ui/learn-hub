---
title: Terraform fundamentals
description: Declarative infrastructure, the plan and apply cycle, replace versus update, and OpenTofu.
minutes: 15
objectives:
  - Explain the core workflow
  - Predict a plan including forced replacement
  - Compare IaC tools
---

Clicked-together infrastructure cannot be reviewed or reproduced. **Infrastructure as code** makes it reviewable, repeatable, and recoverable. Terraform declares resources in HCL; **providers** map them onto cloud APIs.

```hcl
terraform {
  required_providers {
    aws = { source = "hashicorp/aws", version = "~> 6.0" }
  }
}

resource "aws_s3_bucket" "assets" {
  bucket = "acme-assets-prod"
  lifecycle { prevent_destroy = true }
}
```

```bash
terraform init        # download providers, configure backend
terraform plan -out=tf.plan
terraform apply tf.plan   # applies exactly what was reviewed
```

Terraform compares **config**, **state** (what it manages) and **real infrastructure**. Plans contain `create`, `update in-place`, `destroy`, and `replace` (`-/+`, destroy then create) when an attribute cannot be changed in place. With `create_before_destroy` the plan shows `+/-`. Review for replacement: it is how databases vanish. `moved` blocks refactor without destruction. A saved plan file can contain sensitive values, so protect it like state.

Licensing: HashiCorp announced the move from MPL 2.0 to **BUSL 1.1** on 10 August 2023, and it applies from Terraform 1.6.0. Production use is allowed unless you offer it to third parties in competition with the vendor's paid versions; internal use does not count. Each version converts to MPL 2.0 four years after publication. **OpenTofu** is the Linux Foundation fork of the last MPL line (1.5), still MPL 2.0, and 1.13.x is current as of October 2026. It has diverged, for example with client-side state encryption since 1.7, which Terraform does not offer. IBM now owns HashiCorp. Alternatives: Pulumi (general-purpose languages), CloudFormation and CDK (AWS), Crossplane (Kubernetes controllers). Ansible is mainly configuration management.

```js run
const actions = { create: "+", update: "~", destroy: "-", replace: "-/+" };
for (const [a, s] of Object.entries(actions)) console.log(s.padEnd(4), a);
```

## Exercise: mini plan

```js exercise id=tf
// config and state map names to attribute objects. forceNew lists attributes that require replace.
// Output sorted "<symbol> name" lines. Symbols: + create, - destroy, ~ update, -/+ replace.
// Identical resources are omitted.
function plan(config, state, forceNew) {
  return []; // TODO
}
const cfg = { a: { size: 2 }, b: { zone: "z2" }, c: { size: 1 } };
const st = { a: { size: 1 }, b: { zone: "z1" }, c: { size: 1 }, d: { size: 1 } };
console.log(plan(cfg, st, ["zone"]).join(" | "));
```

```text expect id=tf
- d | -/+ b | ~ a
```

```js solution id=tf
function plan(config, state, forceNew) {
  const out = [];
  for (const n in config) {
    if (!(n in state)) { out.push(`+ ${n}`); continue; }
    const changed = Object.keys(config[n]).filter(k => config[n][k] !== state[n][k]);
    if (!changed.length) continue;
    out.push(changed.some(k => forceNew.includes(k)) ? `-/+ ${n}` : `~ ${n}`);
  }
  for (const n in state) if (!(n in config)) out.push(`- ${n}`);
  return out.sort();
}
const cfg = { a: { size: 2 }, b: { zone: "z2" }, c: { size: 1 } };
const st = { a: { size: 1 }, b: { zone: "z1" }, c: { size: 1 }, d: { size: 1 } };
console.log(plan(cfg, st, ["zone"]).join(" | "));
```

## Interview check

**Q: Declarative vs imperative IaC?**
> Declarative states the end result and the tool computes changes; imperative lists the steps. Declarative supports drift detection and repeatability.

**Q: Why apply a saved plan file?**
> So what is applied is exactly what was reviewed, rather than a recalculation after things changed.

**Q: What does a `-/+` in a plan mean?**
> Replace: the resource is destroyed and recreated because the attribute cannot be updated in place. On a stateful resource, stop and read it.

**Q: Terraform vs Ansible?**
> Terraform provisions declaratively with state; Ansible configures hosts procedurally without a state file. With immutable images you need less host configuration.

**Q: Terraform vs OpenTofu?**
> OpenTofu forked from 1.5 after the August 2023 BUSL change and stays MPL 2.0. Internal use of Terraform is still permitted, so the licence matters mainly to vendors and to legal policy. They share the provider ecosystem but have diverged, for example OpenTofu's state encryption, so migrating is a tested project and not a binary swap.
