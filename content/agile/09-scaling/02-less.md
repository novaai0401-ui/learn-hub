---
title: LeSS
description: Large-Scale Scrum, one Product Owner and one backlog.
minutes: 9
objectives:
  - Describe LeSS and LeSS Huge
  - Explain "more with less"
---

## Explain it like I'm 10

LeSS, Large-Scale Scrum, scales Scrum by keeping it simple: one Product Owner and one Product Backlog for up to about 8 teams, with all teams sharing one Sprint. For bigger groups, LeSS Huge adds areas. It aims to change the organisation rather than add layers.

Think of a big school play. Instead of many directors, one director and one script, with all the groups rehearsing in the same week.

Tiny example: a product with 5 teams uses basic LeSS. A product with 20 teams uses LeSS Huge, split into requirement areas, each with an Area Product Owner.

Words to know:
- **LeSS**: Large-Scale Scrum, for about 2 to 8 teams.
- **LeSS Huge**: the version for many more teams.
- **Requirement area**: a big customer-focused part of the product.
- **Feature team**: a team that can build an entire customer feature.
- **Craig Larman and Bas Vodde**: the creators of LeSS.

## LeSS

By Craig Larman and Bas Vodde. It is Scrum applied to many teams: **one Product Backlog, one PO, one Definition of Done, one Sprint, one shippable product**. Basic LeSS suits roughly 2 to 8 teams; LeSS Huge goes beyond with Requirement Areas and Area Product Owners. Its authors call eight an empirical upper limit, not a magic number.

| Element | How it works |
|---|---|
| Sprint Planning One | Shared. The PO and teams, or their representatives, tentatively pick items |
| Sprint Planning Two | Usually per team, producing its own Sprint Backlog; closely linked teams may do it together |
| Daily Scrum | Per team; coordination happens by talking directly |
| Sprint Review | One shared Review for the whole product |
| Retrospective | Team Retrospectives, then an **Overall Retrospective** on cross-team and system issues |

**LeSS Huge** is for more than eight teams. The product is divided into **Requirement Areas** by customer concern, not by component, each usually with four to eight teams. An **Area Product Owner** works from an Area Product Backlog, and the PO and APOs form the Product Owner Team. All areas still share one Sprint and integrate one product.

It favours feature teams and removing roles, so adoption is an organisational redesign, typically done gradually. Its motto is more with less: fewer roles, artifacts and special processes, more responsibility and learning.

```js run
const teams = 6;
console.log(teams <= 8 ? "LeSS" : "LeSS Huge");
```

## Exercise: variant

`variant(teams)` returns "LeSS" up to 8, else "LeSS Huge".

```js exercise id=v
const variant = t => "";
console.log(variant(8), "/", variant(9));
```

```text expect id=v
LeSS / LeSS Huge
```

```js solution id=v
const variant = t => (t <= 8 ? "LeSS" : "LeSS Huge");
console.log(variant(8), "/", variant(9));
```

## Interview check

**Q: LeSS's main difference from SAFe?**
> LeSS descales: it removes roles and coordination by changing structure so that teams take on more. SAFe adds roles and events around the existing organisation. LeSS asks more of the organisation at the start; SAFe is easier to start and easier to leave unchanged underneath.

**Q: How many POs does LeSS have?**
> One, for one product, even across eight teams. That works because the PO focuses on ordering while teams clarify items directly with customers. In LeSS Huge there are also Area Product Owners, one per Requirement Area, working with the overall PO.

**Q: Is there a Scrum of Scrums?**
> It is not required. LeSS prefers direct coordination, summed up as "just talk", with teams going straight to each other. A meeting is a fallback.

**Q: What is the Overall Retrospective?**
> An extra Retrospective after the team ones, with Scrum Masters, the PO, a manager and team representatives. It looks at system-wide problems no single team can fix and produces improvement experiments.

**Q: What is the main risk in adopting LeSS?**
> It demands structural change: dissolving component teams and changing management roles. Without strong, lasting sponsorship it stalls halfway, so it should be adopted gradually and only where leaders accept that scope.
