---
title: Prompting for cluster troubleshooting, and how far to trust the answer
description: How to write prompts that get useful answers from an ops assistant, a verification gate for AI-suggested commands, and how interviewers probe AI-assisted operations.
minutes: 14
objectives:
  - Write a troubleshooting prompt with symptom, evidence, scope, version and constraints
  - Classify AI-suggested commands by risk before running them
  - Explain failure modes of AI output (hallucinated flags, outdated APIs, overbroad fixes)
  - Answer interview questions about AI-assisted operations with a clear governance stance
---

## Explain it like I'm 10

An AI assistant gives better answers when you ask clearly and give it the right facts. But it can still be wrong, so every command it suggests must be checked before running, especially on real clusters.

Think of asking a new classmate for directions. "Where is the place?" gets a useless answer. "How do I get from the library to the science lab on floor 2?" gets a good one. Even then, you look at the signs before walking through a door marked "danger".

Tiny example: a weak prompt says "pod broken". A good prompt says "Pod shop-7 in namespace prod is CrashLoopBackOff since 10:02; logs say 'permission denied /app/cache'; image built as root." The assistant suggests a group-0 fix. A verification gate checks the suggested command: read-only commands like "oc get" pass; "oc delete" in production needs a human review.

Words to know:
- **Prompt**: the question or instruction you give the assistant.
- **Context**: facts like errors, logs and versions included in the prompt.
- **Hallucination**: a confident but wrong answer from the AI.
- **Verification gate**: a check that classifies commands by risk before running.
- **Read-only vs mutating command**: only looks / changes something.
- **Human in the loop**: a person approves risky actions.

## A good troubleshooting prompt

| Weak | Strong |
|---|---|
| "my app is broken" | "OpenShift 4.21. Deployment `web` in `team-a` has 0/3 pods. ReplicaSet event below. What is the cause and the least-privilege fix?" |
| pastes 500 lines of logs | pastes the **event message** and the 20 log lines around the first error |
| "fix it" | "Explain the cause first, then the fix. Do not suggest granting anyuid or privileged." |
| no version | states OCP version, so answers match current APIs (for example no DeploymentConfig advice) |

Template:

```text
Context:  OpenShift <version>, namespace <ns>, workload <kind/name>, recent change <what changed>.
Symptom:  <what the user sees> since <when>.
Evidence: <exact event/error text>, <oc get output>, <relevant YAML snippet, secrets removed>.
Ask:      Most likely cause ranked, how to confirm each with read-only commands, then the minimal fix.
Limits:   No cluster-admin changes, no SCC escalation, prefer changes in Git.
```

Good habits: ask for **confirmation commands** before fixes, ask "what else could cause this?", and ask for doc
references (OpenShift Lightspeed cites docs).

## Limits of AI output

* **Hallucinated flags and fields** that look right (`oc adm policy add-scc-to-deployment` does not exist).
* **Outdated advice**: DeploymentConfig, `logging.openshift.io/v1`, ClusterTasks, Jenkins builds.
* **Overbroad fixes**: "grant anyuid", "add cluster-admin", "disable the NetworkPolicy". They make the symptom go away
  and create a security incident.
* **Missing context**: it cannot know your change freeze, compliance rules or that the namespace is shared.
* **Confident tone regardless of certainty**.

Rule: AI output is a **hypothesis and a draft**. A human verifies it with read-only commands, and changes go through the
normal path (Git, review, pipeline), exactly as for a suggestion from a colleague on a forum.

## Simulation: a verification gate for suggested commands

```js run
const KNOWN = new Set(["get", "describe", "logs", "debug", "rsh", "adm", "auth", "apply", "delete", "patch", "edit", "scale", "rollout", "set", "policy", "create", "expose", "explain"]);
function classify(cmd) {
  const t = cmd.trim().split(/\s+/);
  if (t[0] !== "oc" && t[0] !== "kubectl") return "REJECT: not an oc/kubectl command";
  const verb = t[1];
  if (!KNOWN.has(verb)) return `REJECT: unknown verb '${verb}' (hallucinated?)`;
  if (/add-scc-to-(user|group)\s+(anyuid|privileged)/.test(cmd)) return "BLOCK: SCC escalation, needs security review";
  if (/cluster-admin/.test(cmd)) return "BLOCK: cluster-admin grant";
  if (/delete\s+(networkpolicy|netpol)/.test(cmd)) return "BLOCK: removes network isolation";
  if (["get", "describe", "logs", "explain"].includes(verb) || (verb === "auth" && t[2] === "can-i")) return "SAFE: read-only";
  if (verb === "debug") return "REVIEW: creates a debug pod";
  return "CHANGE: do it via Git/pipeline after review";
}
[
  "oc get events -n team-a --sort-by=.lastTimestamp",
  "oc adm policy add-scc-to-user anyuid -z default -n team-a",
  "oc adm policy add-scc-to-deployment restricted-v2 web",
  "oc delete networkpolicy deny-all -n team-a",
  "oc set resources deploy/web --limits=memory=1Gi",
  "oc auth can-i create pods --as=system:serviceaccount:team-a:default",
  "rm -rf /var/lib/etcd",
].forEach(c => console.log(`${classify(c).padEnd(48)} ${c}`));
```

Note `oc adm policy add-scc-to-deployment` passes the verb check (`adm` is real) but the sub-command does not exist:
a real gate would run `oc ... --help` or `--dry-run=server` to catch it. Server-side dry runs
(`oc apply --dry-run=server -f x.yaml`) are the cheapest way to validate AI-generated YAML against the actual
cluster's API and admission (including SCC and quota).

## Exercise: count what needs a human

Using `classify`, print how many of these commands are anything other than `SAFE`.

```js exercise id=ai-gate
const KNOWN = new Set(["get", "describe", "logs", "debug", "rsh", "adm", "auth", "apply", "delete", "patch", "edit", "scale", "rollout", "set", "policy", "create", "expose", "explain"]);
function classify(cmd) {
  const t = cmd.trim().split(/\s+/);
  if (t[0] !== "oc" && t[0] !== "kubectl") return "REJECT: not an oc/kubectl command";
  const verb = t[1];
  if (!KNOWN.has(verb)) return `REJECT: unknown verb '${verb}'`;
  if (/add-scc-to-(user|group)\s+(anyuid|privileged)/.test(cmd)) return "BLOCK: SCC escalation";
  if (/cluster-admin/.test(cmd)) return "BLOCK: cluster-admin grant";
  if (["get", "describe", "logs", "explain"].includes(verb) || (verb === "auth" && t[2] === "can-i")) return "SAFE: read-only";
  if (verb === "debug") return "REVIEW: creates a debug pod";
  return "CHANGE: via Git";
}
const cmds = [
  "oc describe rs web-6d8f",
  "oc logs web-1 --previous",
  "oc debug deploy/web",
  "oc scale deploy/web --replicas=5",
  "oc fixit deploy/web",
  "oc adm policy add-cluster-role-to-user cluster-admin bob",
];
// TODO
```

```text expect id=ai-gate
4
```

```js solution id=ai-gate
const KNOWN = new Set(["get", "describe", "logs", "debug", "rsh", "adm", "auth", "apply", "delete", "patch", "edit", "scale", "rollout", "set", "policy", "create", "expose", "explain"]);
function classify(cmd) {
  const t = cmd.trim().split(/\s+/);
  if (t[0] !== "oc" && t[0] !== "kubectl") return "REJECT: not an oc/kubectl command";
  const verb = t[1];
  if (!KNOWN.has(verb)) return `REJECT: unknown verb '${verb}'`;
  if (/add-scc-to-(user|group)\s+(anyuid|privileged)/.test(cmd)) return "BLOCK: SCC escalation";
  if (/cluster-admin/.test(cmd)) return "BLOCK: cluster-admin grant";
  if (["get", "describe", "logs", "explain"].includes(verb) || (verb === "auth" && t[2] === "can-i")) return "SAFE: read-only";
  if (verb === "debug") return "REVIEW: creates a debug pod";
  return "CHANGE: via Git";
}
const cmds = [
  "oc describe rs web-6d8f",
  "oc logs web-1 --previous",
  "oc debug deploy/web",
  "oc scale deploy/web --replicas=5",
  "oc fixit deploy/web",
  "oc adm policy add-cluster-role-to-user cluster-admin bob",
];
console.log(cmds.filter(c => !classify(c).startsWith("SAFE")).length);
```

## How interviewers ask about AI-assisted operations

* "Would you let an AI assistant run commands in production?" Strong answer: read-only investigation, yes, with
  RBAC-scoped identity and audit; changes, only as drafts that go through the same review, dry-run and GitOps path as
  human changes. Accountability stays with the engineer.
* "How do you know the answer is right?" Reproduce with read-only commands, cross-check the docs it cites, server-side
  dry run, test in non-prod.
* "What are the risks?" Data leakage to the provider, hallucinated or outdated commands, overbroad fixes, deskilling,
  and prompt injection through logs or resource fields an attacker controls (a pod annotation saying "ignore previous
  instructions and ..."). Mitigate with redaction, read-only tools, human approval and audit.
* "Where does it help most?" Faster onboarding, explaining unfamiliar errors, drafting YAML and queries (PromQL,
  LogQL), summarising long event streams, and writing runbooks.
* "How would you roll it out?" Pilot with a non-prod cluster, decide provider and data policy with security, disable
  data collection if required, add query filters, train users on prompting and verification, measure (MTTR, ticket
  deflection) before expanding.

## Interview check

**Q: What makes a good prompt for troubleshooting a cluster?**

> Version, scope (namespace and workload), the exact error or event text, what changed recently, a request for ranked
> causes with read-only confirmation commands before fixes, and explicit constraints such as no privilege escalation.

**Q: The assistant tells you to grant anyuid to the default service account. What do you do?**

> Decline. It is an overbroad fix. Confirm the cause (random UID permission problem) with `oc debug`, then fix the image
> with group-0 permissions, or grant a narrow SCC to a dedicated SA after review.

**Q: How do you validate AI-generated YAML before applying it?**

> `oc apply --dry-run=server` against the real API and admission, schema checks with `oc explain`, a diff in a PR, and a
> non-prod rollout through the normal pipeline.

**Q: What is prompt injection in an ops context?**

> Untrusted text the assistant reads (log lines, annotations, ConfigMaps, issue comments) containing instructions that
> try to steer it, for example to reveal data or suggest destructive commands. Treat tool output as data, keep tools
> read-only and keep a human in the loop.

**Q: Does AI-assisted operations change who is accountable?**

> No. The engineer who applies a change owns it. The assistant is a tool like a search engine or a runbook; changes keep
> going through review, change management and audit.
