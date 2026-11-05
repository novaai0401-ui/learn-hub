---
title: ConfigMaps and Secrets
description: Injecting config as env vars or files, update propagation, why Secrets are only base64 by default, encryption at rest, RBAC on Secrets, and external secret managers.
minutes: 15
objectives:
  - Inject ConfigMaps and Secrets as env vars and as mounted files, and know which ones update live
  - Explain precisely why a Secret is not encrypted by default and what to do about it
  - Roll Pods on config change with a checksum annotation
  - Know External Secrets, Sealed Secrets and the CSI Secrets Store
---

## Explain it like I'm 10

ConfigMaps hold settings for your app, and Secrets hold sensitive values like passwords. Both can be given to containers as environment variables or as files. Secrets need extra care because, by default, they are only encoded, not encrypted.

Think of a classroom noticeboard (ConfigMap) where the timetable is pinned for anyone to read, and a locked drawer (Secret) for exam papers. But the default drawer lock is just a sticker saying "private": anyone who opens it can read the papers. Real protection means a proper lock (encryption at rest) and a strict list of who has keys (RBAC).

Tiny example: ConfigMap "shop-config" holds LOG_LEVEL=info, mounted as a file. Change it and the file updates in the Pod after a short delay, but environment variables only change after a restart. Secret "db" holds password "c2VjcmV0", which is just base64 for "secret".

Words to know:
- **ConfigMap**: non-secret key-value configuration.
- **Secret**: an object for sensitive values.
- **Environment variable vs mounted file**: fixed at start / can update while running.
- **base64**: an encoding anyone can reverse; not encryption.
- **Encryption at rest**: encrypting Secrets in etcd.
- **RBAC**: rules controlling who can read Secrets.
- **External secret manager**: a vault outside the cluster that feeds Secrets in.

## ConfigMap

```yaml
apiVersion: v1
kind: ConfigMap
metadata: { name: web-config }
data:
  API_BASE_URL: "http://api.shop.svc.cluster.local"
  FEATURE_FLAGS: "checkout-v2,dark-mode"
  application.yaml: |
    server:
      shutdown: graceful
    spring:
      lifecycle:
        timeout-per-shutdown-phase: 25s
```

```yaml
spec:
  containers:
    - name: web
      envFrom: [{ configMapRef: { name: web-config } }]       # every key becomes an env var
      env:
        - name: DB_PASSWORD
          valueFrom: { secretKeyRef: { name: db-creds, key: password } }
      volumeMounts:
        - { name: cfg, mountPath: /config, readOnly: true }
  volumes:
    - name: cfg
      configMap: { name: web-config, items: [{ key: application.yaml, path: application.yaml }] }
```

| Injection | Updates when the ConfigMap/Secret changes? |
|---|---|
| env / envFrom | **Never.** Env is fixed at container start, so the Pod must restart |
| volume mount | **Yes, eventually** (kubelet sync, up to about a minute). The app must re-read the file |
| volume with `subPath` | **Never** |

Size limit is **1 MiB** per object (the etcd value limit). `immutable: true` (GA 1.21) stops accidental edits and
reduces kubelet watch load.

**Next.js gotcha:** `NEXT_PUBLIC_*` variables are inlined into the client bundle at **build time**. Setting them in a
ConfigMap at runtime changes nothing in the browser. Serve runtime config from the server (an API route, or server
components reading `process.env` at request time) if one image must run in several environments.

**Rolling on change:** a ConfigMap edit does not change the Pod template, so there is no rollout. The standard fix is a
template annotation such as `checksum/config: <sha256 of the rendered ConfigMap>` (Helm), or Kustomize's
`configMapGenerator`, which appends a content hash to the name.

## Secrets: what they are and are not

```yaml
apiVersion: v1
kind: Secret
metadata: { name: db-creds }
type: Opaque
data:
  password: czNjcjN0        # base64("s3cr3t"): ENCODING, not encryption
stringData:
  username: app             # convenience: written as plain text, stored base64
```

Why a Secret is **not encrypted by default**:

1. `data` values are only **base64-encoded**, so anyone who can `get secrets` reads them.
2. In **etcd they are stored in plain text** unless the API server is started with an `EncryptionConfiguration`
   (`--encryption-provider-config`) using `aescbc`, `aesgcm`, `secretbox` or, best, **`kms` v2** (GA 1.29) with an
   external KMS. Managed clusters (EKS, GKE, AKS) often offer envelope encryption as an option. Check that it is on.
3. They sit decoded in memory on nodes (tmpfs) for Pods that use them, and anyone who can **create Pods** in the
   namespace can mount any Secret there. RBAC on `pods/create` is effectively Secret access.

So Secrets are a **delivery mechanism with access control**, not a vault. Harden them: encryption at rest with KMS,
tight RBAC (no `list`/`watch` on secrets for humans), audit logging, and `automountServiceAccountToken: false` where
not needed. Prefer an external source of truth:

* **External Secrets Operator:** syncs from Vault, AWS Secrets Manager, Azure Key Vault or GCP Secret Manager into
  Secrets.
* **Secrets Store CSI Driver:** mounts secrets directly from the vault as files.
* **Sealed Secrets / SOPS:** encrypt in Git so GitOps repos can hold them safely.

```js run
// minimal ASCII base64 (what `kubectl create secret` and `base64` do)
const A = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
const b64 = s => { let o = ""; for (let i = 0; i < s.length; i += 3) {
  const n = (s.charCodeAt(i) << 16) | ((s.charCodeAt(i + 1) || 0) << 8) | (s.charCodeAt(i + 2) || 0);
  o += A[n >> 18 & 63] + A[n >> 12 & 63] + (i + 1 < s.length ? A[n >> 6 & 63] : "=") + (i + 2 < s.length ? A[n & 63] : "="); } return o; };
const unb64 = s => { let o = "", bits = 0, acc = 0; for (const ch of s.replace(/=+$/, "")) {
  acc = (acc << 6) | A.indexOf(ch); bits += 6; if (bits >= 8) { bits -= 8; o += String.fromCharCode((acc >> bits) & 255); } } return o; };
const secret = { data: { password: b64("s3cr3t"), apiKey: b64("ak_live_123") } };
console.log(secret);
console.log("anyone with get secrets sees:", Object.fromEntries(Object.entries(secret.data).map(([k, v]) => [k, unb64(v)])));
```

## Exercise: does the Pod see the new value?

Given how a key is consumed, return whether an update to the ConfigMap becomes visible **without a Pod restart**.

```js exercise id=config-propagation
function liveUpdate(consumer) {
  // consumer: { kind: "env" | "envFrom" | "volume", subPath?: boolean, immutable?: boolean }
  // TODO
  return false;
}
const cases = [
  { kind: "env" }, { kind: "envFrom" }, { kind: "volume" },
  { kind: "volume", subPath: true }, { kind: "volume", immutable: true },
];
cases.forEach(c => console.log(JSON.stringify(c), liveUpdate(c)));
```

```text expect id=config-propagation
{"kind":"env"} false
{"kind":"envFrom"} false
{"kind":"volume"} true
{"kind":"volume","subPath":true} false
{"kind":"volume","immutable":true} false
```

```js solution id=config-propagation
function liveUpdate(consumer) {
  if (consumer.immutable) return false;          // cannot be updated at all; you create a new one
  return consumer.kind === "volume" && !consumer.subPath;
}
const cases = [
  { kind: "env" }, { kind: "envFrom" }, { kind: "volume" },
  { kind: "volume", subPath: true }, { kind: "volume", immutable: true },
];
cases.forEach(c => console.log(JSON.stringify(c), liveUpdate(c)));
```

## Interview check

**Q: Are Kubernetes Secrets secure?**
> Not by default. They are base64-encoded, stored unencrypted in etcd unless encryption at rest is configured, and readable by anyone with `get secrets` or with the right to create Pods in the namespace. Secure them with KMS encryption at rest, least-privilege RBAC and auditing, and ideally an external manager synced by External Secrets or the CSI driver.

**Q: I changed a ConfigMap and my app still sees the old value. Why?**
> It is consumed as env vars, which are fixed at start, or through `subPath`. Or the app read the file once at boot. Restart with `kubectl rollout restart`, or better, put a config checksum in the template so changes roll automatically.

**Q: How do you keep secrets in a GitOps repo?**
> Never in plain text. Use Sealed Secrets (encrypted with the controller's public key), SOPS with KMS or age, or keep only `ExternalSecret` references in Git and let the operator fetch the values from the vault.

**Q: env var or file for secrets?**
> Files are generally safer. Env vars leak into crash dumps, `/proc/<pid>/environ`, child processes and debug endpoints such as Spring's `/actuator/env` if exposed. Files can also rotate without a restart.

**Q: `NEXT_PUBLIC_API_URL` set in a ConfigMap does not change in the browser. Why?**
> `NEXT_PUBLIC_` variables are inlined at `next build`. The runtime environment only affects server-side code. Build per environment, or expose runtime config from the server.
