---
title: Communications
description: The sender-receiver model, channel growth, methods, reports for executives, and managing artifacts.
minutes: 12
objectives:
  - Compute channels
  - Choose push, pull or interactive
  - Tailor reporting to the audience
---

## Explain it like I'm 10

Communications management means getting the right information to the right people at the right time in the right way. Many project problems come from unclear or missing communication. A communications plan sets who needs what, when and how.

Think of a group chat for a party. Some friends need every detail, others just need the time and place. Choosing who gets what keeps things clear.

Tiny example: communication channels are n times (n minus 1), divided by 2. A team of 5 has 10 channels. Add 2 people to make 7, and it becomes 21, so 11 more.

Words to know:
- **Communication channel**: a link between two people.
- **Communications management plan**: who, what, when and how information flows.
- **Push communication**: sent to people, like email.
- **Pull communication**: people get it themselves, like a shared site.
- **Interactive communication**: back-and-forth, like a meeting.
- **Noise**: anything that distorts the message.

## How communication fails

**Model:** sender encodes, medium carries, noise interferes, receiver decodes, then acknowledges and gives **feedback**. Acknowledging means "I got it", not "I agree". Much meaning sits in tone and body language, and that is why difficult news deserves a live conversation.

**Channels** = n(n - 1) / 2. Note that n includes the PM. They grow with the square of team size, and that is the hidden cost of adding people.

| Method | Examples | Best for |
|---|---|---|
| Interactive | Meetings, calls | Urgent, sensitive, ambiguous |
| Push | Email, reports | One-way notices |
| Pull | Wiki, dashboards | Large audience, reference material |

**Formal or informal, written or verbal:** a contract notice is formal written, a corridor heads-up is informal verbal.

## The plan

The **communications management plan** answers who needs what, when, how, from whom, and who owns it. Keep the plan short and adapt it. Translation and time zones count. An unread report signals a wrong plan, not a lazy reader.

**Reports:** executives want a forecast, the decision needed and the risks, on one page. Teams want detail. Avoid watermelon status: green outside, red inside. Agree objective criteria for RAG ratings. Radiators (burn charts and boards) are agile's low-cost, always-current option.

## Artifacts

The outline's status task covers artifacts: tailor which ones you need, keep them current, make them accessible, and regularly ask if each still earns its upkeep. In hybrid projects, name one source of truth for each fact.

```js run
const ch = n => n * (n - 1) / 2;
for (const n of [5, 10, 20]) console.log(n, ch(n));
```

## Exercise: channels added

```js exercise id=ch
const from = 8, to = 13;
// TODO print channels before, after, added
```
```text expect id=ch
28
78
50
```
```js solution id=ch
const from = 8, to = 13, ch = n => n * (n - 1) / 2;
console.log(String(ch(from))); console.log(String(ch(to))); console.log(String(ch(to) - ch(from)));
```

## Exercise: pick a method

```js exercise id=meth
function method(m) {
  // sensitive or urgent -> "interactive"; large audience reference -> "pull"; else "push"
  return "";
}
console.log(method({ urgent: true })); console.log(method({ reference: true })); console.log(method({})); console.log(method({ sensitive: true, reference: true }));
```
```text expect id=meth
interactive
pull
push
interactive
```
```js solution id=meth
function method(m) {
  if (m.urgent || m.sensitive) return "interactive";
  return m.reference ? "pull" : "push";
}
console.log(method({ urgent: true })); console.log(method({ reference: true })); console.log(method({})); console.log(method({ sensitive: true, reference: true }));
```

## Interview check

**Q: A stakeholder says "nobody told me". What failed?**
> Perhaps the plan, perhaps the medium. I would ask how they want to hear, then amend the plan, and confirm receipt on key items.

**Q: How do you report a red project to executives?**
> Early, with cause, forecast, options and a recommendation. No surprises.

**Q: What does a watermelon project look like?**
> Green reports with unhappy delivery leads. Fix it with objective measures and safe escalation.

**Q: Team of 5 grows by 5. Do channels double?**
> No: 10 becomes 45, more than quadrupled.

**Q: Does a daily scrum replace stakeholder reporting?**
> No. It is for developers. The sprint review and radiators serve stakeholders.
