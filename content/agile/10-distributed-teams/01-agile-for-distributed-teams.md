---
title: Agile for distributed teams
description: Overlap hours, async-first working agreements, remote events, trust.
minutes: 10
objectives:
  - Design working agreements for time zones
  - Adapt events remotely
---

## Explain it like I'm 10

A distributed team works in different places, sometimes in different time zones. Agile still works, but events and communication need adjusting, such as finding overlapping hours, writing more things down, and using good online tools.

Think of a pen-pal project with friends in 3 countries. You cannot all chat at once, so you agree on one shared hour, keep a shared notebook, and leave clear messages for the others.

Tiny example: sites in London, New York and Bangalore. London and Bangalore overlap in the morning, London and New York in the afternoon; nobody overlaps all three well, so they rotate the meeting time to share the pain.

Words to know:
- **Distributed team**: members in different locations.
- **Time zone overlap**: hours when everyone is working.
- **Asynchronous communication**: messages people read and answer later.
- **Rotating meeting time**: taking turns with inconvenient hours.
- **Virtual whiteboard**: an online board for collaboration.

## What changes

Principle 6's intent is rich communication, so substitute for it. Create a **working agreement**: core hours, response times, cameras, where decisions get written down. Prefer async-first for status and sync for ambiguity and conflict. Handoff notes matter for follow-the-sun work. Rotate meeting times so one region does not always suffer. A remote-friendly rule: if one is remote, all are remote in the meeting.

Practices: async Daily Scrum in chat when overlap is small, while still inspecting the Sprint Goal; recorded Reviews plus live Q and A; virtual boards; pairing tools; meeting in person for kick-offs if budget allows. Watch for hidden isolation: quieter sites, translated contexts, and cultural differences over disagreement with seniors.

## Adapting each event

| Event | Distributed adaptation |
|---|---|
| Planning | Share the top items in advance; use the overlap for discussion |
| Daily Scrum | Fixed overlap time, or an async post if overlap is tiny, followed by a live call on anything off track |
| Review | Live for at least one region; record for the rest, with written feedback |
| Retrospective | Shared board and silent writing; rotate the time |
| Refinement | Async comments on the items first, then a live session for ambiguous ones |

**Hybrid is harder than fully remote.** Remote people miss corridor talk, so decisions must land in writing. **Time zones limit team design**: with almost no overlap, two teams with a clean interface often beat one stretched team. Treat the working agreement as a living document and review it at Retrospectives.

```js run
const a = [9, 18], b = [14, 23]; // working hours in UTC
const overlap = Math.max(0, Math.min(a[1], b[1]) - Math.max(a[0], b[0]));
console.log(`overlap ${overlap}h`);
```

## Exercise: three sites

Print the common overlap in hours among three UTC windows.

```js exercise id=ov
const w = [[8, 16], [10, 18], [12, 20]];
console.log(0);
```

```text expect id=ov
4
```

```js solution id=ov
const w = [[8, 16], [10, 18], [12, 20]];
console.log(Math.max(0, Math.min(...w.map(x => x[1])) - Math.max(...w.map(x => x[0]))));
```

## Interview check

**Q: How do you run Scrum across 10 hours of time difference?**
> Find whatever overlap exists, rotate the painful slots, go async for status and live for planning and conflict. If overlap is under about an hour I would question the team design and consider two teams with a clean interface.

**Q: Your team is silent on video calls. What do you do?**
> I use chat waterfalls, round robins and pre-written notes, and I ask why in one-to-ones. Silence may mean low safety or language or culture differences, so I change the format and watch who contributes.

**Q: How do you build trust remotely?**
> Pair work on real tasks, a short personal check-in, reliable follow-through, and in-person kick-offs where budget allows. Trust comes from seeing colleagues deliver, so make that work visible.

**Q: Is an async Daily Scrum valid?**
> The Guide specifies a 15-minute event at the same time and place each working day for the Developers. Many distributed teams adapt that, but I would call it a deviation and say what it trades away. I would keep the inspection of the Sprint Goal, with a quick live call when needed.

**Q: What should a working agreement include?**
> Core hours, channels and response times, where decisions are logged, camera and meeting norms, handoff notes and how it gets reviewed. The team writes it, which is why it is followed.

**Q: What is different about a hybrid team?**
> Remote people become second-class unless you design against it. I use the rule that if one person is remote then everyone joins individually, and I write decisions down so corridor conversations do not become the real process.
