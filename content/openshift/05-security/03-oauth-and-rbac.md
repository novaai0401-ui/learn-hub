---
title: OAuth, identity providers and RBAC specifics
description: The built-in OAuth server, identity providers and mapping methods, kubeadmin, groups, and OpenShift's RBAC conventions.
minutes: 14
objectives:
  - Configure an identity provider in the cluster OAuth resource
  - Explain users, identities, groups and mappingMethod
  - Use default roles (admin, edit, view, cluster-admin) and oc adm policy
  - Check permissions with oc auth can-i and who-can
---

## Explain it like I'm 10

OpenShift has a built-in login service (an OAuth server) that connects to your company's identity system, so people log in with their usual accounts. RBAC (role-based access control) then decides what each logged-in person may do.

Think of a theme park. At the gate (OAuth server) you show an ID from any approved place, like your school card, and get a park wristband. Inside, signs on each ride say which wristband colours may enter (RBAC). Groups are like whole school classes given the same colour at once.

Tiny example: the OAuth server is configured with an LDAP identity provider. Ana logs in with her company password and becomes user "ana". The group "shop-devs" has the "edit" role in project "shop", so Ana can create pods there but cannot change who has access, which needs "admin".

Words to know:
- **OAuth server**: OpenShift's built-in service issuing login tokens.
- **Identity provider (IdP)**: where users are checked, like LDAP or GitHub.
- **Mapping method**: how an outside identity links to an OpenShift user.
- **kubeadmin**: the temporary first admin, to be removed after setup.
- **Role / ClusterRole**: a set of permissions in one namespace / cluster-wide.
- **RoleBinding**: gives a role to a user or group.
- **view / edit / admin**: common built-in roles.

## The OAuth server

OpenShift runs its own OAuth 2.0 server (`oauth-openshift` pods in `openshift-authentication`, managed by the
authentication operator). `oc login` and the console get **OAuth access tokens** from it (prefixed `sha256~`).
Service accounts use their own (bound, projected) tokens.

Identity providers are set on the cluster-scoped `OAuth` resource named `cluster`:

```yaml
apiVersion: config.openshift.io/v1
kind: OAuth
metadata:
  name: cluster
spec:
  identityProviders:
    - name: corp-sso
      mappingMethod: claim
      type: OpenID
      openID:
        clientID: openshift
        clientSecret: { name: corp-sso-secret }   # Secret in openshift-config
        issuer: https://sso.example.com/realms/corp
        claims:
          preferredUsername: [preferred_username]
          email: [email]
          groups: [groups]
    - name: local
      mappingMethod: claim
      type: HTPasswd
      htpasswd:
        fileData: { name: htpass-secret }
  tokenConfig:
    accessTokenMaxAgeSeconds: 86400
```

Provider types: **HTPasswd, LDAP, Keystone, BasicAuth, RequestHeader, GitHub, GitLab, Google, OpenID Connect**.

Objects created on login:

| Object | Meaning |
|---|---|
| `Identity` | `<provider>:<provider user id>` |
| `User` | the OpenShift user, `oc get users` |
| `UserIdentityMapping` | links them |
| `Group` | OpenShift groups; synced from LDAP with `oc adm groups sync`, or from OIDC group claims |

**mappingMethod**: `claim` (default; fail if the username already maps to another provider's identity), `lookup`
(users must be pre-created), `add` (link several identities to one user), `generate` (append a number on collision).

**kubeadmin** is a temporary bootstrap user. After configuring an IdP and granting someone `cluster-admin`, remove it:
`oc delete secret kubeadmin -n kube-system`.

**External OIDC.** *Direct authentication* lets the API server trust an external OIDC provider (Entra ID,
Keycloak, Okta) directly, bypassing the built-in OAuth server. It was Technology Preview through 4.19 and is **GA from
OCP 4.20** (also available on ROSA HCP). When enabled, the OAuth server and the `User`/`Group`/`OAuthClient` APIs go
away, so keep a break-glass kubeconfig (certificate-based) for when the IdP is down.

## RBAC, OpenShift flavour

Kubernetes RBAC applies unchanged. OpenShift adds conventions:

| Role | Grants |
|---|---|
| `cluster-admin` | everything |
| `admin` (in a project) | manage everything in the project including RoleBindings, not quota/limits |
| `edit` | create/modify most objects, not Roles/RoleBindings |
| `view` | read-only, no Secrets |
| `self-provisioner` | create projects |
| `basic-user` | get info about self and projects |
| `cluster-reader` | read-only cluster-wide |
| `system:image-puller` / `system:image-builder` | registry pull / push |
| `system:openshift:scc:<name>` | `use` an SCC |

Virtual groups: `system:authenticated`, `system:authenticated:oauth` (users who logged in through OAuth),
`system:unauthenticated`, `system:serviceaccounts`, `system:serviceaccounts:<ns>`.

```bash
oc adm policy add-role-to-user edit alice -n team-a
oc adm policy add-role-to-group view devs -n team-a
oc adm policy add-cluster-role-to-group cluster-reader sre
oc auth can-i create deployments -n team-a --as=alice
oc adm policy who-can delete pods -n team-a
oc get rolebindings -n team-a -o wide
```

## Simulation: RBAC evaluation

```js run
const roles = {
  view: [{ verbs: ["get", "list", "watch"], resources: ["pods", "services", "routes", "deployments"] }],
  edit: [{ verbs: ["get", "list", "watch", "create", "update", "patch", "delete"], resources: ["pods", "services", "routes", "deployments", "secrets"] }],
  admin: [{ verbs: ["*"], resources: ["*"] }],
};
const bindings = [
  { ns: "team-a", role: "edit", subject: { kind: "User", name: "alice" } },
  { ns: "team-a", role: "view", subject: { kind: "Group", name: "devs" } },
  { ns: "*", role: "view", subject: { kind: "Group", name: "sre" } },  // cluster role binding
];
const users = { alice: ["devs", "system:authenticated:oauth"], bob: ["devs"], carol: ["sre"] };
function canI(user, verb, resource, ns) {
  const groups = users[user] ?? [];
  return bindings.some(b => (b.ns === "*" || b.ns === ns) &&
    ((b.subject.kind === "User" && b.subject.name === user) || (b.subject.kind === "Group" && groups.includes(b.subject.name))) &&
    roles[b.role].some(r => (r.verbs.includes("*") || r.verbs.includes(verb)) && (r.resources.includes("*") || r.resources.includes(resource))));
}
const checks = [["alice", "delete", "pods", "team-a"], ["bob", "delete", "pods", "team-a"], ["bob", "get", "secrets", "team-a"], ["carol", "list", "routes", "team-z"], ["alice", "get", "pods", "team-b"]];
checks.forEach(c => console.log(`oc auth can-i ${c[1]} ${c[2]} -n ${c[3]} --as=${c[0]}:`, canI(...c) ? "yes" : "no"));
```

RBAC is purely additive (no deny rules), which this simulation reflects.

## Exercise: who can?

Using the same data, print the sorted list of users who can `delete` `pods` in `team-a`, comma-separated
(like `oc adm policy who-can`).

```js exercise id=who-can
const roles = {
  view: [{ verbs: ["get", "list", "watch"], resources: ["pods", "services", "routes", "deployments"] }],
  edit: [{ verbs: ["get", "list", "watch", "create", "update", "patch", "delete"], resources: ["pods", "services", "routes", "deployments", "secrets"] }],
  admin: [{ verbs: ["*"], resources: ["*"] }],
};
const bindings = [
  { ns: "team-a", role: "edit", subject: { kind: "User", name: "alice" } },
  { ns: "team-a", role: "view", subject: { kind: "Group", name: "devs" } },
  { ns: "*", role: "view", subject: { kind: "Group", name: "sre" } },
  { ns: "team-a", role: "admin", subject: { kind: "Group", name: "sre" } },
];
const users = { alice: ["devs"], bob: ["devs"], carol: ["sre"], dave: [] };
// TODO
```

```text expect id=who-can
alice,carol
```

```js solution id=who-can
const roles = {
  view: [{ verbs: ["get", "list", "watch"], resources: ["pods", "services", "routes", "deployments"] }],
  edit: [{ verbs: ["get", "list", "watch", "create", "update", "patch", "delete"], resources: ["pods", "services", "routes", "deployments", "secrets"] }],
  admin: [{ verbs: ["*"], resources: ["*"] }],
};
const bindings = [
  { ns: "team-a", role: "edit", subject: { kind: "User", name: "alice" } },
  { ns: "team-a", role: "view", subject: { kind: "Group", name: "devs" } },
  { ns: "*", role: "view", subject: { kind: "Group", name: "sre" } },
  { ns: "team-a", role: "admin", subject: { kind: "Group", name: "sre" } },
];
const users = { alice: ["devs"], bob: ["devs"], carol: ["sre"], dave: [] };
function canI(user, verb, resource, ns) {
  const groups = users[user] ?? [];
  return bindings.some(b => (b.ns === "*" || b.ns === ns) &&
    ((b.subject.kind === "User" && b.subject.name === user) || (b.subject.kind === "Group" && groups.includes(b.subject.name))) &&
    roles[b.role].some(r => (r.verbs.includes("*") || r.verbs.includes(verb)) && (r.resources.includes("*") || r.resources.includes(resource))));
}
console.log(Object.keys(users).filter(u => canI(u, "delete", "pods", "team-a")).sort().join(","));
```

## Interview check

**Q: How does login work on OpenShift?**

> The built-in OAuth server authenticates the user against a configured identity provider (OIDC, LDAP, HTPasswd...),
> creates or maps User and Identity objects per the mappingMethod, and issues an OAuth access token used as a bearer
> token against the API server.

**Q: What is kubeadmin and what should you do with it?**

> A bootstrap cluster-admin created by the installer. Configure a real IdP, grant cluster-admin to a named group, then
> delete the `kubeadmin` secret in `kube-system`.

**Q: How do you give a team rights in its project only?**

> RoleBindings in that namespace to the `admin`, `edit` or `view` cluster roles for an OpenShift group synced from
> LDAP/OIDC: `oc adm policy add-role-to-group edit team-a-devs -n team-a`.

**Q: What does mappingMethod claim do if two IdPs return the same username?**

> The second login fails because that User is already mapped to another identity. Use `add` to deliberately link
> identities, or `generate` to create a distinct user name.

**Q: How do you debug "forbidden" errors?**

> `oc auth can-i <verb> <resource> --as=<user> -n <ns>`, `oc adm policy who-can`, inspect RoleBindings, and for service
> accounts use `--as=system:serviceaccount:<ns>:<sa>`. Remember RBAC is additive; there is no deny.
