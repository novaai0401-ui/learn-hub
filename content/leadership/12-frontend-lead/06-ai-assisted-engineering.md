---
title: AI-assisted engineering adoption and governance
description: How a lead rolls out AI coding assistants, governs data, IP and security risk, and measures impact without vanity metrics.
minutes: 14
objectives:
  - Describe a staged rollout of AI coding tools with success criteria
  - Name the main risks and the governance control for each
  - Measure impact with delivery and quality metrics, not "% of code written by AI"
---

## Explain it like I'm 10

AI coding assistants can write and explain code. A lead who introduces them must decide how to roll them out, protect company data and code, and measure whether they really help.

**Picture it:** a school gets a new calculator for every pupil. The teacher tries it with one class first, sets rules ("not in the spelling test, never share exam papers with it"), and checks whether marks actually improve, rather than just counting how often the calculator is switched on.

**Tiny example:** stage 1: ten volunteers for a month. Policy: no secrets or customer data in prompts, AI-written code reviewed like any other. Measure: review time and bug rates before and after, not "lines generated".

**Words to know:**
- **AI coding assistant**: a tool that suggests or writes code from prompts.
- **Staged rollout**: introducing something to small groups first.
- **Governance**: rules and checks for safe use.
- **IP**: intellectual property, such as who owns the code.
- **Data leakage**: sensitive information leaving the company through a tool.
- **Vanity metric**: a number that looks good but does not show real value.

## Why this is asked

Since 2024, "How are you using AI in your team, and how do you keep it safe?" has been a standard lead question. Interviewers look for **neither hype nor refusal**: a measured rollout, clear guardrails, and honest measurement.

What DORA found: the 2024 Accelerate State of DevOps report found that individuals felt more productive with AI, but higher AI adoption was associated with slightly *lower* delivery throughput and stability. DORA's 2025 *State of AI-assisted Software Development* report found AI adoption now correlates with higher throughput but still with higher instability, and describes AI as an **amplifier** of the existing system. Its DORA AI Capabilities Model lists seven practices that strengthen the effect, including a clear AI stance (policy), strong version control, small batches, healthy and AI-accessible internal data, a user-centric focus, and quality internal platforms. The lead's takeaway: AI speeds up whatever your pipeline already does, so fix review, testing and batch size first.

## Model answer: staged rollout

1. **Policy first.** Approved tools, data classification rules, licence and IP settings (for example blocking suggestions that match public code where the tool supports it), and accountability: the human who merges owns the code.
2. **Pilot.** One or two teams, 6–8 weeks, a baseline captured beforehand (lead time, change fail rate, review time, defect escape), plus developer surveys.
3. **Enablement.** Show good uses: tests, refactors, codemods, explaining legacy code, drafting docs. Agree where extra care is needed (auth, payments, crypto, accessibility-critical UI).
4. **Guardrails in the pipeline**, not just in a policy document: secret scanning, SAST, dependency and licence scanning, required human review, and tests for generated code.
5. **Measure and decide.** Compare with the baseline. Expand, adjust or stop based on the data.

## Risks and controls

| Risk | Control |
|---|---|
| Confidential code or data sent to a vendor that retains it | enterprise tier with zero data retention and no training on your data; data-classification rules |
| Secrets in prompts or in generated code | secret scanning in pre-commit and CI; "secrets never go in prompts" |
| Insecure or subtly wrong code | mandatory review, tests, SAST; extra review for sensitive areas |
| Licence / IP contamination | public-code-match filtering, licence scanning |
| Review overload from larger PRs | PR size limits; generated code still needs a small, reviewable diff |
| Juniors skipping fundamentals | pairing, explain-your-PR culture, interview for reasoning, not output |
| Vanity metrics | measure outcomes (DORA, defects, review time), not lines or "% AI-written" |

```js run
// change fail rate before and after a pilot: the guard metric
const before = { deploys: 40, failed: 4 }, after = { deploys: 55, failed: 8 };
const cfr = d => ((d.failed / d.deploys) * 100).toFixed(1);
console.log(`CFR before ${cfr(before)}%, after ${cfr(after)}%`);
```

More deploys with a higher fail rate is the "amplifier" pattern: throughput rose, stability fell. The fix is in review and testing, not in banning the tool.

## Exercise: AI usage policy gate

Write `decide(r)` for a request `{ tool, data, area }`, checking in this order:

1. tool not in `approved` gives `"deny: unapproved tool"`
2. `data === "secret"` gives `"deny: secrets never go in prompts"`
3. `data === "confidential"` and the tool is not `zeroRetention` gives `"deny: confidential needs zero-retention tool"`
4. `area` is `"auth"` or `"payments"` gives `"allow with security review"`
5. otherwise `"allow"`

Print `index decision` (1-based).

```js exercise id=ai-policy
const approved = {
  "assistant-enterprise": { zeroRetention: true },
  "public-chat": { zeroRetention: false },
};
function decide(r) {
  // TODO
  return "allow";
}
const reqs = [
  { tool: "assistant-enterprise", data: "internal", area: "ui" },
  { tool: "random-extension", data: "public", area: "ui" },
  { tool: "public-chat", data: "confidential", area: "ui" },
  { tool: "assistant-enterprise", data: "secret", area: "ui" },
  { tool: "assistant-enterprise", data: "confidential", area: "auth" },
  { tool: "public-chat", data: "public", area: "payments" },
];
reqs.forEach((r, i) => console.log(`${i + 1} ${decide(r)}`));
```

```text expect id=ai-policy
1 allow
2 deny: unapproved tool
3 deny: confidential needs zero-retention tool
4 deny: secrets never go in prompts
5 allow with security review
6 allow with security review
```

```js solution id=ai-policy
const approved = {
  "assistant-enterprise": { zeroRetention: true },
  "public-chat": { zeroRetention: false },
};
function decide(r) {
  const t = approved[r.tool];
  if (!t) return "deny: unapproved tool";
  if (r.data === "secret") return "deny: secrets never go in prompts";
  if (r.data === "confidential" && !t.zeroRetention) return "deny: confidential needs zero-retention tool";
  if (r.area === "auth" || r.area === "payments") return "allow with security review";
  return "allow";
}
const reqs = [
  { tool: "assistant-enterprise", data: "internal", area: "ui" },
  { tool: "random-extension", data: "public", area: "ui" },
  { tool: "public-chat", data: "confidential", area: "ui" },
  { tool: "assistant-enterprise", data: "secret", area: "ui" },
  { tool: "assistant-enterprise", data: "confidential", area: "auth" },
  { tool: "public-chat", data: "public", area: "payments" },
];
reqs.forEach((r, i) => console.log(`${i + 1} ${decide(r)}`));
```

## Interview check

**Q: How would you introduce AI coding assistants to your team?**
> Policy first (approved tools, data rules, ownership), then a time-boxed pilot against a measured baseline, enablement on good use cases, guardrails in CI (secret scanning, SAST, licence checks, required review), and an expand/adjust/stop decision based on the data.

**Q: How do you measure whether it helped?**
> The same outcome metrics as always: lead time, deployment frequency, change fail rate, rework, defect escape, review time, plus developer experience surveys. "% of code written by AI" and lines accepted are vanity metrics and are easy to game.

**Q: An engineer pasted customer data into a public chatbot. What do you do?**
> Treat it as a security incident. Follow the data-incident process, involve security and privacy, find out what was shared and the vendor's retention terms. Afterwards, look blamelessly at why it was the easy path (no approved tool? unclear policy?) and fix that, for example by providing an enterprise tool with zero retention.

**Q: Who is accountable for AI-generated code?**
> The engineer who submits it and the reviewer who approves it, exactly as for hand-written code. "The AI wrote it" is never a postmortem root cause; the missing test or review is.

**Q: How do you keep juniors growing when AI writes much of the boilerplate?**
> Ask them to explain their PRs, pair on design and debugging, have them write tests and reasoning themselves for core paths, and review for understanding. AI should raise the floor without removing the learning.
