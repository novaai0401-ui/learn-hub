---
title: Reusable workflows and composite actions
description: Sharing CI with workflow_call (inputs, secrets, outputs, secrets inherit), composite actions (action.yml, runs using composite), JavaScript and Docker actions, versioning shared automation, and when to choose which.
minutes: 16
objectives:
  - Write and call a reusable workflow with inputs, secrets and outputs
  - Write a composite action
  - Decide between reusable workflow, composite action and a custom action
---

## Explain it like I'm 10

When many repositories need the same CI steps, copying them everywhere is painful. GitHub offers two ways to share: reusable workflows (a whole workflow another workflow can call) and composite actions (a bundle of steps used like a single step).

Think of a school with many classes. A reusable workflow is a complete lesson plan another teacher can run as-is, just filling in the topic. A composite action is a short routine, like "hand out worksheets, take attendance", that teachers drop into their own lesson plan.

Tiny example: the platform team publishes "build-and-test.yml" with "on: workflow_call" and an input "node-version". A product repo calls it with node-version 20. Separately, a composite action "setup-tools" runs three setup steps, used as one "uses:" line. Both are referenced by a tag or commit, so updates are controlled.

Words to know:
- **workflow_call**: the trigger that makes a workflow reusable.
- **Inputs / secrets / outputs**: values passed in, credentials passed in, values passed back.
- **secrets: inherit**: pass all caller secrets automatically.
- **Composite action**: an action.yml with "runs: using: composite".
- **JavaScript / Docker action**: actions written as code or as a container.
- **Versioning**: pinning shared automation to tags or commit ids.

## Reusable workflows

A workflow with `on: workflow_call` can be called by other workflows **as a job**. It brings its own jobs, runners,
environments and permissions.

```yaml
# acme/ci-templates/.github/workflows/node-ci.yml
on:
  workflow_call:
    inputs:
      node-version: { type: string, default: "22" }
      working-directory: { type: string, default: "." }
    secrets:
      NPM_TOKEN: { required: false }
    outputs:
      coverage:
        value: ${{ jobs.test.outputs.coverage }}
jobs:
  test:
    runs-on: ubuntu-latest
    outputs:
      coverage: ${{ steps.cov.outputs.pct }}
    defaults: { run: { working-directory: "${{ inputs.working-directory }}" } }
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with: { node-version: "${{ inputs.node-version }}", cache: npm }
      - run: npm ci && npm test -- --coverage
      - id: cov
        run: echo "pct=$(jq .total.lines.pct coverage/coverage-summary.json)" >> "$GITHUB_OUTPUT"
```

```yaml
# caller: acme/shop/.github/workflows/ci.yml
jobs:
  ci:
    uses: acme/ci-templates/.github/workflows/node-ci.yml@v3     # or a full commit SHA
    with: { node-version: "24" }
    secrets: inherit                                              # or pass explicitly: NPM_TOKEN: ${{ secrets.NPM_TOKEN }}
  report:
    needs: ci
    runs-on: ubuntu-latest
    steps:
      - run: echo "coverage ${{ needs.ci.outputs.coverage }}%"
```

Limits worth knowing (GitHub Docs, "Reusing workflow configurations"): you can connect up to **ten levels** of
workflows (the top-level caller plus up to nine nested reusable workflows), and a single workflow file can call at
most **50 unique reusable workflows**, counting nested ones (older docs said 4 levels and 20 workflows); `env` of the caller is not propagated; the called
workflow's `permissions` can only reduce what the caller grants. OIDC tokens in called workflows carry
`job_workflow_ref`, so a cloud trust policy can require "deployed by our approved deploy workflow".

## Composite actions

A composite action bundles **steps** into one step, defined by `action.yml`. It runs inside the caller's job (same
runner and workspace).

```yaml
# .github/actions/setup-app/action.yml
name: Setup app
description: Checkout-independent toolchain setup with caching
inputs:
  node-version: { description: Node version, default: "22" }
outputs:
  cache-hit:
    description: Whether the npm cache was hit
    value: ${{ steps.node.outputs.cache-hit }}
runs:
  using: composite
  steps:
    - id: node
      uses: actions/setup-node@v4
      with: { node-version: "${{ inputs.node-version }}", cache: npm }
    - run: npm ci
      shell: bash          # composite run steps must declare a shell
```

```yaml
steps:
  - uses: actions/checkout@v4
  - uses: ./.github/actions/setup-app          # local action
    with: { node-version: "24" }
```

Other action types: **JavaScript** (`runs: using: node20` or `node24`, fast, cross-platform, toolkit
`@actions/core`), **Docker** (`using: docker`, Linux runners only, any language).

## Which one?

| Need | Use |
|---|---|
| Share an entire pipeline (multiple jobs, environments, matrix) across many repos | reusable workflow |
| Share a sequence of steps inside jobs | composite action |
| Logic, API calls, cross-platform | JavaScript action |
| Specific toolchain/binary | Docker action |

Version shared automation like a library: tags `v3` (moving major) plus immutable `v3.2.1`, changelog, and callers
pinned by SHA for security-sensitive repos (with Dependabot updating the pins).

## Simulating input resolution

```python run
def resolve_call(definition, with_=None, secrets=None, caller_secrets=None):
    with_, errors, resolved = with_ or {}, [], {}
    for name, spec in definition["inputs"].items():
        if name in with_:
            val = with_[name]
            if spec["type"] == "boolean" and not isinstance(val, bool): errors.append(f"input {name}: expected boolean")
            resolved[name] = val
        elif "default" in spec:
            resolved[name] = spec["default"]
        elif spec.get("required"):
            errors.append(f"input {name} is required")
    unknown = set(with_) - set(definition["inputs"])
    errors += [f"unexpected input {u}" for u in sorted(unknown)]
    passed = dict(caller_secrets or {}) if secrets == "inherit" else dict(secrets or {})
    for name, spec in definition.get("secrets", {}).items():
        if spec.get("required") and name not in passed:
            errors.append(f"secret {name} is required")
    return resolved, sorted(passed), errors

node_ci = {"inputs": {"node-version": {"type": "string", "default": "22"},
                      "publish": {"type": "boolean", "default": False},
                      "package": {"type": "string", "required": True}},
           "secrets": {"NPM_TOKEN": {"required": True}}}
print(resolve_call(node_ci, {"package": "web"}, "inherit", {"NPM_TOKEN": "***", "SLACK": "***"}))
print(resolve_call(node_ci, {"publish": "yes", "colour": "red"}, {}))
```

## Exercise

Write `outputs_of(called_jobs, mapping)` that resolves a reusable workflow's `outputs` mapping like
`{"coverage": "jobs.test.outputs.pct"}` against job results `{"test": {"pct": "91"}}`, returning `None` for missing
values. Print the resolved dict for the case below.

```python exercise id=wf-outputs
def outputs_of(called_jobs, mapping):
    # TODO
    return {}

jobs = {"test": {"pct": "91"}, "build": {"version": "1.4.2"}}
print(outputs_of(jobs, {"coverage": "jobs.test.outputs.pct", "version": "jobs.build.outputs.version",
                        "image": "jobs.docker.outputs.tag"}))
```

```text expect id=wf-outputs
{'coverage': '91', 'version': '1.4.2', 'image': None}
```

```python solution id=wf-outputs
def outputs_of(called_jobs, mapping):
    out = {}
    for name, expr in mapping.items():
        _, job, _, key = expr.split(".")
        out[name] = called_jobs.get(job, {}).get(key)
    return out

jobs = {"test": {"pct": "91"}, "build": {"version": "1.4.2"}}
print(outputs_of(jobs, {"coverage": "jobs.test.outputs.pct", "version": "jobs.build.outputs.version",
                        "image": "jobs.docker.outputs.tag"}))
```

## Interview check

**Q: Reusable workflow vs composite action?**
> A reusable workflow is called as a job and can contain many jobs, its own runners, environments and secrets handling: standardise whole pipelines. A composite action is a bundle of steps that runs inside the caller's job: standardise setup or common step sequences.

**Q: How do secrets reach a reusable workflow?**
> Explicitly under `secrets:` in the caller, or `secrets: inherit` to pass all the caller's secrets (same org/enterprise). The called workflow declares which secrets it accepts.

**Q: How would you roll out a standard CI to 200 repositories?**
> A central repo of reusable workflows and composite actions, versioned with tags and changelogs; repos call them with a thin caller file (created from a template or by a bot PR); org-level rulesets can require a workflow to pass on all repos; Dependabot keeps the references updated.

**Q: Why must `run` steps in a composite action declare `shell`?**
> The composite has no job-level defaults of its own, so each run step must specify its shell explicitly (e.g. `bash`, `pwsh`).

**Q: Can a called workflow escalate permissions?**
> No. The `GITHUB_TOKEN` permissions in a called workflow can only be the same or lower than the caller's.
