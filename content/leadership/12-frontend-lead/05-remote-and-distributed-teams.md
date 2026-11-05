---
title: Leading remote and distributed teams
description: Async-first practices, time-zone overlap, handoffs and inclusion, and how to answer "how do you lead a team across time zones?"
minutes: 12
objectives:
  - Describe async-first working norms with concrete mechanisms
  - Compute and use overlap windows
  - Avoid the proximity-bias and "headquarters team" failure modes
---

## Explain it like I'm 10

When a team works across cities and time zones, people cannot just tap a shoulder. Strong remote leads write things down, use shared working hours wisely, and make sure nobody is left out.

**Picture it:** pen pals in three countries building a story together. They cannot all talk at once, so each writes clearly what they did and what the next person should do. They pick the one hour a day when everyone is awake for a quick call, and they rotate it so the same person is not always up at midnight.

**Tiny example:** London (on GMT) works 9 to 17. Bangalore is 5.5 hours ahead and works 9 to 18 local, which is 3:30 to 12:30 London time. The overlap is London 9:00 to 12:30, three and a half hours. New York (5 hours behind London) overlaps London from 14:00 to 17:00, but never Bangalore, so the whole team has no shared hour.

**Words to know:**
- **Async-first**: defaulting to written updates instead of meetings.
- **Time-zone overlap**: hours when teams are working at the same time.
- **Handoff**: passing work to the next team as their day starts.
- **Inclusion**: making sure everyone can take part fairly.
- **Meeting rotation**: changing meeting times so inconvenience is shared.

## What a strong answer contains

Weak: "We use Slack and have a daily stand-up." Strong answers name **mechanisms**:

1. **Writing is the default.** RFCs, decision logs (ADRs), written status updates, recorded demos. Decisions made in a call get written up the same day, or they did not happen.
2. **Protect the overlap.** Find the shared hours and use them only for what needs to be synchronous: conflict, design debate, 1:1s, relationship building. Status goes async.
3. **Clear handoffs.** For follow-the-sun or split teams, use an end-of-day handoff note (what changed, what is blocked, who decides), and give each piece of work one owner per time zone.
4. **Fair rituals.** Rotate meeting times so the same region does not always take the 9 p.m. call. Run hybrid meetings remote-first: everyone on their own camera, a shared doc and a chat queue for questions.
5. **Inclusion and visibility.** Watch for **proximity bias** in who gets the high-visibility projects and promotions. Track project assignment and recognition by location. Make sure remote engineers present their own work.
6. **Deliberate connection.** Periodic in-person time for kickoffs, regular 1:1s, and an explicit "how to work with me" doc.

## Time-zone arithmetic

Work in UTC minutes. A local start time converts as `utc = local - offset`.

```js run
const offsetMin = { IST: 330, GMT: 0, EST: -300 };
const toUtc = (h, tz) => h * 60 - offsetMin[tz];
console.log(toUtc(9, "IST"), toUtc(9, "EST")); // 210 840
```

## Exercise: overlap windows

Write `overlap(a, b)` returning `[start, end]` in UTC minutes, or `null` when the windows do not overlap. Each member is `{ startUtc, endUtc }` (all within one UTC day, no wrap). Print each pair and the whole-team overlap as `HH:MM-HH:MM UTC (N min)` or `none`.

```js exercise id=tz-overlap
const tz = { IST: 330, GMT: 0, EST: -300 };
const mk = (s, e, z) => ({ startUtc: s * 60 - tz[z], endUtc: e * 60 - tz[z] });
const team = { BLR: mk(9, 18, "IST"), LON: mk(9, 17, "GMT"), NY: mk(9, 17, "EST") };
function overlap(a, b) {
  // TODO
  return null;
}
const hhmm = m => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
const show = w => (w ? `${hhmm(w[0])}-${hhmm(w[1])} UTC (${w[1] - w[0]} min)` : "none");
console.log("BLR-LON " + show(overlap(team.BLR, team.LON)));
console.log("BLR-NY " + show(overlap(team.BLR, team.NY)));
console.log("LON-NY " + show(overlap(team.LON, team.NY)));
const bl = overlap(team.BLR, team.LON);
console.log("ALL " + show(bl && overlap({ startUtc: bl[0], endUtc: bl[1] }, team.NY)));
```

```text expect id=tz-overlap
BLR-LON 09:00-12:30 UTC (210 min)
BLR-NY none
LON-NY 14:00-17:00 UTC (180 min)
ALL none
```

```js solution id=tz-overlap
const tz = { IST: 330, GMT: 0, EST: -300 };
const mk = (s, e, z) => ({ startUtc: s * 60 - tz[z], endUtc: e * 60 - tz[z] });
const team = { BLR: mk(9, 18, "IST"), LON: mk(9, 17, "GMT"), NY: mk(9, 17, "EST") };
function overlap(a, b) {
  const s = Math.max(a.startUtc, b.startUtc), e = Math.min(a.endUtc, b.endUtc);
  return s < e ? [s, e] : null;
}
const hhmm = m => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
const show = w => (w ? `${hhmm(w[0])}-${hhmm(w[1])} UTC (${w[1] - w[0]} min)` : "none");
console.log("BLR-LON " + show(overlap(team.BLR, team.LON)));
console.log("BLR-NY " + show(overlap(team.BLR, team.NY)));
console.log("LON-NY " + show(overlap(team.LON, team.NY)));
const bl = overlap(team.BLR, team.LON);
console.log("ALL " + show(bl && overlap({ startUtc: bl[0], endUtc: bl[1] }, team.NY)));
```

With no whole-team overlap, a daily all-hands stand-up would push someone into the night. Use an async stand-up plus two pairwise syncs, and rotate a weekly whole-team call.

## Interview check

**Q: How do you lead a team spread across India, the UK and the US East Coast?**
> Async-first: written updates, RFCs and decision logs. Protect the pairwise overlaps for synchronous work, write handoff notes, rotate the inconvenient meeting, and use deliberate in-person time for kickoffs. Measure outcomes, not online presence.

**Q: How do you spot and fix proximity bias?**
> Look at who gets high-visibility projects, promotions and speaking slots, broken down by location. Fix it with explicit project rotation, written promotion evidence, and remote engineers presenting their own work.

**Q: A decision was made in a hallway and the remote half of the team learned about it a week later. What do you change?**
> A rule that decisions count only once written in the decision log or channel, a recap within 24 hours, and a review window for anyone affected. I would also apologise to the remote half and reopen the decision if their input changes it.

**Q: How do you onboard a remote engineer well?**
> A buddy in an overlapping time zone, a written 30/60/90 plan, a first small PR in week one, scheduled pairing, and early 1:1s. Ask what is unclear at day 30, and fix the docs it exposes.

**Q: How do you measure a distributed team's performance?**
> The same outcome and flow metrics as for any team (DORA, cycle time, quality), plus handoff latency and review wait time across zones. Activity tracking or green dots erode trust and do not measure value.
