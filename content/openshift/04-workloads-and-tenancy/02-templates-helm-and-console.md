---
title: Templates vs Helm, and the developer vs admin console
description: OpenShift Templates and oc process, Helm charts in the console, when to use which, and the console's perspectives.
minutes: 12
objectives:
  - Write and process an OpenShift Template with parameters
  - Compare Templates with Helm and Kustomize
  - Describe what the admin and developer views of the web console offer
---

## Explain it like I'm 10

There are several ways to install a set of related objects with one command. OpenShift Templates are an older OpenShift-only way using fill-in-the-blanks parameters. Helm charts are the widely used Kubernetes package format. The web console lets you browse and install both.

Think of party invitations. A Template is a printed invitation with blanks: "Dear ___, come at ___". You fill in the blanks and print. A Helm chart is a party kit from a shop, with versions, instructions and options. The console is the shop window where you choose.

Tiny example: "oc process -f template.yaml -p NAME=shop | oc apply -f -" fills NAME into every object and creates them. With Helm: "helm install shop ./chart --set replicas=3".

Words to know:
- **Template**: an OpenShift object with parameters that expands into other objects.
- **Parameter**: a blank to fill in, such as NAME.
- **oc process**: fills in a template's parameters.
- **Helm chart**: a versioned package of Kubernetes manifests.
- **Kustomize**: a tool that patches YAML without templates.
- **Console perspectives**: the Administrator and Developer views of the web console.

## OpenShift Templates

A **Template** (`template.openshift.io/v1`) is a list of objects with `${PARAM}` placeholders. It has no logic: no
loops, conditionals or release history.

```yaml
apiVersion: template.openshift.io/v1
kind: Template
metadata:
  name: web-app
parameters:
  - name: NAME
    required: true
  - name: REPLICAS
    value: "2"
  - name: DB_PASSWORD
    generate: expression
    from: "[a-zA-Z0-9]{16}"
objects:
  - apiVersion: apps/v1
    kind: Deployment
    metadata:
      name: ${NAME}
    spec:
      replicas: ${{REPLICAS}}       # ${{ }} keeps it a number, ${ } makes a string
      selector: { matchLabels: { app: "${NAME}" } }
      template:
        metadata: { labels: { app: "${NAME}" } }
        spec:
          containers:
            - name: web
              image: quay.io/acme/web:1.4
  - apiVersion: v1
    kind: Secret
    metadata: { name: "${NAME}-db" }
    stringData: { password: "${DB_PASSWORD}" }
```

```bash
oc process -f web-app.yaml -p NAME=shop -p REPLICAS=3 | oc apply -f -
oc new-app --template=web-app -p NAME=shop        # if the template is stored in the namespace or `openshift`
```

Templates in the `openshift` namespace appear in the developer catalog for everyone.

## Templates vs Helm vs Kustomize

| | Template | Helm 3 | Kustomize |
|---|---|---|---|
| Logic | parameter substitution only | Go templates (if/range), functions | patches/overlays, no templating |
| Release tracking, rollback | no | yes (`helm rollback`) | no (Git is history) |
| Portable to vanilla K8s | no | yes | yes (`kubectl apply -k`) |
| Generated values | `generate: expression` | `randAlphaNum` | generators |
| Lifecycle | maintenance mode in practice | Red Hat ships Helm and a Helm chart catalog | built into `oc`/`kubectl` |

OpenShift's console lists Helm charts from **HelmChartRepository** / **ProjectHelmChartRepository** CRs (the Red Hat
chart repo is configured by default), installs them as Helm releases, and shows history and rollback. In GitOps,
Argo CD renders Helm or Kustomize. Senior default: **Helm or Kustomize via GitOps**; keep Templates for legacy and
`oc new-app` catalog items.

## The web console

| Admin view (Administrator) | Developer view |
|---|---|
| Cluster settings, updates, ClusterOperators | Topology graph of apps, builds, routes |
| Nodes, MachineSets, MachineConfigPools | +Add: from Git, container image, Dockerfile, catalog, Helm, YAML |
| OperatorHub, installed operators | Pipelines, builds, Helm releases |
| Workloads, networking, storage, RBAC across projects | Observe: dashboards, metrics, alerts, events for the project |
| Monitoring alerts, silences | Project access (add users to project) |

In older 4.x releases these were two "perspectives" switched at the top-left. Starting with **4.19** the perspectives are
unified: every user sees all console features in one navigation, and the Developer perspective is no longer enabled by
default. A cluster-admin can re-enable it under Administration > Cluster Settings > Configuration > Console
(operator.openshift.io) > Customize > Perspectives. OpenShift Lightspeed (module 10) appears as a chat panel in the console.
The console is extended by operators through **ConsolePlugin** resources.

## Simulation: oc process

```js run
function processTemplate(tpl, params) {
  const values = {};
  for (const p of tpl.parameters) {
    if (params[p.name] !== undefined) values[p.name] = params[p.name];
    else if (p.value !== undefined) values[p.name] = p.value;
    else if (p.generate) values[p.name] = "GENERATED"; // real oc uses a random string
    else if (p.required) throw new Error(`template.parameters[${p.name}]: Required value`);
  }
  const text = JSON.stringify(tpl.objects)
    .replace(/"\$\{\{(\w+)\}\}"/g, (_, k) => values[k])      // ${{X}} -> raw JSON value
    .replace(/\$\{(\w+)\}/g, (_, k) => values[k]);            // ${X} -> inside string
  return JSON.parse(text);
}
const tpl = {
  parameters: [{ name: "NAME", required: true }, { name: "REPLICAS", value: "2" }, { name: "PW", generate: "expression" }],
  objects: [{ kind: "Deployment", metadata: { name: "${NAME}" }, spec: { replicas: "${{REPLICAS}}" } },
            { kind: "Secret", metadata: { name: "${NAME}-db" }, stringData: { password: "${PW}" } }],
};
console.log(processTemplate(tpl, { NAME: "shop", REPLICAS: "3" }));
try { processTemplate(tpl, {}); } catch (e) { console.log(e.message); }
```

## Exercise: string vs number substitution

Process the same template with `NAME=cart` and defaults. Print `typeof` the Deployment's `replicas` and the Secret's name,
space-separated.

```js exercise id=tpl-types
function processTemplate(tpl, params) {
  const values = {};
  for (const p of tpl.parameters) {
    if (params[p.name] !== undefined) values[p.name] = params[p.name];
    else if (p.value !== undefined) values[p.name] = p.value;
    else if (p.generate) values[p.name] = "GENERATED";
    else if (p.required) throw new Error(`template.parameters[${p.name}]: Required value`);
  }
  const text = JSON.stringify(tpl.objects)
    .replace(/"\$\{\{(\w+)\}\}"/g, (_, k) => values[k])
    .replace(/\$\{(\w+)\}/g, (_, k) => values[k]);
  return JSON.parse(text);
}
const tpl = {
  parameters: [{ name: "NAME", required: true }, { name: "REPLICAS", value: "2" }, { name: "PW", generate: "expression" }],
  objects: [{ kind: "Deployment", metadata: { name: "${NAME}" }, spec: { replicas: "${{REPLICAS}}" } },
            { kind: "Secret", metadata: { name: "${NAME}-db" }, stringData: { password: "${PW}" } }],
};
// TODO
```

```text expect id=tpl-types
number cart-db
```

```js solution id=tpl-types
function processTemplate(tpl, params) {
  const values = {};
  for (const p of tpl.parameters) {
    if (params[p.name] !== undefined) values[p.name] = params[p.name];
    else if (p.value !== undefined) values[p.name] = p.value;
    else if (p.generate) values[p.name] = "GENERATED";
    else if (p.required) throw new Error(`template.parameters[${p.name}]: Required value`);
  }
  const text = JSON.stringify(tpl.objects)
    .replace(/"\$\{\{(\w+)\}\}"/g, (_, k) => values[k])
    .replace(/\$\{(\w+)\}/g, (_, k) => values[k]);
  return JSON.parse(text);
}
const tpl = {
  parameters: [{ name: "NAME", required: true }, { name: "REPLICAS", value: "2" }, { name: "PW", generate: "expression" }],
  objects: [{ kind: "Deployment", metadata: { name: "${NAME}" }, spec: { replicas: "${{REPLICAS}}" } },
            { kind: "Secret", metadata: { name: "${NAME}-db" }, stringData: { password: "${PW}" } }],
};
const out = processTemplate(tpl, { NAME: "cart" });
console.log(typeof out[0].spec.replicas, out[1].metadata.name);
```

## Interview check

**Q: Templates vs Helm?**

> Templates are OpenShift-only parameter substitution with no logic or release history. Helm has templating logic,
> packaging, versioned releases and rollback, and runs anywhere. New work uses Helm or Kustomize, usually through GitOps.

**Q: What is the difference between `${X}` and `${{X}}` in a Template?**

> `${X}` substitutes into a string; `${{X}}` substitutes the raw value so it becomes a number or boolean in the JSON,
> needed for fields like `replicas`.

**Q: How does a team add its own Helm charts to the console catalog?**

> Create a ProjectHelmChartRepository in their namespace (or a cluster-scoped HelmChartRepository as admin) pointing at
> the chart repository URL.

**Q: What can a developer do in the console that an admin view does not emphasise?**

> Topology view, +Add from Git/image/Dockerfile/Helm, pipelines and builds, and project-scoped observe dashboards.
> The admin view focuses on cluster settings, nodes, operators, updates and RBAC.

**Q: Should production deploys be done through the console?**

> No. The console is good for exploring and debugging; production changes should flow through Git and a pipeline or
> Argo CD so they are reviewed, repeatable and auditable.
