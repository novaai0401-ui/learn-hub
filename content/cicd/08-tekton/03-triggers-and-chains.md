---
title: Tekton Triggers and Tekton Chains
description: EventListeners, interceptors, TriggerBindings and TriggerTemplates for webhook-driven runs, and Tekton Chains for signed provenance and SLSA.
minutes: 16
objectives:
  - Wire a GitHub webhook to a PipelineRun with Tekton Triggers
  - Explain interceptor filtering and payload binding
  - Describe what Tekton Chains signs and how provenance is verified
---

## Explain it like I'm 10

Tekton Triggers start pipelines automatically when events like Git pushes arrive. Tekton Chains watches finished runs and signs a record of what was built and how, which helps prove your software supply chain is trustworthy.

Triggers: like a school doorbell system. The listener hears the bell, a guard checks the visitor is genuine (interceptor), someone reads the visitor's details (binding), and a form is filled to start the right activity (template).

Chains: like a notary who watches you bake a cake and then stamps a certificate saying "baked at 10:00 from these ingredients by this kitchen".

Tiny example: GitHub sends a push event. The GitHub interceptor checks the signature; a CEL interceptor keeps only pushes to main. The binding extracts the commit id, and the template creates a PipelineRun. When it finishes, Chains signs the image and stores provenance next to it.

Words to know:
- **EventListener**: receives incoming events.
- **Interceptor**: validates or filters events (GitHub, CEL and others).
- **TriggerBinding**: pulls values out of the event.
- **TriggerTemplate**: creates resources using those values.
- **Tekton Chains**: signs TaskRun results and images.
- **Provenance**: a record of how an artifact was built.
- **SLSA**: a framework of levels for supply-chain security.

## Tekton Triggers

```text
GitHub webhook --> Route/Ingress --> EventListener (pod + Service)
                                         | interceptors: github (secret + event type), cel (filter/overlay)
                                         v
                                     TriggerBinding (payload -> params)
                                         v
                                     TriggerTemplate (creates PipelineRun with those params)
```

```yaml
apiVersion: triggers.tekton.dev/v1beta1
kind: EventListener
metadata: { name: shop-web-listener }
spec:
  serviceAccountName: pipeline-triggers
  triggers:
    - name: push-main
      interceptors:
        - ref: { name: github }
          params:
            - { name: secretRef, value: { secretName: github-webhook, secretKey: token } }
            - { name: eventTypes, value: ["push"] }
        - ref: { name: cel }
          params:
            - { name: filter, value: "body.ref == 'refs/heads/main'" }
            - name: overlays
              value: [{ key: short_sha, expression: "body.after.truncate(7)" }]
      bindings: [{ ref: shop-web-push }]
      template: { ref: shop-web-run }
---
apiVersion: triggers.tekton.dev/v1beta1
kind: TriggerBinding
metadata: { name: shop-web-push }
spec:
  params:
    - { name: git-url, value: $(body.repository.clone_url) }
    - { name: git-revision, value: $(body.after) }
    - { name: short-sha, value: $(extensions.short_sha) }
---
apiVersion: triggers.tekton.dev/v1beta1
kind: TriggerTemplate
metadata: { name: shop-web-run }
spec:
  params: [{ name: git-url }, { name: git-revision }, { name: short-sha }]
  resourcetemplates:
    - apiVersion: tekton.dev/v1
      kind: PipelineRun
      metadata: { generateName: shop-web-ci- }
      spec:
        pipelineRef: { name: shop-web-ci }
        params:
          - { name: git-url, value: $(tt.params.git-url) }
          - { name: git-revision, value: $(tt.params.git-revision) }
          - { name: image, value: quay.io/acme/shop-web:$(tt.params.short-sha) }
        workspaces:
          - name: source
            volumeClaimTemplate: { spec: { accessModes: [ReadWriteOnce], resources: { requests: { storage: 1Gi } } } }
```

Note the two substitution prefixes: `$(body.*)`, `$(header.*)`, `$(extensions.*)` in bindings, and `$(tt.params.*)` in templates. The GitHub interceptor validates the `X-Hub-Signature-256` HMAC, so random callers cannot start pipelines. Triggers' API is still `v1beta1` while Pipelines is `v1`.

## Tekton Chains

Chains is a controller that watches **completed TaskRuns and PipelineRuns**, then:

1. Builds **provenance** - an in-toto attestation in SLSA provenance format describing what was built (subjects: image digests from type-hinted results like `IMAGE_URL` + `IMAGE_DIGEST`, or `*_ARTIFACT_OUTPUTS`), from which sources, with which steps, images and params.
2. **Signs** it (and optionally the image) with keys stored in a Kubernetes Secret, KMS, or keyless via Sigstore Fulcio.
3. **Stores** it: in the OCI registry next to the image, in Tekton annotations, in Rekor transparency log, or elsewhere.

```bash
cosign generate-key-pair k8s://openshift-pipelines/signing-secrets
kubectl patch configmap chains-config -n openshift-pipelines -p='{"data":{
  "artifacts.taskrun.format": "in-toto",
  "artifacts.oci.storage": "oci",
  "artifacts.taskrun.storage": "oci",
  "transparency.enabled": "true"}}'
cosign verify-attestation --key cosign.pub --type slsaprovenance quay.io/acme/shop-web@sha256:9f2c...
```

```text
Sample output
Verification for quay.io/acme/shop-web@sha256:9f2c... --
The following checks were performed on each of these signatures:
  - The cosign claims were validated
  - The signatures were verified against the specified public key
```

Why it matters: Chains runs **outside** the build's pods and signs from the controller, so a compromised build step cannot forge provenance for something it did not produce. That is the property SLSA Build L3 asks for (hardened, isolated build platform with non-forgeable provenance); whether your installation meets L3 also depends on how isolated the controller and keys are.

A deploy-time admission controller (Sigstore policy-controller, Kyverno `verifyImages`, Red Hat Advanced Cluster Security / Enterprise Contract) then admits only images with valid signatures and provenance from your builder.

## Simulation: interceptor chain and binding

```js run
function handle(event, trigger) {
  for (const ic of trigger.interceptors) {
    const r = ic(event);
    if (!r.continue) return `rejected by ${r.name}: ${r.reason}`;
    event = { ...event, extensions: { ...event.extensions, ...(r.extensions || {}) } };
  }
  const params = Object.fromEntries(Object.entries(trigger.binding).map(([k, path]) => [k, path.split(".").reduce((o, p) => o?.[p], event)]));
  return `create PipelineRun with ${JSON.stringify(params)}`;
}
const github = e => e.headers["X-Hub-Signature-256"] === "sha256=valid" && e.headers["X-GitHub-Event"] === "push"
  ? { continue: true } : { continue: false, name: "github", reason: "bad signature or event type" };
const cel = e => e.body.ref === "refs/heads/main"
  ? { continue: true, extensions: { short_sha: e.body.after.slice(0, 7) } } : { continue: false, name: "cel", reason: "filter false" };
const trigger = { interceptors: [github, cel], binding: { "git-revision": "body.after", "short-sha": "extensions.short_sha" } };
const ok = { headers: { "X-Hub-Signature-256": "sha256=valid", "X-GitHub-Event": "push" }, body: { ref: "refs/heads/main", after: "4e1a9c27d0b1" } };
console.log(handle(ok, trigger));
console.log(handle({ ...ok, body: { ...ok.body, ref: "refs/heads/dev" } }, trigger));
console.log(handle({ ...ok, headers: { ...ok.headers, "X-Hub-Signature-256": "sha256=forged" } }, trigger));
```

## Exercise: extract Chains subjects

Chains finds artifacts from results with type hints. Implement `subjects(results)`: for each pair `<X>IMAGE_URL` + `<X>IMAGE_DIGEST` (same prefix `<X>`, possibly empty) emit `"<url>@<digest>"`; also for any result named `*ARTIFACT_OUTPUTS` whose value is an object `{ uri, digest }` emit `"<uri>@<digest>"`. Return sorted. Unpaired URLs are ignored.

```js exercise id=chains-subjects
function subjects(results) {
  // TODO
  return [];
}
console.log(subjects({
  IMAGE_URL: "quay.io/acme/shop-web:1.8.0",
  IMAGE_DIGEST: "sha256:9f2c",
  SIDECAR_IMAGE_URL: "quay.io/acme/proxy:2",
  SIDECAR_IMAGE_DIGEST: "sha256:11aa",
  ORPHAN_IMAGE_URL: "quay.io/acme/none:1",
  JAR_ARTIFACT_OUTPUTS: { uri: "maven:com.acme/cart-api@1.4.0", digest: "sha256:77bb" },
  version: "1.8.0",
}));
```

```text expect id=chains-subjects
[
  "maven:com.acme/cart-api@1.4.0@sha256:77bb",
  "quay.io/acme/proxy:2@sha256:11aa",
  "quay.io/acme/shop-web:1.8.0@sha256:9f2c"
]
```

```js solution id=chains-subjects
function subjects(results) {
  const out = [];
  for (const [k, v] of Object.entries(results)) {
    if (k.endsWith("IMAGE_URL")) {
      const d = results[k.slice(0, -"IMAGE_URL".length) + "IMAGE_DIGEST"];
      if (d) out.push(`${v}@${d}`);
    } else if (k.endsWith("ARTIFACT_OUTPUTS") && v && typeof v === "object") out.push(`${v.uri}@${v.digest}`);
  }
  return out.sort();
}
console.log(subjects({
  IMAGE_URL: "quay.io/acme/shop-web:1.8.0",
  IMAGE_DIGEST: "sha256:9f2c",
  SIDECAR_IMAGE_URL: "quay.io/acme/proxy:2",
  SIDECAR_IMAGE_DIGEST: "sha256:11aa",
  ORPHAN_IMAGE_URL: "quay.io/acme/none:1",
  JAR_ARTIFACT_OUTPUTS: { uri: "maven:com.acme/cart-api@1.4.0", digest: "sha256:77bb" },
  version: "1.8.0",
}));
```

## Interview check

**Q: Walk through how a GitHub push starts a Tekton pipeline.**
> The webhook hits a Route to the EventListener's Service; interceptors validate the HMAC signature and event type and a CEL filter checks the branch; a TriggerBinding maps payload fields to params; the TriggerTemplate creates a PipelineRun with those params.

**Q: How do you stop anyone on the internet from triggering builds?**
> Validate the webhook secret via the GitHub/GitLab interceptor, filter events with CEL, expose the listener only through a TLS Route, and give the EventListener's service account only permission to create PipelineRuns.

**Q: What does Tekton Chains produce?**
> Signed in-toto/SLSA provenance attestations (and optionally image signatures) for completed runs, stored in the OCI registry, Rekor or annotations, describing inputs, steps and output digests.

**Q: Why is controller-side signing better than signing in a pipeline step?**
> A build step that holds the signing key could sign anything, including tampered artifacts. Chains signs from a separate controller, based on what Tekton observed, so builds cannot forge provenance.

**Q: How is the provenance used at deploy time?**
> An admission policy (Sigstore policy-controller, Kyverno verifyImages, Enterprise Contract) verifies the signature and checks provenance fields such as builder identity and source repo before allowing the image to run.
