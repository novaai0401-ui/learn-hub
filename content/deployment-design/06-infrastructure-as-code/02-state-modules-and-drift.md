---
title: State, modules, testing and drift
description: Remote state and locking, blast radius by stack, module design, policy, and delivering IaC through a pipeline.
minutes: 14
objectives:
  - Explain why state is sensitive and must be locked
  - Split stacks to reduce blast radius
  - Simulate state locking
---

## Explain it like I'm 10

Terraform remembers what it has built in a state file. This lesson covers keeping that state safe and shared, splitting infrastructure into smaller pieces so one mistake cannot break everything, reusing code with modules, and catching drift when reality changes behind your back.

Think of a shared toy inventory list for a classroom. If two children edit the list at once, it gets scrambled, so only one may hold the pen at a time (locking). Keeping separate lists for the art corner and the reading corner means a mistake in one does not mess up the other. If someone moves a toy without updating the list, the list has drifted.

Tiny example: state is stored in a cloud bucket with a lock. The "network" stack and the "app" stack are separate. A pipeline runs plan on each pull request and apply only after review. Someone changes a firewall rule by hand; the next plan shows the difference.

Words to know:
- **State**: Terraform's record of what it manages.
- **Remote state / locking**: shared storage / only one change at a time.
- **Stack**: a separately managed slice of infrastructure.
- **Blast radius**: how much one change can affect.
- **Module**: a reusable bundle of Terraform code.
- **Policy as code**: automated rules that check plans.
- **Drift**: real infrastructure differing from the code.

## State

State maps resources to real IDs. It may contain **secrets in plaintext**, so keep it in an encrypted remote backend with limited access, never in Git. **Locking** prevents two applies at once. The S3 backend has native locking with `use_lockfile`: experimental in Terraform 1.10, generally available in 1.11 (February 2025), where the DynamoDB arguments were deprecated. It defaults to `false`, so you must set it. The lock is an object at the state key plus `.tflock`, so the role needs `s3:GetObject`, `s3:PutObject` and `s3:DeleteObject` on it. Both can run together during migration. Turn on bucket versioning so you can recover a damaged state.

```hcl
terraform {
  backend "s3" {
    bucket       = "acme-tfstate"
    key          = "prod/network/terraform.tfstate"
    region       = "ap-south-1"
    encrypt      = true
    use_lockfile = true
  }
}
```

## Blast radius

One giant state means slow plans and one error touching everything. Split by lifecycle and ownership: network, data, app, per environment. Pass values via outputs or data sources. Prefer directories per environment over workspaces when isolation matters.

Modules are reusable units: pin versions, keep them small, expose few inputs.

## Pipeline

`fmt`, `validate`, `tflint`, security scans (Trivy, Checkov), `plan` on PR with the output in the review, policy (OPA/Conftest or Sentinel), `apply` after merge from CI with OIDC short-lived credentials. `terraform test` provides native tests. Atlantis or HCP Terraform (formerly Terraform Cloud) automates this.

**Drift** is real infrastructure changing outside the tool. Detect it with a scheduled `plan -detailed-exitcode` (exit 0 no changes, 1 error, 2 changes). Then decide: revert, or adopt the change into code. Use `import` blocks for existing resources.

```js run
const exit = (failed, changes) => failed ? 1 : changes ? 2 : 0;
console.log("clean:", exit(false, false), "error:", exit(true, false), "drift:", exit(false, true));
```

## Exercise: state lock

```js exercise id=lock
// Events: ["lock", who], ["unlock", who]. lock fails if held by someone else.
// unlock fails if the caller does not hold it. Return "ok" or "denied" per event.
function locks(events) {
  return []; // TODO
}
console.log(locks([["lock", "ci"], ["lock", "dev"], ["unlock", "dev"], ["unlock", "ci"], ["lock", "dev"]]).join(" "));
```

```text expect id=lock
ok denied denied ok ok
```

```js solution id=lock
function locks(events) {
  let holder = null;
  return events.map(([op, who]) => {
    if (op === "lock") { if (holder && holder !== who) return "denied"; holder = who; return "ok"; }
    if (holder !== who) return "denied";
    holder = null; return "ok";
  });
}
console.log(locks([["lock", "ci"], ["lock", "dev"], ["unlock", "dev"], ["unlock", "ci"], ["lock", "dev"]]).join(" "));
```

## Interview check

**Q: Why is Terraform state sensitive?**
> It can hold secret values and is the map of your infrastructure. Encrypt, restrict, version it, and never commit it.

**Q: How do you handle a stuck lock?**
> Confirm no apply is running, then `terraform force-unlock`. Forcing while an apply runs risks corruption.

**Q: Workspaces or separate directories?**
> Workspaces share code and backend access. For strict production isolation, use separate directories, accounts and credentials.

**Q: Drift found in production. What do you do?**
> Find who and why. If it was an emergency change, codify it; otherwise apply to revert. Then close the path that allowed it.

**Q: How do you rename a resource without destroying it?**
> A `moved` block, so state follows without recreation.
