---
title: oc vs kubectl, and projects vs namespaces
description: The oc CLI and its OpenShift-only commands, and how projects add self-service tenancy on top of namespaces.
minutes: 12
objectives:
  - Use oc for login, new-project, new-app, rsh, debug and adm tasks
  - Explain what a project adds over a namespace
  - Configure self-provisioning and the project request template
---

## Explain it like I'm 10

oc is the command-line tool for OpenShift. It can do everything kubectl does, plus OpenShift-only things like logging in and starting builds. A project is OpenShift's friendly wrapper around a Kubernetes namespace, with extra rules that let users create their own spaces safely.

Think of a library card that also works at the swimming pool. kubectl is the library card; oc is the same card with extra powers. A project is like a locker you can request from the front desk: you get your own space, with your name on it and a few rules already set up.

Tiny example: "oc login" then "oc new-project shop-dev". OpenShift creates a namespace called shop-dev, makes you its admin, and applies the default template, for example a quota. "oc get pods" works exactly like kubectl.

Words to know:
- **oc**: OpenShift's command-line tool.
- **kubectl**: the standard Kubernetes command-line tool.
- **Namespace**: a named area inside a cluster that separates resources.
- **Project**: a namespace plus OpenShift metadata and self-service creation.
- **Project request**: asking the cluster to create a project for you.
- **Project template**: default objects added to every new project.

## oc is kubectl plus OpenShift

`oc` embeds the `kubectl` commands (`oc get`, `oc apply`, `oc logs` behave the same) and adds OpenShift ones:

| Command | What it does |
|---|---|
| `oc login https://api.cluster:6443` | Authenticates against the OAuth server and writes a token to kubeconfig |
| `oc whoami`, `oc whoami --show-token`, `oc whoami --show-console` | Who am I, my token, console URL |
| `oc new-project team-a` | Creates a **project** (via a ProjectRequest) and switches to it |
| `oc project team-a` | Switches current namespace |
| `oc new-app` | Creates BuildConfig/ImageStream/Deployment/Service from source, image or template |
| `oc expose svc/web` | Creates a Route |
| `oc start-build`, `oc logs -f bc/web` | Builds |
| `oc rsh pod/x`, `oc rsync` | Shell and file copy |
| `oc debug node/worker-0` then `chroot /host` | Debug pod on a node (the supported way to "ssh") |
| `oc debug deploy/web --as-root` | Copy of a pod with a shell for crash debugging |
| `oc adm policy add-scc-to-user`, `oc adm must-gather`, `oc adm upgrade`, `oc adm top` | Admin tasks |

```bash
oc new-app nodejs~https://github.com/sclorg/nodejs-ex --name=web
oc expose service/web
oc get route web
```

Sample output:

```text
--> Found image ... "openshift/nodejs" ...
--> Creating resources ...
    imagestream.image.openshift.io "web" created
    buildconfig.build.openshift.io "web" created
    deployment.apps "web" created
    service "web" created
NAME   HOST/PORT                                PATH   SERVICES   PORT       TERMINATION   WILDCARD
web    web-team-a.apps.mycluster.example.com           web        8080-tcp                 None
```

## Projects vs namespaces

A **project** is a namespace with OpenShift annotations and a self-service creation path:

* Regular users usually **cannot create Namespaces**, but can create **ProjectRequests** if they have the
  `self-provisioner` cluster role (granted to `system:authenticated:oauth` by default).
* The **project request template** (`oc adm create-bootstrap-project-template`, set in `project.config.openshift.io/cluster`
  `spec.projectRequestTemplate`) stamps out each new project with defaults: the requester as `admin`, plus whatever you
  add, typically a **ResourceQuota**, **LimitRange** and default **NetworkPolicy**.
* Annotations: `openshift.io/display-name`, `openshift.io/description`, `openshift.io/requester`, and the SCC ranges
  `openshift.io/sa.scc.uid-range`, `openshift.io/sa.scc.supplemental-groups`, `openshift.io/sa.scc.mcs` (module 05).
* `oc get projects` only lists projects you can see; `oc get namespaces` needs cluster-wide list rights.
* `openshift-*`, `kube-*` and `default` are reserved for the platform. Do not run apps there.

To stop free-for-all project creation:

```bash
oc adm policy remove-cluster-role-from-group self-provisioner system:authenticated:oauth
oc patch clusterrolebinding.rbac self-provisioners -p '{"metadata":{"annotations":{"rbac.authorization.kubernetes.io/autoupdate":"false"}}}'
```

The annotation stops the API server from restoring the binding on restart.

## Simulation: a project request

```js run
// What the project request template stamps out (simplified).
let nextBlock = 1000680000;
function requestProject(name, user, tpl) {
  const uidStart = nextBlock; nextBlock += 10000;
  return {
    namespace: name,
    annotations: {
      "openshift.io/requester": user,
      "openshift.io/sa.scc.uid-range": `${uidStart}/10000`,
    },
    rolebindings: [{ role: "admin", user }],
    objects: tpl.map(t => t.kind),
  };
}
const template = [{ kind: "ResourceQuota" }, { kind: "LimitRange" }, { kind: "NetworkPolicy" }];
console.log(requestProject("team-a", "alice", template));
console.log(requestProject("team-b", "bob", template).annotations["openshift.io/sa.scc.uid-range"]);
```

Real allocation is done by the cluster's namespace SCC allocation controller; the block size 10000 matches the
default.

## Exercise: can this user create a project?

Write `canCreate(user)` that returns `"project"` if the user's groups include a group bound to `self-provisioner`,
`"namespace"` if the user is `cluster-admin`, otherwise `"denied"`. Print the three results on one line, space-separated.

```js exercise id=selfprov
const selfProvisionerGroups = ["system:authenticated:oauth"];
const users = [
  { name: "alice", groups: ["system:authenticated", "system:authenticated:oauth"] },
  { name: "ops", groups: ["system:authenticated"], clusterAdmin: true },
  { name: "ci-bot", groups: ["system:authenticated"] },
];
function canCreate(u) {
  // TODO
  return "denied";
}
console.log(users.map(canCreate).join(" "));
```

```text expect id=selfprov
project namespace denied
```

```js solution id=selfprov
const selfProvisionerGroups = ["system:authenticated:oauth"];
const users = [
  { name: "alice", groups: ["system:authenticated", "system:authenticated:oauth"] },
  { name: "ops", groups: ["system:authenticated"], clusterAdmin: true },
  { name: "ci-bot", groups: ["system:authenticated"] },
];
function canCreate(u) {
  if (u.clusterAdmin) return "namespace";
  if (u.groups.some(g => selfProvisionerGroups.includes(g))) return "project";
  return "denied";
}
console.log(users.map(canCreate).join(" "));
```

## Interview check

**Q: What is the difference between a project and a namespace?**

> A project is a namespace plus OpenShift metadata and a self-service path: users with `self-provisioner` create
> ProjectRequests, and a project request template adds the requester as admin plus quotas, limit ranges and network
> policies. Namespaces themselves are usually admin-only.

**Q: How do you stop developers creating projects, or give every new project a quota?**

> Remove `self-provisioner` from `system:authenticated:oauth` and set the autoupdate annotation to false. For defaults,
> generate a bootstrap project template, add ResourceQuota/LimitRange/NetworkPolicy objects, and reference it in the
> cluster Project config.

**Q: How do you get a shell on an RHCOS node?**

> `oc debug node/<name>` then `chroot /host`. It starts a privileged pod on the node. SSH is possible with the install
> key but discouraged.

**Q: What does `oc new-app` create?**

> Depending on the input: an ImageStream, a BuildConfig (for source), a Deployment, and a Service; with a template it
> processes the template. It does not create a Route unless you `oc expose`.

**Q: Can you use kubectl against OpenShift?**

> Yes, it is conformant Kubernetes, and `kubectl` works for core and OpenShift resources (`kubectl get routes`). `oc`
> adds login via OAuth, builds, projects, debug, and adm commands.
