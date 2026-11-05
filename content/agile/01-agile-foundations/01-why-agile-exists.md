---
title: Why agile exists
description: Complicated versus complex work, empirical versus defined process control, and the economics of feedback.
minutes: 12
objectives:
  - Explain why big up-front plans fail on complex work
  - Distinguish defined from empirical process control
  - Quantify the cost of delayed feedback
---

## Explain it like I'm 10

Agile is a way of building things in small pieces and checking with real users often, instead of planning everything up front and delivering it all at the end. It exists because in software you rarely know exactly what people need until they try something.

Think of cooking for friends. You could cook a 5-course meal in secret and serve it all at once, only to learn someone hates fish. Or you serve one dish, see faces, and adjust the next. Agile is tasting as you go.

Tiny example: a team building an app for 12 months gives users nothing for 12 months. A team shipping a small useful part every month gives users value from month 1, and learns from feedback 11 extra times.

Words to know:
- **Feedback loop**: the time between doing something and learning whether it worked.
- **Waterfall**: plan everything, then build, then test, in one long sequence.
- **Increment**: a small working piece of the product.
- **Value-months**: months of value users get; delivering earlier adds more.

Where the picture stops working: agile still plans; it just plans in smaller steps and re-plans often.

## The problem agile answers

Plan-driven delivery (requirements, design, build, test, release) assumes you know what to build and how. That holds when you are repeating something: pouring the tenth identical foundation. Software is usually a first-of-its-kind product, so requirements, technology and people all carry unknowns. The Stacey matrix and the Cynefin framework both make this point: **complicated** work yields to expert analysis, while **complex** work only reveals its answer once you try something.

| | Defined control | Empirical control |
|---|---|---|
| Assumes | Inputs and steps are known | Outcome only knowable by doing |
| Control via | Following the plan | Frequent inspection and adaptation |
| Fits | Repeatable manufacture | Product development |
| Deviation means | Someone failed | We learned something |

## Agile is not "no plan"

Agile teams plan constantly, at the level of detail current knowledge justifies. Instead of fixing scope and letting time and cost float, agile tends to fix time and cost (a team, a timebox) and let scope flex. Waterfall is not stupid: for a stable regulatory submission, phases can be sensible. Royce's 1970 paper, often credited with waterfall, actually warned that the single-pass version was risky.

## The economics: feedback delay

Each unit of work earns value only after it ships. The cell counts "value-months" earned in a year for different release intervals.

```js run
function valueMonths(months, releaseEvery) {
  let total = 0;
  for (let m = 1; m <= months; m++) {
    const ship = Math.ceil(m / releaseEvery) * releaseEvery;
    total += Math.max(0, months - ship);
  }
  return total;
}
for (const r of [12, 3, 1]) {
  console.log(`release every ${r} mo: value-months in year = ${valueMonths(12, r)}`);
}
```

A yearly release earns nothing inside the year. The model understates the gain: early release also stops later work inheriting a wrong assumption.

## Exercise: value-months

Print the value-months for releasing every 6 months over 12. By hand: units 1 to 6 ship at month 6 and earn 6 each; units 7 to 12 ship at 12 and earn 0.

```js exercise id=vm
function valueMonths(months, releaseEvery) {
  // TODO: sum (months - shipMonth) for every unit
  return 0;
}
console.log(valueMonths(12, 6));
```

```text expect id=vm
36
```

```js solution id=vm
function valueMonths(months, releaseEvery) {
  let total = 0;
  for (let m = 1; m <= months; m++) {
    total += months - Math.ceil(m / releaseEvery) * releaseEvery;
  }
  return total;
}
console.log(valueMonths(12, 6));
```

## Interview check

**Q: Why does software suit empirical process control?**
> It is complex work: what customers want and how the technology behaves are only learned by building. A fixed plan encodes guesses, so you shorten the loop and steer by evidence.

**Q: Is agile always better than waterfall?**
> No. If requirements are stable and change is physically expensive, plan-driven phases can be right. Agile earns its overhead when uncertainty is high.

**Q: What is fixed and what flexes in agile?**
> Typically time and cost are fixed through timeboxes and a stable team, and scope flexes. Quality is not a variable you flex.

**Q: What is the difference between complicated and complex?**
> Complicated problems have knowable answers an expert can analyse in advance. In complex ones, cause and effect are only clear afterwards, so you run safe experiments.

**Q: A VP says "agile means no documentation and no deadlines". Respond.**
> Neither. The Manifesto prefers working software over comprehensive documentation, not none. Deadlines stay; agile makes the trade-off visible by flexing scope and forecasting from real data.
