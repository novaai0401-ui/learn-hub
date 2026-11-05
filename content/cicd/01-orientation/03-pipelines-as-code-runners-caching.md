---
title: Pipelines as code, runners and caching
description: Why pipeline definitions live in Git, where builds actually execute, ephemeral vs persistent runners, and cache key design.
minutes: 12
objectives:
  - Explain the benefits and risks of pipelines as code
  - Compare ephemeral and persistent build executors
  - Design cache keys that are correct and give high hit rates
---

## Explain it like I'm 10

This lesson covers three practical ideas. Pipelines as code means the pipeline's instructions live in Git next to the app. Runners are the machines that actually do the work. Caching saves slow-to-make files so later runs are faster.

Think of a school science lab. The experiment instructions are printed in the textbook everyone shares, not scribbled on a teacher's private note, so changes are reviewed and dated. The lab benches are runners: some are wiped clean after every class (ephemeral), some keep leftovers from before (persistent). A shelf of pre-mixed solutions is the cache, labelled so you only reuse the right one.

Tiny example: the pipeline file is in .ci/pipeline.yaml and changes go through pull requests. Each job runs in a fresh container. The cache key is "deps-" plus a fingerprint of package-lock.json, so changing a dependency gives a new key instead of reusing stale files.

Words to know:
- **Pipelines as code**: pipeline definitions stored and reviewed in Git.
- **Runner / agent**: a machine or container that executes jobs.
- **Ephemeral runner**: created fresh for each job and destroyed after.
- **Persistent runner**: a long-lived machine reused across jobs.
- **Cache**: saved files reused to speed up later runs.
- **Cache key**: the label deciding when a cache can be reused.

## Pipelines as code

Every modern system stores the pipeline definition as a file in Git: `Jenkinsfile`, `.github/workflows/*.yml`, `.gitlab-ci.yml`, Tekton `Pipeline` manifests, and Harness pipelines through **Git Experience** (module 07). Benefits:

- Reviewed in PRs like application code, with history and blame.
- Branches can change the pipeline together with the code that needs the change.
- Reproducible: the pipeline for commit X is the one at commit X.

Risk: **anyone who can open a PR can change what the pipeline executes**. Platforms mitigate this by not exposing secrets to pipelines triggered from forks (GitHub Actions `pull_request` from forks gets a read-only token and no secrets), by requiring approval for first-time contributors, and by using templates the application team cannot edit (Harness templates, GitLab `include` of protected projects).

## Where the work runs

| Executor | Examples | Pros | Cons |
|---|---|---|---|
| Persistent VM agent | Jenkins agents, self-hosted runners | Warm caches, fast | State leaks between builds, drift, security risk |
| Ephemeral container/pod per build | Tekton TaskRun pod, Harness CI stage on Kubernetes build infra, GitLab Kubernetes executor | Clean, reproducible, scales to zero | Cold caches unless you add remote caching |
| Hosted cloud runner | GitHub-hosted runners, Harness Cloud | No ops | Less network access to private systems |

Ephemeral is the default answer for security and reproducibility. You win speed back with **remote caches** (dependency caches keyed by lockfile, container layer caches in a registry, Nx/Turborepo remote task caches, Gradle build cache).

## Cache keys

A cache is correct when **same key implies same content would have been produced**. Typical key:

```text
node-modules-${{ runner.os }}-${{ hashFiles('package-lock.json') }}
```

- Too coarse (just `node-modules`) - stale or incompatible dependencies restored.
- Too fine (include commit SHA) - never hits.
- Restore keys / fallback prefixes let you start from the nearest older cache and update it.

```js run
// Simplified hash for demonstration (not cryptographic).
const h = s => [...s].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7).toString(16);
const builds = [
  { os: "linux", lock: "react@18.3.1" },
  { os: "linux", lock: "react@18.3.1" },
  { os: "linux", lock: "react@19.0.0" },
  { os: "windows", lock: "react@19.0.0" },
];
const store = new Set();
for (const b of builds) {
  const key = `npm-${b.os}-${h(b.lock)}`;
  console.log(`${key} ${store.has(key) ? "HIT" : "MISS"}`);
  store.add(key);
}
```

## Exercise: restore with fallback prefixes

`restore(store, key, restoreKeys)` returns the exact key if present, otherwise the **most recently saved** entry whose key starts with the first matching restore prefix (in the order given), otherwise `null`. `store` is an array of keys in save order (oldest first).

```js exercise id=cache-restore
function restore(store, key, restoreKeys) {
  // TODO
  return null;
}
const store = ["npm-linux-aaa", "npm-linux-bbb", "npm-windows-ccc", "npm-linux-ddd"];
console.log(restore(store, "npm-linux-bbb", ["npm-linux-", "npm-"]));
console.log(restore(store, "npm-linux-zzz", ["npm-linux-", "npm-"]));
console.log(restore(store, "npm-mac-zzz", ["npm-mac-", "npm-"]));
console.log(restore(store, "pip-linux-1", ["pip-"]));
```

```text expect id=cache-restore
npm-linux-bbb
npm-linux-ddd
npm-linux-ddd
null
```

```js solution id=cache-restore
function restore(store, key, restoreKeys) {
  if (store.includes(key)) return key;
  for (const prefix of restoreKeys) {
    const hits = store.filter(k => k.startsWith(prefix));
    if (hits.length) return hits[hits.length - 1];
  }
  return null;
}
const store = ["npm-linux-aaa", "npm-linux-bbb", "npm-windows-ccc", "npm-linux-ddd"];
console.log(restore(store, "npm-linux-bbb", ["npm-linux-", "npm-"]));
console.log(restore(store, "npm-linux-zzz", ["npm-linux-", "npm-"]));
console.log(restore(store, "npm-mac-zzz", ["npm-mac-", "npm-"]));
console.log(restore(store, "pip-linux-1", ["pip-"]));
```

## Interview check

**Q: What is the security risk of pipelines as code, and how do you contain it?**
> A PR can change what runs with pipeline credentials. Contain it by withholding secrets from untrusted triggers, requiring approval for external contributors, using locked templates for privileged stages, and giving each stage least-privilege, short-lived credentials (OIDC instead of static keys).

**Q: Ephemeral vs persistent runners?**
> Ephemeral runners give clean, reproducible, isolated builds and scale elastically; they need remote caching to be fast. Persistent runners are fast but accumulate state and are a lateral-movement risk.

**Q: How do you design a dependency cache key?**
> Include everything that changes the output: OS/arch, tool version and the lockfile hash. Add prefix restore keys so a miss starts from a near cache. Never key on the commit SHA.

**Q: Why cache on lockfile and not package.json?**
> package.json ranges resolve to different versions over time; the lockfile pins the resolved tree, so it is the true input.

**Q: Can a cache make a build incorrect?**
> Yes, when the key omits an input (tool version, env var, platform) so incompatible content is restored. That is also why remote caches must be write-protected from untrusted builds (cache poisoning).
