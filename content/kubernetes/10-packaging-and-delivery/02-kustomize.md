---
title: Kustomize bases, overlays and patches
description: Template-free customisation with bases and overlays, strategic merge vs JSON 6902 patches, generators with hash suffixes, images and replicas transformers, and Helm vs Kustomize.
minutes: 13
objectives:
  - Structure a base and per-environment overlays
  - Write strategic-merge and JSON patches
  - Explain configMapGenerator hash suffixes and why they trigger rollouts
  - Choose between Helm and Kustomize, or combine them
---

## Explain it like I'm 10

Kustomize customises Kubernetes YAML without templates. You keep a plain base, then overlays for each environment that patch only what differs, such as replica count or image tag.

Think of a school uniform. Everyone has the same base uniform. Each house adds its own badge and tie colour on top (overlay). You never redraw the whole uniform; you only describe the differences.

Tiny example: base has a Deployment with 1 replica and image shop:latest. The prod overlay sets replicas 4 and image shop:1.9. A strategic merge patch on containers matches by container name, so it changes just the "shop" container. A configMapGenerator makes "shop-config-7h2k9", with a hash suffix that changes when contents change, forcing Pods to roll.

Words to know:
- **Base**: shared, common manifests.
- **Overlay**: environment-specific changes on top of a base.
- **kustomization.yaml**: the file listing resources and changes.
- **Strategic merge patch**: a patch that understands lists like containers by name.
- **JSON 6902 patch**: precise add, replace or remove operations by path.
- **Generator**: creates ConfigMaps or Secrets with hash suffixes.
- **Transformer**: changes fields across resources, like images or replicas.

## Layout

```text
k8s/
  base/
    kustomization.yaml
    deployment.yaml
    service.yaml
  overlays/
    staging/kustomization.yaml
    prod/
      kustomization.yaml
      replicas-patch.yaml
```

```yaml
# base/kustomization.yaml
apiVersion: kustomize.config.k8s.io/v1beta1
kind: Kustomization
resources: [deployment.yaml, service.yaml]
labels:
  - pairs: { app.kubernetes.io/name: web }
    includeSelectors: true
configMapGenerator:
  - name: web-config
    literals: [API_BASE_URL=http://api]
```

```yaml
# overlays/prod/kustomization.yaml
apiVersion: kustomize.config.k8s.io/v1beta1
kind: Kustomization
namespace: shop-prod
resources: [../../base]
images:
  - name: registry.example.com/web
    newTag: "1.4.3"                 # CI bumps this line (kustomize edit set image)
replicas:
  - { name: web, count: 6 }
patches:
  - path: replicas-patch.yaml       # strategic merge patch
  - target: { kind: Deployment, name: web }
    patch: |-
      - op: add
        path: /spec/template/spec/containers/0/env/-
        value: { name: REGION, value: eu-west-1 }
configMapGenerator:
  - name: web-config
    behavior: merge
    literals: [API_BASE_URL=http://api.shop-prod.svc.cluster.local]
```

```bash
kubectl kustomize overlays/prod          # render (kustomize is built into kubectl since 1.14)
kubectl apply -k overlays/prod
```

* **Strategic merge patch** knows Kubernetes list semantics: containers merge **by `name`**, not by index.
* **JSON 6902 patch** uses explicit ops on paths (`add`, `replace`, `remove`), for precise or index-based edits.
* **Generators** append a **content hash** (`web-config-7g8k2m`) and rewrite references, so a config change creates a
  new name, changes the Pod template, and **rolls the Deployment**. Old ConfigMaps linger until pruned.

## Simulation: strategic merge on containers

**Simplification:** only the `containers` list uses merge-by-name. Other lists replace.

```js run
function smp(base, patch) {
  if (Array.isArray(base) && Array.isArray(patch) && patch.every(x => x && x.name)) {
    const out = base.map(b => { const p = patch.find(x => x.name === b.name); return p ? smp(b, p) : b; });
    for (const p of patch) if (!base.some(b => b.name === p.name)) out.push(p);
    return out;
  }
  if (typeof base === "object" && base && typeof patch === "object" && patch && !Array.isArray(patch)) {
    const out = { ...base };
    for (const [k, v] of Object.entries(patch)) out[k] = v === null ? undefined : smp(base[k], v);
    return out;
  }
  return patch;
}
const base = { spec: { replicas: 2, template: { spec: { containers: [
  { name: "web", image: "web:1.4.2", resources: { limits: { memory: "256Mi" } } },
  { name: "log-shipper", image: "fluent-bit:3.1" } ] } } } };
const patch = { spec: { replicas: 6, template: { spec: { containers: [
  { name: "web", resources: { limits: { memory: "512Mi" } } } ] } } } };
console.log(JSON.stringify(smp(base, patch).spec, null, 1));
```

The sidecar survives because containers merge by name. A plain JSON merge patch would have replaced the whole list.

## Exercise: generator hash

Kustomize names generated ConfigMaps `<name>-<hash>`, where the hash comes from the content. Implement a
deterministic content hash (FNV-1a 32-bit over the sorted `key=value` lines, base36, first 6 characters), then show
that the name changes only when data changes.

```js exercise id=kustomize-hash
function fnv1a(str) {
  // TODO: 32-bit FNV-1a: h = 0x811c9dc5; for each char code: h ^= c; h = Math.imul(h, 0x01000193) >>> 0
  return 0;
}
function generatedName(name, data) {
  // TODO
  return name;
}
const a = generatedName("web-config", { API_BASE_URL: "http://api", MODE: "prod" });
const b = generatedName("web-config", { MODE: "prod", API_BASE_URL: "http://api" });
const c = generatedName("web-config", { API_BASE_URL: "http://api-v2", MODE: "prod" });
console.log(a, a === b, a === c);
```

```text expect id=kustomize-hash
web-config-i5a6gr true false
```

```js solution id=kustomize-hash
function fnv1a(str) {
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
  return h;
}
function generatedName(name, data) {
  const body = Object.keys(data).sort().map(k => `${k}=${data[k]}`).join("\n");
  return `${name}-${fnv1a(body).toString(36).padStart(6, "0").slice(0, 6)}`;
}
const a = generatedName("web-config", { API_BASE_URL: "http://api", MODE: "prod" });
const b = generatedName("web-config", { MODE: "prod", API_BASE_URL: "http://api" });
const c = generatedName("web-config", { API_BASE_URL: "http://api-v2", MODE: "prod" });
console.log(a, a === b, a === c);
```

**Simplification:** real Kustomize hashes the JSON-encoded object with SHA-256 and encodes it differently. The
property, same content gives the same name, is what matters.

## Interview check

**Q: Helm vs Kustomize?**
> Helm is a templating and packaging tool with releases, rollback, hooks and a distribution format (charts in OCI registries). Kustomize is template-free: it patches plain YAML through overlays, is built into kubectl, and has no release state. Use Helm to distribute software to others. Kustomize is great for your own apps' per-environment differences. Many teams render third-party Helm charts and then Kustomize them, which Argo CD supports.

**Q: Strategic merge patch vs JSON patch?**
> Strategic merge understands Kubernetes merge keys, so it merges containers by name and env by name. JSON 6902 applies explicit operations at exact paths, which is precise but brittle to index changes.

**Q: Why does configMapGenerator add a hash suffix?**
> So the ConfigMap's name changes with its content. The Pod template references the new name, so the Deployment rolls automatically, and old Pods keep their old config until replaced, which gives safe rollbacks.

**Q: How does CI promote an image with Kustomize?**
> `kustomize edit set image registry/web=registry/web:1.4.3` (or a digest) in the overlay, commit, and let GitOps sync. Or let Argo CD Image Updater do it.

**Q: What are the downsides of Kustomize?**
> There are no variables or logic by design, so large matrices of environments get verbose. There is no release history or hooks. Patches against deep structures can be hard to read.
