---
title: Installing and configuring OpenShift Lightspeed, and its privacy model
description: The operator, the credentials secret, the OLSConfig CR and providers, query filters, data collection switches, BYO knowledge and cluster interaction.
minutes: 15
objectives:
  - Install the OpenShift Lightspeed operator and configure an LLM provider
  - Write an OLSConfig with provider, model, query filters and data-collection settings
  - Explain what data leaves the cluster and how to minimise it
  - Choose between hosted and self-hosted models
---

## Explain it like I'm 10

This lesson installs OpenShift Lightspeed: add its operator, give it credentials for a language model provider, and configure it with one custom resource. It also covers controlling what data leaves the cluster.

Think of hiring a helper who phones an expert for advice. You give the helper the expert's phone number and a password (the provider and credentials secret). You tell the helper to cross out private names before reading your question aloud (query filters), and decide whether the helper may keep notes to improve the service (data collection).

Tiny example: you install the operator, create a secret with an API key, and an OLSConfig pointing to an OpenAI-compatible provider. A query filter replaces any IP address with "<IP>" before the question is sent. You add your team's own runbooks as extra knowledge.

Words to know:
- **Operator**: installs and manages Lightspeed.
- **Provider**: the service hosting the language model, such as Azure OpenAI or watsonx.
- **Credentials secret**: a Kubernetes secret holding the provider key.
- **OLSConfig**: the custom resource configuring Lightspeed.
- **Query filter**: a rule that rewrites sensitive text before sending.
- **Data collection**: optional sending of feedback and transcripts to Red Hat.
- **BYO knowledge**: adding your own documents for retrieval.

## Install: operator plus provider configuration

Steps from the OpenShift Lightspeed 1.0 docs:

1. Install **OpenShift Lightspeed Operator** from OperatorHub (`redhat-operators`) into the `openshift-lightspeed`
   namespace (Subscription + OperatorGroup, module 06).
2. Create a **credentials Secret** for your LLM provider. The key is always `apitoken`, whatever the provider calls it.
3. Create the **`OLSConfig`** custom resource named `cluster`. The operator deploys the Lightspeed service, its
   console plugin and the conversation cache.
4. Verify the service pods are running; the chat icon appears in the console.

```yaml
apiVersion: v1
kind: Secret
metadata:
  name: credentials
  namespace: openshift-lightspeed
type: Opaque
stringData:
  apitoken: <provider API key>
---
apiVersion: ols.openshift.io/v1alpha1
kind: OLSConfig
metadata:
  name: cluster
spec:
  llm:
    providers:
      - name: myOpenai
        type: openai                 # also: azure_openai, watsonx, rhoai_vllm, rhelai_vllm
        url: https://api.openai.com/v1
        credentialsSecretRef:
          name: credentials
        models:
          - name: <model_name>
  ols:
    defaultProvider: myOpenai
    defaultModel: <model_name>
    queryFilters:
      - name: ip-address
        pattern: '((25[0-5]|(2[0-4]|1\d|[1-9]|)\d)\.?\b){4}'
        replaceWith: <IP_ADDRESS>
    userDataCollection:
      feedbackDisabled: true
      transcriptsDisabled: true
```

Provider types documented in 1.0: `openai`, `azure_openai` (API key or Entra ID client credentials secret),
`watsonx`, `rhoai_vllm` (a model served on **Red Hat OpenShift AI**) and `rhelai_vllm` (**RHEL AI**). The GA
announcement names OpenAI, Azure OpenAI and IBM watsonx, plus private models on RHEL AI and OpenShift AI.

Other fields worth knowing (OLSConfig API reference, 1.0):

| Field | Purpose |
|---|---|
| `spec.ols.introspectionEnabled` | **Cluster interaction**: lets the assistant read cluster state through a built-in MCP server. Technology Preview in 1.0; `true` by default from 1.1, where non-read tool calls need user approval (`toolsApprovalConfig`); needs a provider with tool calling; increases token use |
| `spec.ols.rag[].image`, `spec.ols.byokRAGOnly` | **Bring your own knowledge**: a RAG image built from your Markdown runbooks (Tech Preview tool) |
| `spec.ols.querySystemPrompt` | Replaces the default system prompt, **including its guardrails**, so you own topic restrictions |
| `spec.featureGates: [MCPServer]` + `spec.mcpServers[]` | Custom MCP servers (headers from secrets) |
| `spec.ols.conversationCache` | Postgres-backed history inside the cluster |

## What data goes where

```text
console user ---question + attached YAML/logs/events---> lightspeed service (in cluster)
     queryFilters redact matching text  -->  LLM provider (OpenAI / Azure / watsonx / your own vLLM)
     conversation history stays in the in-cluster Postgres cache
     feedback (thumbs up/down) and transcripts --> Red Hat, unless userDataCollection disables them
```

Privacy and governance points a senior engineer raises:

* **The prompt and any attached context are sent to the provider.** Logs and YAML can contain hostnames, IPs, user
  names, tokens. Train users not to attach Secrets, and add `queryFilters` for known patterns. Filters are regexes:
  best effort, not a DLP guarantee. Tool output from MCP servers is not filtered.
* **Provider choice is a data-residency decision.** Azure OpenAI in your tenant region, or a self-hosted model on
  OpenShift AI / RHEL AI for regulated or disconnected environments (no data leaves your network).
* **Feedback and transcript collection** go to Red Hat to improve the product; disable with
  `feedbackDisabled`/`transcriptsDisabled` if policy requires.
* **Access**: OLS RBAC is binary. Everyone sees the chat button, but only users bound to the
  `lightspeed-operator-query-access` ClusterRole can submit queries
  (`oc adm policy add-cluster-role-to-user lightspeed-operator-query-access alice`); kubeadmin always can.
  With cluster interaction in the default *Kubernetes passthrough* mode, the MCP server receives the **querying user's
  bearer token**, so the user's RBAC bounds what it sees. (The alternative file-based-secret mode makes every user share
  one identity, which is weaker.) In OLS 1.0 cluster interaction is Technology Preview; in 1.1 `introspectionEnabled`
  defaults to `true` and the MCP server can also write, with human approval of non-read actions on by default.
* **Audit**: decide whether conversations are retained, where, and for how long.
* **Cost and quotas** at the provider: cluster interaction multiplies tokens.

## Simulation: query filters

```js run
const filters = [
  { name: "ip", pattern: /\b(?:\d{1,3}\.){3}\d{1,3}\b/g, replaceWith: "<IP_ADDRESS>" },
  { name: "bearer", pattern: /sha256~[A-Za-z0-9_-]+/g, replaceWith: "<OAUTH_TOKEN>" },
  { name: "email", pattern: /[\w.+-]+@[\w-]+\.[\w.]+/g, replaceWith: "<EMAIL>" },
];
function redact(q) {
  const hits = [];
  let out = q;
  for (const f of filters) out = out.replace(f.pattern, () => { hits.push(f.name); return f.replaceWith; });
  return { out, hits };
}
const q = "Pod web-1 on 10.128.2.17 fails, I used token sha256~AbC123xyz as alice@example.com. Why 503?";
console.log(redact(q));
console.log(redact("password: hunter2 in my ConfigMap").out);
```

The last line shows the limit: a password with no recognisable pattern passes straight through. Filters reduce risk;
policy and training do the rest.

## Exercise: provider fit

Write `pickProvider(req)`: if `airGapped` -> `rhoai_vllm`; else if `cloud === "azure"` -> `azure_openai`;
else if `ibm` -> `watsonx`; else `openai`. Print results for the three requirement sets joined by `,`.

```js exercise id=ols-provider
const reqs = [{ cloud: "azure" }, { airGapped: true, cloud: "azure" }, { ibm: true }];
function pickProvider(r) {
  // TODO
  return "openai";
}
console.log(reqs.map(pickProvider).join(","));
```

```text expect id=ols-provider
azure_openai,rhoai_vllm,watsonx
```

```js solution id=ols-provider
const reqs = [{ cloud: "azure" }, { airGapped: true, cloud: "azure" }, { ibm: true }];
function pickProvider(r) {
  if (r.airGapped) return "rhoai_vllm";
  if (r.cloud === "azure") return "azure_openai";
  if (r.ibm) return "watsonx";
  return "openai";
}
console.log(reqs.map(pickProvider).join(","));
```

## Interview check

**Q: How do you install OpenShift Lightspeed?**

> Install the OpenShift Lightspeed operator from OperatorHub into `openshift-lightspeed`, create a Secret with the
> provider's API token under the `apitoken` key, and create an `OLSConfig` named `cluster` listing the provider, URL,
> credentials reference and models, plus the default provider and model. The operator deploys the service and console
> plugin.

**Q: What data leaves the cluster?**

> The user's question and any attached context go to the configured LLM provider after query-filter redaction;
> feedback and transcripts go to Red Hat unless disabled. Conversation history is cached in-cluster.

**Q: A bank wants Lightspeed but no data may leave the network. Options?**

> Serve a model on Red Hat OpenShift AI or RHEL AI (vLLM) inside the network, point the provider at it, disable
> feedback and transcript collection, add query filters, and restrict access by RBAC. Check that the chosen model is
> supported and capable enough.

**Q: Are query filters enough to protect secrets?**

> No. They are regex replacements for known patterns; unknown formats pass through and MCP tool output is not
> filtered. Combine with user guidance, no Secrets in attachments, and provider contracts.

**Q: What is cluster interaction and why is it sensitive?**

> The assistant calls tools on a Kubernetes MCP server to read live cluster state instead of relying on what the user
> pastes. It was Technology Preview in OLS 1.0; from 1.1 it is on by default (`introspectionEnabled: true`) and can
> also propose writes, which need the user's approval. It increases usefulness and token cost, sends more cluster data
> (unfiltered tool output) to the LLM, and in passthrough mode is bounded by the querying user's RBAC.
