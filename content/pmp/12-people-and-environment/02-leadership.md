---
title: Leadership, power and emotional intelligence
description: Leadership styles, power types and adapting style to situation.
minutes: 9
objectives:
  - Match style to situation
  - Name power types
  - Use emotional intelligence
---

## Explain it like I'm 10

Leadership means guiding and inspiring people toward goals. Leaders use different styles and kinds of power depending on the situation. Emotional intelligence, understanding feelings in yourself and others, helps leaders respond well.

Think of a team captain. With new players, they show exactly what to do. With skilled players, they step back and let them decide.

Tiny example: a new team member lacks skill and confidence, so the leader directs them. Months later the same person is skilled and confident, and the leader delegates.

Words to know:
- **Leadership style**: an approach like directing, coaching, supporting or delegating.
- **Situational leadership**: matching style to the person's readiness.
- **Servant leadership**: putting the team's needs first.
- **Power types**: formal, reward, coercive, expert, referent.
- **Emotional intelligence**: noticing and managing emotions.

## Styles

Laissez-faire, transactional, transformational, servant, situational (directing, coaching, supporting, delegating, by team maturity). Leaders set direction; managers run systems; a PM does both.

**Power:** formal, reward, coercive, expert, referent. Expert and referent are strongest and most durable. **EQ:** self-awareness, self-management, social awareness, relationship management. **Coaching** asks; **mentoring** shares experience.

```js run
const st = m => ["directing", "coaching", "supporting", "delegating"][m];
console.log(st(0), st(3));
```

## Exercise: situational style

```js exercise id=sit
function style(competence, commitment) {
  // low,high directing; low,low coaching; high,low supporting; high,high delegating
  return "";
}
console.log(style("low", "high")); console.log(style("low", "low")); console.log(style("high", "low")); console.log(style("high", "high"));
```
```text expect id=sit
directing
coaching
supporting
delegating
```
```js solution id=sit
function style(c, m) {
  if (c === "low") return m === "high" ? "directing" : "coaching";
  return m === "low" ? "supporting" : "delegating";
}
console.log(style("low", "high")); console.log(style("low", "low")); console.log(style("high", "low")); console.log(style("high", "high"));
```

## Going deeper: emotional intelligence in the moment

A sponsor shouts in a review. Self-management: pause; social awareness: find the fear behind it; relationship: acknowledge, then return to the facts. Leadership also includes representing the team's voice, setting clear expectations, empowering by delegating decisions with limits, and solving problems rather than transmitting them. **Decision models** vary: command, consult, consensus. Choose in advance and say which you are using. **Influence without authority:** map what the other person cares about, offer a trade, and build credit before you need it. Adapting style per person and moment is situational leadership.

## Interview check

**Q: Senior disengaged engineer: which style?**
> Supporting. They are able; address motivation.

**Q: You have no formal power. How do you lead?**
> Expertise, relationships, and shared purpose.

**Q: Which leadership style suits exam scenarios for agile?**
> Servant leadership.

**Q: Coaching versus mentoring?**
> Coaching draws out answers; mentoring gives experience.

**Q: Why does coercive power backfire?**
> It gets compliance, not commitment.
