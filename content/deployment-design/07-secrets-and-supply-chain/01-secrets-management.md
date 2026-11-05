---
title: Secrets management and rotation
description: Where secrets live, workload identity instead of stored keys, and rotation with no downtime.
minutes: 13
objectives:
  - Compare secret delivery patterns
  - Prefer short-lived identity to static keys
  - Rotate a secret using an overlap window
---

## Explain it like I'm 10

Secrets are things like passwords, API keys and certificates that must stay private. Secrets management is about where to keep them, how apps get them without storing long-lived keys, and how to change them regularly without causing downtime.

Think of a school with a key cupboard. Teachers do not keep copies of every key at home; they sign keys out when needed. Even better, some doors use a badge that proves who you are, so no key is needed at all. When a key might be copied, the lock is changed, but carefully, so nobody is locked out mid-lesson.

Tiny example: zero-downtime rotation of a database password: 1 create a second password so both work, 2 update the apps to use the new one, 3 check all apps have switched, 4 remove the old one.

Words to know:
- **Secret**: sensitive data like a password or key.
- **Secret store / vault**: a secure service that holds secrets.
- **Workload identity**: an app proves who it is to the cloud, with no stored key.
- **Long-lived key**: a credential that does not expire, risky if leaked.
- **Rotation**: replacing a secret with a new one.
- **Dual credentials**: two valid secrets during a switchover.

A Kubernetes Secret is base64, not encryption; enable encryption at rest and limit RBAC. Docker build secrets are in the Docker track (`09-security/04-secrets-handling`). The design question is the whole lifecycle.

| Pattern | How | Notes |
|---|---|---|
| External Secrets Operator | Syncs from a vault into K8s Secrets | Simple for apps; secret lands in etcd |
| Secrets Store CSI driver | Mounts at runtime | Avoids K8s Secret objects by default |
| Sealed Secrets / SOPS | Encrypted in Git | GitOps-friendly; rotation is manual |
| HashiCorp Vault dynamic secrets | Issues short-lived DB credentials | Best blast radius, more moving parts |

**The best secret is none.** Use workload identity: AWS IRSA or EKS Pod Identity, GCP Workload Identity, Azure Workload Identity, and GitHub or GitLab **OIDC** tokens for CI to obtain short-lived cloud credentials.

## Zero-downtime rotation

Accepting one key at a time means a flag day. Instead overlap: add the new credential, deploy consumers, retire the old. It is expand/contract again.

```js run
const accepted = new Set(["k1"]);
accepted.add("k2");            // expand
console.log([...accepted]);
accepted.delete("k1");         // contract, after all clients moved
console.log([...accepted]);
```

If a secret leaks: rotate first, then check audit logs; deleting a Git commit is not enough because it must be treated as compromised.

## Exercise: rotation safety

```js exercise id=rotate
// Steps: "add k", "client k" (clients now use k; must be accepted), "remove k".
// Return the index of the first unsafe step, or -1.
// Unsafe: client uses a key not accepted, or removing the key clients currently use.
function firstUnsafe(steps, start) {
  return -1; // TODO
}
console.log(firstUnsafe(["add b", "client b", "remove a"], "a"));
console.log(firstUnsafe(["client b"], "a"));
console.log(firstUnsafe(["add b", "remove a"], "a"));
```

```text expect id=rotate
-1
0
1
```

```js solution id=rotate
function firstUnsafe(steps, start) {
  const keys = new Set([start]); let client = start;
  for (let i = 0; i < steps.length; i++) {
    const [op, k] = steps[i].split(" ");
    if (op === "add") keys.add(k);
    else if (op === "client") { if (!keys.has(k)) return i; client = k; }
    else { if (k === client) return i; keys.delete(k); }
  }
  return -1;
}
console.log(firstUnsafe(["add b", "client b", "remove a"], "a"));
console.log(firstUnsafe(["client b"], "a"));
console.log(firstUnsafe(["add b", "remove a"], "a"));
```

## Interview check

**Q: How does CI deploy to AWS without stored keys?**
> OIDC federation: the CI issues a signed identity token, and AWS STS exchanges it for a short-lived role, constrained by repo and branch claims.

**Q: Are Kubernetes Secrets safe?**
> Only base64 by default. Enable encryption at rest, tighten RBAC, and consider external stores.

**Q: A key was committed to a public repo. What do you do?**
> Treat it as compromised: revoke and rotate immediately, review its use in audit logs, then clean history and add scanning.

**Q: How do apps pick up rotated secrets?**
> Reload mounted files, or restart via rollout. Env var secrets need a restart, so overlap the old and new.

**Q: Sealed Secrets or External Secrets?**
> Sealed Secrets keeps encrypted values in Git and needs no external service. External Secrets centralises rotation in a vault, which scales better.
