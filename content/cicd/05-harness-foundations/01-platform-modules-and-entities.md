---
title: Harness platform, modules and core entities
description: Harness modules, the account/org/project hierarchy, services, environments, infrastructure definitions, connectors, delegates and secrets managers.
minutes: 18
objectives:
  - Name the Harness modules and what each does
  - Explain services, environments, infrastructure definitions, overrides, connectors and secrets and how they are scoped
  - Describe what a delegate is, how it connects and how tasks are routed to it
---

## Explain it like I'm 10

Harness is a paid platform for building, testing and deploying software. It is split into modules, like CI and CD, and organised in levels: account, organisation and project. Deployments are described with a few building blocks: what to deploy, where, and on which infrastructure.

Think of a school district. The district (account) has schools (organisations), and each school has classes (projects). Rules and supplies can be shared at any level. To deliver a lunch (service) you need the school (environment) and the exact kitchen (infrastructure). Keys to outside suppliers are connectors, and a trusted helper inside the building who does the actual work is the delegate.

Tiny example: service "shop", environment "prod", infrastructure "cluster-eu namespace shop". A Kubernetes connector says how to reach the cluster. The delegate, running inside your network, picks up the deploy task and talks to the cluster. Passwords live in a secrets manager like Vault.

Words to know:
- **Module**: one Harness product area, such as CI, CD or Feature Flags.
- **Account / organisation / project**: the three levels of scope.
- **Service**: what you deploy.
- **Environment**: where you deploy, like QA or prod.
- **Infrastructure definition**: the exact cluster and namespace.
- **Connector**: saved connection details to an outside system.
- **Delegate**: an agent in your network that runs tasks.
- **Secrets manager**: where Harness keeps sensitive values.

## Modules

Harness is a platform of modules sharing one pipeline engine, RBAC, secrets and connectors. The ones this track uses:

| Module | Purpose |
|---|---|
| **CI** (Continuous Integration) | Build/test stages running on Harness Cloud, your Kubernetes cluster or VMs; Test Intelligence (runs only tests affected by a change), build caching |
| **CD & GitOps** | Deployment stages for Kubernetes, Helm, OpenShift templates, ECS, serverless, VMs; plus a managed Argo CD-based GitOps service |
| **Feature Flags / Feature Management & Experimentation (FME)** | Flags and experiments; Harness acquired Split in 2024 and FME is the Split-based product line |
| **Cloud Cost Management (CCM)** | Cost visibility, budgets, recommendations, auto-stopping idle resources |
| **Security Testing Orchestration (STO)** | Runs and normalises scanners (SAST, SCA, container, DAST) inside pipelines, deduplicates findings, enforces fail-on-severity |
| **Supply Chain Security (SCS)** | SBOM generation and policy, SLSA provenance generation and verification |
| Others | Service Reliability Management (SLOs), Chaos Engineering, Internal Developer Portal (Backstage-based), IaC Management, Code Repository, Artifact Registry, Database DevOps |

## Hierarchy and scope

```text
Account
  +-- Organization  (e.g. "retail")
        +-- Project (e.g. "shop") -> pipelines, services, environments, ...
```

Connectors, secrets, templates, delegates, environments and services can live at **account**, **org** or **project** scope. A reference shows the scope by prefix: `account.vault_prod`, `org.dockerhub`, or a bare identifier for the current project. Higher-scope entities are shared downwards; RBAC (resource groups + roles bound to users/groups/service accounts) controls who can use them.

## The CD model: service, environment, infrastructure

| Entity | Answers | Contains |
|---|---|---|
| **Service** | *What* am I deploying? | Deployment type (Kubernetes, NativeHelm, ...), manifests (K8s YAML, Helm chart, Kustomize, OpenShift template), artifact sources, service variables |
| **Environment** | *Where, logically*? | Type `Production` or `PreProduction`, environment variables, overrides |
| **Infrastructure definition** | *Where, physically*? | Belongs to an environment; cluster connector, namespace, release name |
| **Overrides** | What differs per env/infra? | Values files, variables, manifests overriding the service per environment, infrastructure or service+environment |

The same service deploys to many environments; that is how Harness expresses **build once, deploy many**. `Production` vs `PreProduction` type matters for RBAC and policies (for example, only release managers can deploy to `Production`).

```yaml
service:
  name: shop-web
  identifier: shop_web
  serviceDefinition:
    type: Kubernetes
    spec:
      manifests:
        - manifest:
            identifier: web_manifests
            type: K8sManifest
            spec:
              store:
                type: Github
                spec:
                  connectorRef: org.github_shop
                  gitFetchType: Branch
                  branch: main
                  paths: [deploy/k8s]
              valuesPaths: [deploy/values.yaml]
      artifacts:
        primary:
          primaryArtifactRef: <+input>
          sources:
            - identifier: web_image
              type: DockerRegistry
              spec:
                connectorRef: org.artifactory_docker
                imagePath: shop/web
                tag: <+input>
---
infrastructureDefinition:
  name: prod-eu-ocp
  identifier: prod_eu_ocp
  environmentRef: prod
  deploymentType: Kubernetes
  type: KubernetesDirect
  spec:
    connectorRef: account.ocp_prod_eu
    namespace: shop-prod
    releaseName: release-<+INFRA_KEY>
```

In the manifests you reference Harness values via Go templating in the values file, e.g. `image: <+artifacts.primary.image>` inside `values.yaml`.

## Connectors

A connector stores how to reach a third-party system: Git providers, artifact registries, Kubernetes clusters, cloud providers, Jira, ServiceNow, secret managers, monitoring tools. A connector is executed either **through a delegate** (needed for anything on a private network) or, for some types, **through the Harness Platform** directly. Credentials in a connector are always references to secrets.

## Delegates

The **delegate** is a lightweight worker you install in your network (Kubernetes Deployment via Helm or manifest, or a Docker container). It makes **outbound-only HTTPS** connections to the Harness Manager, polls for tasks, and executes them locally: `kubectl apply`, `helm`, Git clones, calls to Artifactory, Vault or Prometheus. Nothing inbound to your network is required, which is why it fits locked-down OpenShift clusters.

Routing: tasks go to delegates that can reach the target; you control it with **delegate selectors** (tags) on connectors, steps, stages or pipelines. Typical topology: one delegate deployment (2+ replicas for HA) per cluster or network zone; production clusters get their own delegates so non-prod pipelines cannot touch them.

```bash
helm repo add harness-delegate https://app.harness.io/storage/harness-download/delegate-helm-chart/
helm upgrade -i ocp-prod-eu harness-delegate/harness-delegate-ng \
  --namespace harness-delegate-ng --create-namespace \
  --set delegateName=ocp-prod-eu \
  --set accountId=$ACCOUNT_ID --set delegateToken=$DELEGATE_TOKEN \
  --set managerEndpoint=https://app.harness.io \
  --set replicas=2
```

On OpenShift, the delegate's default image runs as root unless you pick the minimal/non-root variant or adjust the SCC; check the security context against your cluster policies.

## Secrets managers

Secrets are stored in a **secrets manager**: the Harness Built-in Secret Manager (backed by Google Cloud KMS), HashiCorp Vault, AWS Secrets Manager / KMS, Azure Key Vault, GCP Secret Manager, or a custom one. With external managers the delegate fetches the secret at runtime, so the value never needs to be stored in Harness. Reference in YAML with `<+secrets.getValue("org.npm_token")>`. Harness masks secret values in logs.

## Simulation: delegate task routing

```js run
const delegates = [
  { name: "ocp-dev-1", tags: ["ocp", "dev"], connected: true },
  { name: "ocp-prod-1", tags: ["ocp", "prod"], connected: true },
  { name: "ocp-prod-2", tags: ["ocp", "prod"], connected: false },
  { name: "build-farm", tags: ["docker", "ci"], connected: true },
];
function eligible(selectors) {
  return delegates.filter(d => d.connected && selectors.every(s => d.tags.includes(s))).map(d => d.name);
}
console.log("deploy to prod:", eligible(["ocp", "prod"]));
console.log("no selector:", eligible([]));
console.log("gpu task:", eligible(["gpu"]));
// Real Harness: with no selector a task may go to any delegate that passes capability checks
// (can it reach the URL?); with selectors it must match all of them. No eligible delegate -> task fails.
```

## Exercise: resolve scoped references

Implement `resolve(ref, ctx, store)` where `store` maps `"<scope>/<id>"` to values, scopes being `account`, `org:<orgId>` and `project:<orgId>/<projectId>`. A ref `account.x` resolves at account scope, `org.x` at the current org, bare `x` at the current project. Return the value or `"not found: <ref>"`.

```js exercise id=scoped-refs
function resolve(ref, ctx, store) {
  // TODO
  return `not found: ${ref}`;
}
const store = {
  "account/vault_prod": "vault connector (account)",
  "org:retail/dockerhub": "docker hub (retail org)",
  "project:retail/shop/github_shop": "github (shop project)",
};
const ctx = { org: "retail", project: "shop" };
console.log(resolve("account.vault_prod", ctx, store));
console.log(resolve("org.dockerhub", ctx, store));
console.log(resolve("github_shop", ctx, store));
console.log(resolve("dockerhub", ctx, store));
console.log(resolve("org.dockerhub", { org: "payments", project: "api" }, store));
```

```text expect id=scoped-refs
vault connector (account)
docker hub (retail org)
github (shop project)
not found: dockerhub
not found: org.dockerhub
```

```js solution id=scoped-refs
function resolve(ref, ctx, store) {
  let key;
  if (ref.startsWith("account.")) key = `account/${ref.slice(8)}`;
  else if (ref.startsWith("org.")) key = `org:${ctx.org}/${ref.slice(4)}`;
  else key = `project:${ctx.org}/${ctx.project}/${ref}`;
  return key in store ? store[key] : `not found: ${ref}`;
}
const store = {
  "account/vault_prod": "vault connector (account)",
  "org:retail/dockerhub": "docker hub (retail org)",
  "project:retail/shop/github_shop": "github (shop project)",
};
const ctx = { org: "retail", project: "shop" };
console.log(resolve("account.vault_prod", ctx, store));
console.log(resolve("org.dockerhub", ctx, store));
console.log(resolve("github_shop", ctx, store));
console.log(resolve("dockerhub", ctx, store));
console.log(resolve("org.dockerhub", { org: "payments", project: "api" }, store));
```

Note the fourth case: a bare id does **not** fall back to org or account scope. You must use the prefix.

## Interview check

**Q: Service vs environment vs infrastructure definition in Harness?**
> The service is what you deploy (manifests, artifact, variables). The environment is the logical target (prod, qa) with type Production/PreProduction and overrides. The infrastructure definition is the concrete cluster, connector and namespace inside an environment.

**Q: What is a delegate and why is it designed that way?**
> A worker you run inside your network that polls Harness over outbound HTTPS and executes tasks locally. No inbound firewall openings are needed, credentials and private endpoints stay inside your network, and you scale or isolate it per environment.

**Q: How do you stop a dev pipeline from deploying to the prod cluster?**
> Separate delegates for prod with selectors on the prod connector, connectors and environments scoped with RBAC (only certain groups can use Production environments), and OPA policies on pipelines.

**Q: Where do secrets live in Harness?**
> In a secrets manager: the built-in one or external ones like Vault, AWS Secrets Manager or Azure Key Vault. Entities reference secrets by identifier with scope prefixes; with external managers the delegate fetches values at runtime and logs mask them.

**Q: What does the `account.` / `org.` prefix mean on a connectorRef?**
> The scope of the referenced entity. No prefix means the current project. References do not fall back automatically to a higher scope.
