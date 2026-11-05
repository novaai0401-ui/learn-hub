---
title: Dependency and secrets scanning, policy as code
description: SCA, SAST, container and secrets scanning placement in pipelines, triage and baselines, and OPA/Rego policies including Harness Policy as Code and Kubernetes admission.
minutes: 17
objectives:
  - Place SCA, SAST, container, IaC and secrets scanners in the pipeline with sensible gates
  - Write OPA/Rego-style policies for pipelines and manifests
  - Implement a secrets detector and a policy evaluator in JS
---

## Explain it like I'm 10

Pipelines run scanners to find security problems: in libraries you use, in your own code, in container images and in leaked secrets. Policy as code writes rules, like "no critical vulnerabilities in prod", as code that machines enforce automatically.

Think of airport security. One scanner checks bags (container scan), another checks passports against a list of wanted names (library vulnerability scan), a guard reads your documents for forgery (code analysis), and a sniffer dog finds things you should not carry (secrets scan). The rule book about who may board is policy, and the gate machine enforces it.

Tiny example: SCA finds lodash with a high vulnerability; SAST finds a SQL injection risk; secrets scanning finds an API key. Triage marks the lodash issue as unreachable and accepted for 30 days, recorded in the baseline. A Rego rule denies deploying any image with an unfixed critical CVE to prod.

Words to know:
- **SCA**: software composition analysis, scanning dependencies.
- **SAST**: static analysis of your own source code.
- **Container scan**: checking image packages for vulnerabilities.
- **Secrets scan**: finding passwords or keys in code.
- **Triage / baseline**: deciding what matters / the accepted known findings.
- **OPA / Rego**: Open Policy Agent and its rule language.
- **Admission policy**: rules checked before Kubernetes accepts a workload.

## Scanners and where they run

| Kind | Examples | When |
|---|---|---|
| SCA (dependencies) | `npm audit`, Snyk, OWASP Dependency-Check, Grype on SBOM, Dependabot/Renovate | PR (new vulns only) + scheduled on main |
| SAST | Semgrep, CodeQL, SonarQube | PR |
| Secrets | gitleaks, TruffleHog, GitHub push protection | pre-commit + PR + full-history scan |
| Container image | Trivy, Grype, Prisma, Aqua | after build, before push/promote; continuously on registry |
| IaC / manifests | Checkov, kube-linter, Conftest, KICS | PR on config repos |
| DAST | OWASP ZAP | against staging |

Harness **STO** orchestrates these (Trivy, Snyk, SonarQube, Semgrep, gitleaks, ZAP, and many more) in a Security Tests stage or inline steps, normalises and deduplicates findings, and supports `fail_on_severity` and exemptions with expiry.

Gate on **new** findings above a severity, with time-bound exemptions. A gate that fails on all existing findings gets disabled by frustrated teams within a week.

Secrets found in Git history are **compromised**: rotate them first; rewriting history is secondary.

## Policy as code with OPA

Open Policy Agent evaluates **Rego** policies against JSON input. Uses in CI/CD:

- **Harness Policy as Code**: OPA policies attached via policy sets to entities (pipeline, template, service, environment, connector...) and events (on save, on run), with `warn` or `error` severity.
- **Conftest** in a pipeline against Kubernetes YAML, Terraform plans, Dockerfiles.
- **Admission control**: OPA Gatekeeper (`ConstraintTemplate` + `Constraint`) or Kyverno (YAML policies, not Rego) in the cluster.

```rego
# Harness policy: production deployment stages need an approval stage earlier in the pipeline
package pipeline

deny[msg] {
  some i
  stage := input.pipeline.stages[i].stage
  stage.type == "Deployment"
  stage.spec.environment.environmentRef == "prod"
  not approval_before(i)
  msg := sprintf("stage '%s' deploys to prod without a prior Approval stage", [stage.name])
}

approval_before(i) {
  some j
  j < i
  input.pipeline.stages[j].stage.type == "Approval"
}
```

```rego
# Conftest: containers must not run as root and must set memory limits
package main

deny[msg] {
  input.kind == "Deployment"
  c := input.spec.template.spec.containers[_]
  not c.resources.limits.memory
  msg := sprintf("container %s has no memory limit", [c.name])
}
```

Note: Rego v1 (OPA 1.0, released 2024-12) requires `if` and `contains` keywords (`deny contains msg if { ... }`); the older syntax above works in OPA 0.x and in OPA 1.x with v0-compatibility. Check which version your platform embeds.

## Simulation: a deny-rule evaluator

```js run
const policies = [
  { name: "prod-needs-approval", deny: p => p.stages.flatMap((s, i) =>
      s.type === "Deployment" && s.env === "prod" && !p.stages.slice(0, i).some(x => x.type === "Approval")
        ? [`stage '${s.name}' deploys to prod without a prior Approval stage`] : []) },
  { name: "prod-uses-template", deny: p => p.stages.filter(s => s.env === "prod" && s.templateRef !== "account.k8s_canary_deploy")
      .map(s => `stage '${s.name}' must use account.k8s_canary_deploy`) },
];
function evaluate(pipeline) {
  const msgs = policies.flatMap(pol => pol.deny(pipeline).map(m => `${pol.name}: ${m}`));
  return msgs.length ? { status: "error", msgs } : { status: "pass" };
}
console.log(evaluate({ stages: [{ name: "ci", type: "CI" }, { name: "prod", type: "Deployment", env: "prod", templateRef: "account.k8s_canary_deploy" }] }));
console.log(evaluate({ stages: [{ name: "ci", type: "CI" }, { name: "approve", type: "Approval" }, { name: "prod", type: "Deployment", env: "prod", templateRef: "account.k8s_canary_deploy" }] }));
```

## Exercise: secrets detector

Implement `scan(files)` that reports `"<file>:<line> <rule>"` for: `aws-access-key` (`AKIA` followed by 16 uppercase letters/digits), `github-token` (`ghp_` followed by 36 alphanumerics), `private-key` (a line containing `-----BEGIN` ... `PRIVATE KEY-----`). Skip a line containing `gitleaks:allow`. Lines are 1-based; report in file order then line order, one rule per line (first match in the order listed).

```js exercise id=secrets-scan
function scan(files) {
  // TODO
  return [];
}
const files = {
  ".env.example": "API_URL=https://api.example.com\nAWS_ACCESS_KEY_ID=AKIAABCDEFGHIJKLMNOP",
  "src/client.ts": "const token = 'ghp_" + "a".repeat(36) + "';\nconst test = 'ghp_short';",
  "deploy/key.pem": "-----BEGIN RSA PRIVATE KEY-----\nMIIE...",
  "docs/setup.md": "export AWS_ACCESS_KEY_ID=AKIAIOSFODNN7EXAMPLE # gitleaks:allow",
};
console.log(scan(files));
```

```text expect id=secrets-scan
[
  ".env.example:2 aws-access-key",
  "src/client.ts:1 github-token",
  "deploy/key.pem:1 private-key"
]
```

```js solution id=secrets-scan
const RULES = [
  ["aws-access-key", /AKIA[0-9A-Z]{16}/],
  ["github-token", /ghp_[A-Za-z0-9]{36}/],
  ["private-key", /-----BEGIN[A-Z ]*PRIVATE KEY-----/],
];
function scan(files) {
  const out = [];
  for (const [file, text] of Object.entries(files)) {
    text.split("\n").forEach((line, i) => {
      if (line.includes("gitleaks:allow")) return;
      const hit = RULES.find(([, re]) => re.test(line));
      if (hit) out.push(`${file}:${i + 1} ${hit[0]}`);
    });
  }
  return out;
}
const files = {
  ".env.example": "API_URL=https://api.example.com\nAWS_ACCESS_KEY_ID=AKIAABCDEFGHIJKLMNOP",
  "src/client.ts": "const token = 'ghp_" + "a".repeat(36) + "';\nconst test = 'ghp_short';",
  "deploy/key.pem": "-----BEGIN RSA PRIVATE KEY-----\nMIIE...",
  "docs/setup.md": "export AWS_ACCESS_KEY_ID=AKIAIOSFODNN7EXAMPLE # gitleaks:allow",
};
console.log(scan(files));
```

Real scanners add entropy checks, hundreds of provider-specific rules, and verification (TruffleHog can test whether a found credential is live).

## Interview check

**Q: How do you introduce security scanning without blocking every team?**
> Baseline existing findings, gate only on new findings above a severity, allow time-bound exemptions with owners, report trends, and fix the backlog through scheduled work and automated dependency updates.

**Q: A developer committed an AWS key and force-pushed it away. Done?**
> No. Treat it as compromised: revoke and rotate immediately, check CloudTrail for use, then clean history. Add push protection and pre-commit scanning.

**Q: What is Harness Policy as Code?**
> OPA-based policies (Rego) grouped in policy sets, evaluated on events such as pipeline save or run against the entity's JSON, with warn or error outcomes, for example requiring approvals or approved templates for production.

**Q: Gatekeeper vs Kyverno?**
> Both are Kubernetes admission controllers. Gatekeeper uses OPA and Rego via ConstraintTemplates; Kyverno uses YAML-native policies and can also mutate, generate and verify image signatures.

**Q: Where does Conftest fit?**
> In CI on config repos: it runs Rego policies against YAML, JSON, HCL or Dockerfiles before they are merged, shifting admission rules left so failures appear in the PR.
