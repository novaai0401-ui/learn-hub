---
title: Helm charts, values, templating and releases
description: Chart layout, values precedence, Go templates and helpers, release storage and revisions, hooks, upgrade --atomic, OCI registries, and a tiny template renderer in JS.
minutes: 16
objectives:
  - Lay out a chart and explain Chart.yaml, values.yaml, templates and _helpers.tpl
  - Predict the final values from defaults, -f files and --set
  - Explain releases, revisions, rollback, hooks and where Helm stores state
  - Avoid common template pitfalls (quoting, indent, checksum annotations)
---

## Explain it like I'm 10

Helm is a package manager for Kubernetes. A chart is a package of templates, and you fill in values to produce the actual YAML. Helm also remembers each install as a release with numbered revisions, so you can upgrade or roll back.

Think of a cake-mix box. The box (chart) contains the recipe with blanks: "add ___ eggs, ___ flavour". You give your choices (values), and you get a real cake (manifests). Each time you bake with new choices, Helm writes the date and choices in a notebook (revision), so you can bake yesterday's version again.

Tiny example: chart default replicas 2. Your values file says 3. On the command line you add "--set replicas=5". The last one wins: 5. "helm upgrade --install shop ./chart --atomic" rolls back automatically if the upgrade fails. Charts can be stored in OCI registries like images.

Words to know:
- **Chart**: a Helm package of templates and default values.
- **values.yaml**: default settings for a chart.
- **Values precedence**: chart defaults, then values files, then --set.
- **Template / helper**: a Go template file / a reusable template snippet.
- **Release**: one installed instance of a chart.
- **Revision**: one numbered version of a release.
- **Hook**: a resource run at a lifecycle point, like pre-upgrade.
- **--atomic**: roll back if the upgrade fails.

## Chart layout

```text
web/
  Chart.yaml            # apiVersion: v2, name, version (chart), appVersion (app), dependencies
  values.yaml           # defaults
  values.schema.json    # optional JSON Schema validation of values
  templates/
    _helpers.tpl        # named templates (define/include): names, labels
    deployment.yaml
    service.yaml
    hpa.yaml
    NOTES.txt
  charts/               # vendored dependencies (helm dependency update)
```

```yaml
# templates/deployment.yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: {{ include "web.fullname" . }}
  labels: {{- include "web.labels" . | nindent 4 }}
spec:
  {{- if not .Values.autoscaling.enabled }}
  replicas: {{ .Values.replicaCount }}
  {{- end }}
  template:
    metadata:
      annotations:
        checksum/config: {{ include (print $.Template.BasePath "/configmap.yaml") . | sha256sum }}
    spec:
      containers:
        - name: web
          image: "{{ .Values.image.repository }}:{{ .Values.image.tag | default .Chart.AppVersion }}"
          env:
            - name: API_BASE_URL
              value: {{ .Values.apiBaseUrl | quote }}
          resources: {{- toYaml .Values.resources | nindent 12 }}
```

Notes: `replicas` is omitted when an HPA owns it, otherwise every `helm upgrade` resets the HPA's count. The
`checksum/config` annotation rolls Pods when config changes. Use `quote` for strings, because `"true"` vs `true` and
`0123` bite. `nindent` vs `indent` matters for YAML.

## Values precedence (lowest to highest)

```text
chart values.yaml  <  parent chart values (for subcharts)  <  -f a.yaml  <  -f b.yaml  <  --set / --set-string / --set-file
```

Maps are **deep-merged**. Lists are **replaced** wholesale. Setting a key to `null` deletes a default.

## Releases

```bash
helm upgrade --install web ./web -n shop -f values-prod.yaml --set image.tag=1.4.3 --atomic --timeout 5m
helm history web -n shop
helm rollback web 7 -n shop
helm template web ./web -f values-prod.yaml      # render locally, no cluster
helm diff upgrade web ./web -f values-prod.yaml  # plugin: show the diff before applying
helm push web-0.3.0.tgz oci://registry.example.com/charts
```

* Helm 3 has no Tiller. Release state lives in **Secrets** (`sh.helm.release.v1.web.v8`) in the release namespace,
  one per revision.
* `upgrade` does a 3-way merge between the old manifest, the live state and the new manifest.
* `--atomic` rolls back automatically if the upgrade fails or times out (it implies `--wait`).
* **Hooks** (`helm.sh/hook: pre-upgrade`, `post-install`...) run Jobs at lifecycle points, for example DB migrations.
* Helm does not upgrade CRDs in `crds/` after the first install. Manage CRDs separately.
* Helm 4 was released in November 2025 (server-side apply by default, a WASM plugin system). Helm 3 charts
  (`apiVersion: v2`) keep working.

## Simulation: values merge and rendering

**Simplification:** a toy subset of Go templates (`{{ .Values.x.y }}`, `| default`, `| quote`).

```js run
function deepMerge(a, b) {
  if (Array.isArray(b) || typeof b !== "object" || b === null) return b;
  const out = { ...a };
  for (const [k, v] of Object.entries(b)) out[k] = v === null ? undefined : deepMerge(a?.[k], v);
  return out;
}
function setFlag(obj, path, value) {
  const keys = path.split("."); let o = obj;
  keys.slice(0, -1).forEach(k => (o = o[k] ??= {}));
  o[keys.at(-1)] = value;
  return obj;
}
function render(tpl, ctx) {
  return tpl.replace(/\{\{\s*(.+?)\s*\}\}/g, (_, expr) => {
    const [path, ...pipes] = expr.split("|").map(s => s.trim());
    let v = path.slice(1).split(".").reduce((o, k) => o?.[k], ctx);
    for (const p of pipes) {
      if (p.startsWith("default ")) v = v ?? p.slice(8).replace(/"/g, "");
      if (p === "quote") v = JSON.stringify(String(v));
    }
    return v;
  });
}
const defaults = { replicaCount: 2, image: { repository: "web", tag: null }, apiBaseUrl: "http://api", tolerations: [{ key: "a" }] };
const prod = { replicaCount: 6, image: { repository: "registry.example.com/web" }, tolerations: [] };
let values = deepMerge(defaults, prod);
values = setFlag(values, "image.tag", "1.4.3");
console.log(values);
console.log(render('image: "{{ .Values.image.repository }}:{{ .Values.image.tag | default "latest" }}"\nreplicas: {{ .Values.replicaCount }}\nurl: {{ .Values.apiBaseUrl | quote }}', { Values: values }));
```

## Exercise: precedence

Merge, in order, `defaults`, `-f values-prod.yaml`, `-f values-eu.yaml`, then `--set resources.limits.memory=1Gi`.
Print the final `replicaCount`, `ingress.hosts` and `resources`.

```js exercise id=helm-precedence
function deepMerge(a, b) {
  // TODO: maps deep-merge, lists and scalars replace (this shallow merge is wrong)
  return { ...a, ...b };
}
const defaults = { replicaCount: 1, ingress: { enabled: false, hosts: ["web.local"] },
  resources: { requests: { cpu: "100m", memory: "256Mi" }, limits: { memory: "256Mi" } } };
const prod = { replicaCount: 4, ingress: { enabled: true, hosts: ["shop.example.com"] }, resources: { requests: { cpu: "500m" } } };
const eu = { ingress: { hosts: ["shop.example.eu", "eu.shop.example.com"] } };
const set = { resources: { limits: { memory: "1Gi" } } };
const v = [prod, eu, set].reduce(deepMerge, defaults);
console.log(v.replicaCount, JSON.stringify(v.ingress.hosts));
console.log(JSON.stringify(v.resources));
```

```text expect id=helm-precedence
4 ["shop.example.eu","eu.shop.example.com"]
{"requests":{"cpu":"500m","memory":"256Mi"},"limits":{"memory":"1Gi"}}
```

```js solution id=helm-precedence
function deepMerge(a, b) {
  if (Array.isArray(b) || typeof b !== "object" || b === null) return b;
  const out = { ...a };
  for (const [k, v] of Object.entries(b)) out[k] = deepMerge(a?.[k], v);
  return out;
}
const defaults = { replicaCount: 1, ingress: { enabled: false, hosts: ["web.local"] },
  resources: { requests: { cpu: "100m", memory: "256Mi" }, limits: { memory: "256Mi" } } };
const prod = { replicaCount: 4, ingress: { enabled: true, hosts: ["shop.example.com"] }, resources: { requests: { cpu: "500m" } } };
const eu = { ingress: { hosts: ["shop.example.eu", "eu.shop.example.com"] } };
const set = { resources: { limits: { memory: "1Gi" } } };
const v = [prod, eu, set].reduce(deepMerge, defaults);
console.log(v.replicaCount, JSON.stringify(v.ingress.hosts));
console.log(JSON.stringify(v.resources));
```

## Interview check

**Q: Where does Helm 3 store release state?**
> In Secrets in the release namespace, one per revision (`sh.helm.release.v1.<name>.v<N>`), holding the compressed rendered manifest and values. There is no Tiller.

**Q: How are values merged?**
> Chart defaults, then parent chart values, then each `-f` file in order, then `--set` flags. Maps deep-merge, lists replace entirely, and `null` removes a key.

**Q: My HPA keeps getting reset to 3 replicas on every deploy. Why?**
> The chart renders `spec.replicas`, so each upgrade sets it back. Omit `replicas` when autoscaling is enabled, as the standard chart template does.

**Q: How do you make Pods restart when a ConfigMap in the chart changes?**
> Add a `checksum/config` annotation on the Pod template with the sha256 of the rendered ConfigMap. The template changes, so the Deployment rolls.

**Q: What does `--atomic` do and why use it in CI?**
> It waits for resources to become ready and, on failure or timeout, rolls back to the previous revision. The pipeline fails cleanly and leaves the last good release running instead of a half-upgraded one.
