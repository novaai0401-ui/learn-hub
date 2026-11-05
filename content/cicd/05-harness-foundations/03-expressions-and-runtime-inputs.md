---
title: Harness expressions, variables and runtime inputs
description: The <+...> expression language, pipeline/stage/service variables, step output variables, runtime inputs with defaults and allowed values, and resolution order.
minutes: 15
objectives:
  - Use common Harness expressions for pipeline, codebase, artifact, environment and step outputs
  - Mark fields as runtime inputs with defaults, allowed values and validation
  - Explain when expressions are resolved and common failure modes
---

## Explain it like I'm 10

Harness lets pipeline fields be filled in three ways: a fixed value, a value asked for when the pipeline runs, or an expression that looks up a value from somewhere else. Expressions use the special <+...> syntax.

Think of a class form. Some boxes are pre-printed ("School: Hill Park"). Some are left blank for each pupil to fill on the day (runtime input), maybe with a default and a list of allowed answers. Some say "copy from your report card" (expression), so the value is looked up automatically.

Tiny example: field "replicas" is a runtime input with default 2 and allowed values 2, 3, 4. Field "image tag" is the expression <+pipeline.variables.tag>. A later step reads <+execution.steps.build.output.outputVariables.digest>. The trap: an expression referring to a step that has not run yet resolves to nothing.

Words to know:
- **Expression**: a lookup written as <+...>.
- **Fixed value**: a value set in the YAML.
- **Runtime input**: a value provided when the pipeline starts, written <+input>.
- **Default / allowed values**: the value used if none is given / the permitted choices.
- **Pipeline, stage and service variables**: named values at different levels.
- **Output variable**: a value a step produces for later steps.
- **Resolution order**: when and in what order expressions get their values.

## The expression syntax

Harness expressions are written `<+...>` and resolved by the pipeline engine (based on JEXL, so method calls like `.toLowerCase()` and ternaries work). Common ones:

| Expression | Value |
|---|---|
| `<+pipeline.name>`, `<+pipeline.sequenceId>`, `<+pipeline.executionId>` | Pipeline name, incrementing run number, execution UUID |
| `<+pipeline.variables.region>` | Pipeline variable |
| `<+stage.variables.x>`, `<+stage.name>` | Current stage |
| `<+codebase.branch>`, `<+codebase.commitSha>`, `<+codebase.shortCommitSha>`, `<+codebase.prNumber>` | CI codebase info |
| `<+trigger.event>`, `<+trigger.sourceBranch>`, `<+trigger.payload.ref>` | Webhook trigger data |
| `<+serviceVariables.replicas>`, `<+service.name>` | Service variables (after overrides) |
| `<+env.name>`, `<+env.type>`, `<+infra.namespace>`, `<+infra.releaseName>` | Environment and infrastructure |
| `<+artifacts.primary.image>`, `<+artifacts.primary.tag>` | Resolved primary artifact |
| `<+execution.steps.build.output.outputVariables.VERSION>` | Output variable of a step (Shell Script/Run step) |
| `<+pipeline.stages.ci.spec.execution.steps.build.output.outputVariables.VERSION>` | Same, fully qualified from another stage |
| `<+secrets.getValue("org.npm_token")>` | Secret, masked in logs |

A Run step exports variables by listing them in `outputVariables`; any env var of that name at the end of the script becomes an output.

```yaml
- step:
    type: Run
    name: version
    identifier: version
    spec:
      shell: Bash
      command: |
        VERSION=$(node -p "require('./package.json').version")-<+codebase.shortCommitSha>
        echo "version $VERSION"
      outputVariables:
        - name: VERSION
```

## Fixed, runtime input, expression

Every field in the pipeline studio can be **Fixed value**, **Runtime input** (`<+input>`) or **Expression**. Runtime inputs are prompted at run time or supplied by an input set or trigger:

```yaml
variables:
  - name: targetEnv
    type: String
    value: <+input>.default(qa).allowedValues(dev,qa,staging)
  - name: replicas
    type: Number
    value: <+input>.default(2)
  - name: ticket
    type: String
    value: <+input>.regex(^SHOP-[0-9]+$)
```

Harness also supports `executionInput()` to ask for a value **during** the run, when the stage reaches that field, instead of at start.

## Resolution timing pitfalls

- Expressions resolve when the step (or stage) that uses them **starts**. Referencing an output of a step that has not run yet resolves to `null` (and may print the literal expression in older behaviour). Reference by fully qualified path across stages.
- Inside a looped stage, `<+execution.steps.x...>` refers to the current iteration.
- Secrets in expressions are masked in logs, but if you transform them (base64) the masked value no longer matches and can leak.

## Simulation: a tiny resolver

```js run
function resolve(template, ctx) {
  return template.replace(/<\+([^>]+)>/g, (m, path) => {
    const v = path.split(".").reduce((o, k) => (o == null ? undefined : o[k]), ctx);
    return v === undefined ? "null" : String(v);
  });
}
const ctx = {
  pipeline: { name: "shop-web", sequenceId: 412, variables: { region: "eu" } },
  codebase: { branch: "main", shortCommitSha: "4e1a9c2" },
  env: { name: "prod" },
  execution: { steps: { version: { output: { outputVariables: { VERSION: "1.8.0-4e1a9c2" } } } } },
};
console.log(resolve("Deploying <+pipeline.name> #<+pipeline.sequenceId> to <+env.name>-<+pipeline.variables.region>", ctx));
console.log(resolve("image tag <+execution.steps.version.output.outputVariables.VERSION>", ctx));
console.log(resolve("not yet run: <+execution.steps.smoke.output.outputVariables.URL>", ctx));
```

Simplification: the real engine is JEXL, supports methods, nesting and functional expressions; unresolved behaviour varies by field.

## Exercise: validate runtime inputs

Implement `validateInput(spec, supplied)` for specs like `<+input>.default(qa).allowedValues(dev,qa,staging)`, `<+input>.default(2)` or `<+input>.regex(^SHOP-[0-9]+$)`. If `supplied` is `undefined`, use the default; if there is no default, return `"error: value required"`. Then check allowed values (`"error: X not in [dev,qa,staging]"`) and regex (`"error: X does not match <re>"`). Otherwise return `"ok: <value>"`.

```js exercise id=runtime-input
function validateInput(spec, supplied) {
  // TODO
  return "ok: " + supplied;
}
const env = "<+input>.default(qa).allowedValues(dev,qa,staging)";
const ticket = "<+input>.regex(^SHOP-[0-9]+$)";
console.log(validateInput(env, undefined));
console.log(validateInput(env, "prod"));
console.log(validateInput(env, "staging"));
console.log(validateInput(ticket, undefined));
console.log(validateInput(ticket, "SHOP-12"));
console.log(validateInput(ticket, "JIRA-1"));
console.log(validateInput("<+input>.default(2)", undefined));
```

```text expect id=runtime-input
ok: qa
error: prod not in [dev,qa,staging]
ok: staging
error: value required
ok: SHOP-12
error: JIRA-1 does not match ^SHOP-[0-9]+$
ok: 2
```

```js solution id=runtime-input
function validateInput(spec, supplied) {
  const opt = name => { const m = spec.match(new RegExp(`\\.${name}\\((.*?)\\)(?:\\.|$)`)); return m ? m[1] : undefined; };
  const def = opt("default"), allowed = opt("allowedValues"), re = opt("regex");
  const value = supplied !== undefined ? supplied : def;
  if (value === undefined) return "error: value required";
  if (allowed !== undefined && !allowed.split(",").includes(value)) return `error: ${value} not in [${allowed}]`;
  if (re !== undefined && !new RegExp(re).test(value)) return `error: ${value} does not match ${re}`;
  return `ok: ${value}`;
}
const env = "<+input>.default(qa).allowedValues(dev,qa,staging)";
const ticket = "<+input>.regex(^SHOP-[0-9]+$)";
console.log(validateInput(env, undefined));
console.log(validateInput(env, "prod"));
console.log(validateInput(env, "staging"));
console.log(validateInput(ticket, undefined));
console.log(validateInput(ticket, "SHOP-12"));
console.log(validateInput(ticket, "JIRA-1"));
console.log(validateInput("<+input>.default(2)", undefined));
```

## Interview check

**Q: How do you pass a value computed in a CI stage to a CD stage?**
> Export it as an output variable of a Run or Shell Script step and reference it with the fully qualified expression `<+pipeline.stages.<stage>.spec.execution.steps.<step>.output.outputVariables.<NAME>>`.

**Q: Runtime input vs execution input?**
> A runtime input (`<+input>`) is supplied when the run starts (UI, input set, trigger). An execution input pauses the run when that field is reached and asks then, useful for values only known mid-run.

**Q: Why might an expression print `null`?**
> It references something not yet resolved (a step that has not run, a skipped stage), a wrong path, or a variable at the wrong scope.

**Q: How do you restrict what a user can enter at run time?**
> `.allowedValues()`, `.regex()` and `.default()` on the runtime input; plus RBAC and OPA policies for stronger guarantees.

**Q: Are secret values safe in logs?**
> Harness masks exact secret values in logs, but derived values (encoded, split, substrings) are not masked. Avoid echoing or transforming secrets in scripts.
