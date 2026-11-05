---
title: The Red Hat Lightspeed family
description: What OpenShift Lightspeed, Ansible Lightspeed with IBM watsonx Code Assistant, RHEL Lightspeed and the Insights-to-Lightspeed rename each are, with dates and status.
minutes: 12
objectives:
  - Say what each Lightspeed product does and where it runs
  - State GA dates and status with sources
  - Explain the shared design (RAG over Red Hat docs plus an LLM) and its implications
---

## Explain it like I'm 10

"Lightspeed" is the name Red Hat uses for its AI assistant products. There are several: one for OpenShift, one for writing Ansible automation, and one for Red Hat Enterprise Linux. This lesson explains what each is and what they share.

Think of a family of helpful librarians in different libraries. One knows all about OpenShift, one helps you write Ansible playbooks, one knows RHEL. They all work the same way: when you ask a question, they first fetch relevant pages from trusted official books, then answer using those pages.

Tiny example: you ask OpenShift Lightspeed "why is my pod pending?" It searches Red Hat's documentation for scheduling problems, adds the best passages to your question, and the language model writes an answer pointing to likely causes like insufficient CPU.

Words to know:
- **OpenShift Lightspeed**: an AI assistant inside the OpenShift console.
- **Ansible Lightspeed**: an AI assistant for writing Ansible content, using IBM watsonx Code Assistant.
- **RHEL Lightspeed**: AI help for Red Hat Enterprise Linux tasks.
- **LLM**: a large language model that generates text.
- **Retrieval (RAG)**: fetching relevant documents and giving them to the model.
- **Insights**: Red Hat's older analytics service, partly renamed under Lightspeed.

> **Assumption.** This module interprets "Lightspeed" as Red Hat's generative-AI assistant brand. Product names and
> status change quickly: the facts below were checked in October 2026 against Red Hat sources. Re-check the release
> notes before quoting a version in an interview.

## The products

| Product | Where | What it does | Status (source) |
|---|---|---|---|
| **Red Hat OpenShift Lightspeed** | Chat panel in the OpenShift web console, installed by an operator | Answers OpenShift questions grounded in product docs (RAG), explains and drafts YAML, helps troubleshoot with context you attach (YAML, events, logs); optional *cluster interaction* lets it query the cluster through an MCP server with the user's own token (read-only in 1.0; read and write with human approval from 1.1) | Tech Preview 2024; **GA announced at Red Hat Summit, 20 May 2025**, availability June 2025, docs version 1.0 (Business Wire press release; OLS 1.0 docs). Cluster interaction is **Technology Preview** in the 1.0 docs |
| **Red Hat Ansible Lightspeed with IBM watsonx Code Assistant** | VS Code Ansible extension, plus an intelligent assistant chat in the Ansible Automation Platform UI | Generates Ansible tasks and playbooks from natural language, explains content, cites training sources; the AAP intelligent assistant helps admins install, configure and troubleshoot AAP | Coding assistant GA **1 November 2023** (Tech Preview at AnsibleFest, May 2023); on-premise deployment supported on AAP 2.4+; intelligent assistant in recent AAP releases (2.5+ docs) (Red Hat developer and AAP docs) |
| **RHEL Lightspeed (command-line assistant)** | `c` command on RHEL hosts | Answers Linux/RHEL questions in the terminal, can take piped command output or files as context | Package `command-line-assistant` on **RHEL 10.0 and 9.6+**, needs an active subscription and outbound HTTPS to Red Hat; an offline developer preview for Satellite customers exists (Red Hat blogs) |
| **Red Hat Lightspeed (formerly Red Hat Insights)** | Hybrid Cloud Console, Satellite | Fleet analytics: advisor recommendations, vulnerability, patch, compliance, planning, now with AI features | **Insights renamed Red Hat Lightspeed on 4 November 2025** (Red Hat blog), gradual rename through 2026; no customer action required (Red Hat blog) |

Two things to keep separate in an interview:

* **OpenShift Lightspeed** is the in-console assistant for *operating and developing on OpenShift*.
* **Red Hat Lightspeed** (ex-Insights) is the *fleet-management SaaS* brand. The insights operator on clusters that
  sends telemetry to it existed long before the AI features.

## The shared design

```text
user question (+ attached context)
   -> service: redact with query filters, add system prompt and guardrails
   -> retrieve relevant chunks from a vector index of Red Hat product docs (RAG)
   -> [optional tools: read cluster state via an MCP server]
   -> LLM provider you configured (OpenShift Lightspeed) or Red Hat/IBM hosted models (Ansible/RHEL)
   -> answer with references
```

Implications:

* Answers are **grounded** in docs for the product version, which reduces but does not eliminate hallucination.
* Your question and attached context **leave the cluster** to the LLM provider, unless you run the model yourself
  (module 10/02).
* The assistant is **advisory**. It proposes; a human (or a reviewed pipeline) applies.

## Simulation: retrieval in miniature

```js run
// Toy RAG: score doc chunks by keyword overlap, return the top 2 as context.
const chunks = [
  { id: "routes-tls", text: "edge passthrough reencrypt route tls termination router certificate" },
  { id: "scc", text: "security context constraints restricted-v2 anyuid uid range pod forbidden" },
  { id: "registry", text: "image registry imagepullbackoff system:image-puller imagestream" },
  { id: "upgrade", text: "update channel stable eus cluster version operator upgrade" },
];
const tokens = s => s.toLowerCase().split(/[^a-z0-9:-]+/).filter(Boolean);
function retrieve(q, k = 2) {
  const qt = new Set(tokens(q));
  return chunks.map(c => ({ id: c.id, score: tokens(c.text).filter(t => qt.has(t)).length }))
    .filter(c => c.score > 0).sort((a, b) => b.score - a.score || a.id.localeCompare(b.id)).slice(0, k);
}
console.log(retrieve("pod forbidden unable to validate against any security context constraint uid"));
console.log(retrieve("ImagePullBackOff from imagestream in another project"));
```

Real systems embed text into vectors and use similarity search, but the principle is the same: the model answers
from retrieved context, so a question with the right error text retrieves the right docs.

## Exercise: which product?

Map each need to the product: `console-yaml-help` -> `OpenShift Lightspeed`, `playbook-generation` ->
`Ansible Lightspeed`, `terminal-question` -> `RHEL Lightspeed`, `fleet-cve-report` -> `Red Hat Lightspeed`.
Print the products for the list below joined by ` | `.

```js exercise id=ls-product
const needs = ["terminal-question", "console-yaml-help", "fleet-cve-report", "playbook-generation"];
// TODO
```

```text expect id=ls-product
RHEL Lightspeed | OpenShift Lightspeed | Red Hat Lightspeed | Ansible Lightspeed
```

```js solution id=ls-product
const needs = ["terminal-question", "console-yaml-help", "fleet-cve-report", "playbook-generation"];
const map = {
  "console-yaml-help": "OpenShift Lightspeed",
  "playbook-generation": "Ansible Lightspeed",
  "terminal-question": "RHEL Lightspeed",
  "fleet-cve-report": "Red Hat Lightspeed",
};
console.log(needs.map(n => map[n]).join(" | "));
```

## Interview check

**Q: What is OpenShift Lightspeed?**

> A generative-AI assistant in the OpenShift web console, installed via the OpenShift Lightspeed operator and backed
> by an LLM provider you configure. It answers questions grounded in OpenShift documentation, helps write and explain
> YAML and troubleshoot with attached context. GA was announced in May 2025.

**Q: How is Ansible Lightspeed different?**

> It targets automation authors: generating and explaining Ansible content in VS Code using IBM watsonx Code Assistant
> models trained on Ansible content, with source attribution, plus an intelligent assistant for AAP administrators.

**Q: What is "Red Hat Lightspeed" if not OpenShift Lightspeed?**

> Since November 2025 it is the new name of Red Hat Insights, the fleet analytics service (advisor, vulnerability,
> patch, compliance) with AI features, alongside the product-specific assistants.

**Q: Why does RAG matter for an ops assistant?**

> It grounds answers in version-specific official documentation instead of the model's general memory, which improves
> accuracy and lets the assistant cite sources you can check.

**Q: What would you check before quoting a Lightspeed feature in a design review?**

> Its support status (GA vs Technology Preview, like cluster interaction), the supported LLM providers, the OpenShift
> versions it supports, and the data-handling terms, all from the current release notes.
