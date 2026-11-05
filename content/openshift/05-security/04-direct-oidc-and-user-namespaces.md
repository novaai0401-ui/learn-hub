---
title: Direct OIDC authentication and user namespaces
description: Replacing the built-in OAuth server with an external OIDC provider (GA in 4.20), claim mappings and break-glass access, and user-namespace pods with restricted-v3.
minutes: 15
objectives:
  - Explain direct (external) OIDC authentication and what it removes from the cluster
  - Map token claims to usernames and groups, with prefixes that avoid collisions
  - Plan break-glass access before switching
  - Explain user namespaces, hostUsers false and the restricted-v3 SCC
---

## Explain it like I'm 10

Newer OpenShift versions let you skip the built-in login server and have the cluster trust an external identity provider directly through a standard called OIDC. This lesson also covers user namespaces, a safety feature where "root inside the container" is not root on the machine.

Think of a cinema that used to print its own tickets after checking your ID. Now it simply accepts tickets from a trusted booking website, reading the name and groups printed on them. A spare key is kept in a safe for emergencies if the website is down. Separately, user namespaces are like a play crown: you are king inside the play, but not in real life.

Tiny example: a token says email ana@acme.example and groups ["shop-devs"]. A claim mapping with the prefix "corp:" turns this into user "corp:ana@acme.example" in group "corp:shop-devs", so the names cannot clash with built-in ones. A pod with user namespaces and restricted-v3 runs as root inside but as an unprivileged user on the node.

Words to know:
- **OIDC**: OpenID Connect, a standard for login tokens.
- **External OIDC provider**: a service like Entra ID or Keycloak issuing tokens.
- **Claim**: a fact inside a token, like email or groups.
- **Claim mapping**: rules turning claims into usernames and groups.
- **Break-glass access**: emergency admin access if the provider fails.
- **User namespace**: maps container users to different host users.
- **restricted-v3**: an SCC designed for user-namespace pods.

## Two ways to log in

| | Built-in OAuth server (default) | Direct authentication (`type: OIDC`) |
|---|---|---|
| Who issues the token | OpenShift's OAuth server (`sha256~...` tokens) | Your IdP (Entra ID, Keycloak, Okta, Google...) issues a JWT; the kube-apiserver validates it |
| Identity providers | Many at once (LDAP, HTPasswd, OIDC, GitHub...) | **Exactly one** OIDC provider |
| `User`, `Group`, `Identity`, `OAuthClient` APIs | present | **removed**, with the OAuth server itself |
| Groups | OpenShift `Group` objects (LDAP sync) | Taken from a token claim on every request |
| Status | always available | Tech Preview through 4.19, **GA from OCP 4.20**; also used by ROSA HCP |

Why choose it: one place for MFA, token lifetime and revocation; group membership changes apply at next token
refresh without a sync job; fits a fleet where every cluster trusts the same IdP.

```yaml
apiVersion: config.openshift.io/v1
kind: Authentication
metadata:
  name: cluster
spec:
  type: OIDC
  webhookTokenAuthenticator: null        # must be null with type OIDC
  oidcProviders:
    - name: corp
      issuer:
        issuerURL: https://login.example.com/realms/corp
        audiences: [ocp-cli, ocp-console]
      claimMappings:
        username:
          claim: email
          prefixPolicy: Prefix
          prefix: { prefixString: "corp:" }
        groups:
          claim: groups
          prefix: "corp:"
  # oidcClients: one entry for the CLI (public client) and one for the console (with a clientSecret)
```

After saving, the kube-apiserver rolls out a new revision on every control-plane node (watch
`oc get co kube-apiserver`; 20+ minutes on large clusters). `oc login` then uses the `oc-oidc` exec plugin: it opens a
browser to the IdP and caches the token locally.

**Break-glass first.** If the IdP is down or mis-configured, nobody can log in. Before switching, keep a
certificate-based cluster-admin kubeconfig (the installer's `auth/kubeconfig`) in a vault, back up existing
`User`/`Group`/OAuth configuration, and test with one non-admin user. RoleBindings that name OpenShift groups must be
rewritten for the prefixed claim groups (`corp:team-a-devs`).

## Simulation: claims to identity

```js run
// What the kube-apiserver derives from a validated JWT with the mapping above.
function identity(claims, map) {
  const user = claims[map.username.claim];
  if (!user) return { error: `claim ${map.username.claim} missing: request is unauthenticated` };
  return {
    username: (map.username.prefix ?? "") + user,
    groups: (claims[map.groups.claim] ?? []).map(g => (map.groups.prefix ?? "") + g).concat("system:authenticated"),
  };
}
const map = { username: { claim: "email", prefix: "corp:" }, groups: { claim: "groups", prefix: "corp:" } };
console.log(identity({ sub: "7f3a", email: "alice@example.com", groups: ["team-a-devs"] }, map));
console.log(identity({ sub: "9b1c", groups: ["ops"] }, map));
```

Why the prefix matters: without it, an IdP group called `system:masters` or a user called `kube:admin` could collide
with built-in names. Prefixes put every external name in its own namespace.

## Exercise: does the RoleBinding still match?

A RoleBinding grants `edit` to the group `team-a-devs` (an old LDAP-synced name). After the switch, Alice's token has
`groups: ["team-a-devs"]` and the mapping uses the `corp:` prefix. Print `match` if any of her derived groups equals a
subject in `subjects`, otherwise `no match: rename to <first prefixed group>`.

```js exercise id=oidc-binding
const subjects = ["team-a-devs"];
const claims = { email: "alice@example.com", groups: ["team-a-devs"] };
// TODO: derive groups with the "corp:" prefix and compare with subjects
console.log("");
```

```text expect id=oidc-binding
no match: rename to corp:team-a-devs
```

```js solution id=oidc-binding
const subjects = ["team-a-devs"];
const claims = { email: "alice@example.com", groups: ["team-a-devs"] };
const groups = claims.groups.map(g => "corp:" + g);
console.log(groups.some(g => subjects.includes(g)) ? "match" : `no match: rename to ${groups[0]}`);
```

## User namespaces and restricted-v3

Arbitrary UIDs (lesson 2) keep containers off UID 0, but the UID is still a real host UID. **User namespaces** map
the container's UIDs onto an unprivileged host range, so even "root in the container" is a nobody on the node.
OpenShift 4.20 made user-namespace pods **GA** and added two SCCs designed for them: **`restricted-v3`** and
**`nested-container`** (for tools such as builds or Podman inside a pod).

```yaml
apiVersion: v1
kind: Pod
metadata:
  name: isolated
  annotations:
    openshift.io/required-scc: restricted-v3
spec:
  hostUsers: false          # request a new user namespace (Kubernetes default is true)
  containers:
    - name: app
      image: registry.example.com/team-a/app:1.4
```

* `restricted-v3` **requires** `hostUsers: false`. A pod pinned to it without that field is rejected with an error
  that the value must be false.
* Without pinning, normal SCC ordering applies: a pod that keeps `hostUsers: true` (the default) does not validate
  against restricted-v3 and is admitted by restricted-v2 as before.
* Caveats: some device plugins and volume types do not support user namespaces yet (vendors such as NVIDIA's GPU
  Operator document this), and files on shared volumes need idmapped mounts support from the storage.

```js run
// Admission against restricted-v3, simplified to the hostUsers rule.
function admitV3(pod) {
  if (pod.requiredScc === "restricted-v3" && pod.hostUsers !== false) return `${pod.name}: FORBIDDEN (restricted-v3: hostUsers must be false)`;
  if (pod.hostUsers === false) return `${pod.name}: restricted-v3`;
  return `${pod.name}: restricted-v2`;
}
console.log(admitV3({ name: "isolated", hostUsers: false, requiredScc: "restricted-v3" }));
console.log(admitV3({ name: "legacy" }));
console.log(admitV3({ name: "pinned-wrong", requiredScc: "restricted-v3" }));
```

## Interview check

**Q: What changes when you enable direct OIDC authentication?**

> The kube-apiserver validates JWTs from one external OIDC provider directly. The OAuth server and the `User`, `Group`,
> `Identity` and `OAuthClient` APIs are removed, groups come from a token claim, and `oc login` uses the `oc-oidc`
> exec plugin. It is GA from OpenShift 4.20.

**Q: What do you prepare before switching?**

> A certificate-based break-glass kubeconfig stored safely, a backup of existing users, groups and OAuth config,
> RoleBindings rewritten for the prefixed claim groups, and a test with a non-admin user. The rollout restarts the
> kube-apiserver on every control-plane node.

**Q: Why use username and group prefixes?**

> So external names cannot collide with built-in users and groups such as `system:masters` or `kube:admin`; every
> IdP name lands in its own prefix.

**Q: What does `hostUsers: false` give you that restricted-v2 does not?**

> A per-pod user namespace: container UIDs, including 0, map to an unprivileged host range, so a container breakout
> lands as an unprivileged host user. restricted-v2 only forces a non-root UID from the project range.

**Q: A pod with `openshift.io/required-scc: restricted-v3` is rejected. First check?**

> Whether the pod spec sets `hostUsers: false`; restricted-v3 requires it. Also that the SA may use restricted-v3 and
> that its volumes and devices support user namespaces.
