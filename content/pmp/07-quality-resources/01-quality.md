---
title: Quality management
description: Grade and quality, assurance and control, cost of quality, charts and continuous improvement.
minutes: 14
objectives:
  - Separate quality from grade and precision from accuracy
  - Compute cost of quality and a Pareto cut
  - Read a control chart
---

## Explain it like I'm 10

Quality means meeting requirements and being fit for use. Quality management plans how to achieve it, checks the process, and tests the results. Preventing problems is usually cheaper than fixing them.

Think of baking cookies. Using a good recipe and measuring carefully is prevention. Tasting a cookie before serving is inspection. Throwing away a burnt batch is a failure cost.

Tiny example: 100 defects come from 5 causes. Two causes create 80 of them. A Pareto chart shows fixing those 2 first gives the biggest improvement.

Words to know:
- **Quality versus grade**: meeting requirements versus the level of features.
- **Cost of quality**: prevention, appraisal, and failure costs.
- **Prevention over inspection**: stop errors rather than catch them.
- **Pareto chart**: bars sorted to show the few causes making most problems.
- **Control chart**: plots a process over time to spot unusual variation.
- **Fishbone diagram**: a picture of possible causes of a problem.

## Vocabulary

- **Quality:** how well a product meets requirements. **Grade:** a category of features. Low grade can be fine. Low quality never is.
- **Precision:** measurements cluster. **Accuracy:** they sit near the true value.
- **Manage quality (assurance):** are we following a good process? Audits and process analysis.
- **Control quality:** does this output conform? Inspection and testing.
- **Verified deliverables** then go to scope validation.

The PM is ultimately accountable for quality, and the team builds it in. Prevention beats inspection: fixing a defect found by a customer usually costs far more than one found in design.

## Cost of quality

| Conformance (money spent to avoid failure) | Nonconformance (money lost through failure) |
|---|---|
| Prevention: training, standards, design reviews | Internal failure: rework, scrap |
| Appraisal: testing, inspections | External failure: warranty, liability, lost reputation |

The outline also links cost of quality with sustainability: scrapped work carries an environmental cost as well.

## Tools

| Tool | Answers |
|---|---|
| Cause-and-effect (fishbone) | What might cause this? |
| Pareto chart | Which few causes matter most? |
| Histogram | How are values distributed? |
| Scatter diagram | Do two variables move together? Correlation only |
| Control chart | Is the process stable? |
| Check sheet | How often does each thing occur? |
| Flowchart | Where does the process break? |

**Control charts:** the mean sits in the middle, control limits usually at ±3 SD. A point beyond a limit, or **seven consecutive points on one side of the mean** (the rule of seven), is a signal of an assignable cause. Control limits describe the process. Specification limits come from the customer. A stable process can still miss spec.

**Sigma coverage:** ±1σ 68.27%, ±2σ 95.45%, ±3σ 99.73%.

**Improvement:** Plan-Do-Check-Act; Kaizen, small steady change; Lean, remove waste; Six Sigma, reduce variation; root cause with five whys. In agile, the retrospective and definition of done carry this load.

```js run
const pts = [10, 11, 12, 11, 12, 11, 13, 12, 11, 9];
const mean = 10, run = pts.reduce((b, p) => (p > mean ? { c: b.c + 1, m: Math.max(b.m, b.c + 1) } : { c: 0, m: b.m }), { c: 0, m: 0 }).m;
console.log(`longest run above mean: ${run}`);
```

Eight consecutive points sit above the mean. All are inside limits, and still the process needs investigating.

## Exercise: Pareto cut

Print each defect type's cumulative percent in descending order until it reaches 80% or more.

```js exercise id=pareto
const d = { Docs: 6, UI: 45, DB: 15, Build: 4, API: 30 };
// TODO lines like "UI 45%"
```
```text expect id=pareto
UI 45%
API 75%
DB 90%
```
```js solution id=pareto
const d = { Docs: 6, UI: 45, DB: 15, Build: 4, API: 30 };
const total = Object.values(d).reduce((a, b) => a + b);
let cum = 0;
for (const [k, v] of Object.entries(d).sort((a, b) => b[1] - a[1])) {
  cum += v;
  console.log(`${k} ${Math.round(cum * 100 / total)}%`);
  if (cum * 100 / total >= 80) break;
}
```

## Exercise: cost of quality

```js exercise id=coq
const c = { prevention: 20, appraisal: 30, internal: 40, external: 90 };
// TODO print conformance, nonconformance, and nonconformance share of total to whole percent
```
```text expect id=coq
conformance 50
nonconformance 130
share 72%
```
```js solution id=coq
const c = { prevention: 20, appraisal: 30, internal: 40, external: 90 };
const a = c.prevention + c.appraisal, b = c.internal + c.external;
console.log("conformance " + a);
console.log("nonconformance " + b);
console.log(`share ${Math.round(b * 100 / (a + b))}%`);
```

## Interview check

**Q: QA says pass and the customer rejects. What does that tell you?**
> The test measured the wrong thing. Compare acceptance criteria with the real need, then handle through defect repair or a change.

**Q: Assurance or control: a process audit?**
> Assurance. It examines how we work, not a specific output.

**Q: All points are inside control limits. Is the process fine?**
> Not always. Seven in a row on one side suggests a shift. And it may still miss specification.

**Q: Why is a scatter diagram not proof?**
> It shows correlation. Cause needs reasoning or experiment.

**Q: How do you argue for prevention spending?**
> Show cost of nonconformance. External failure usually dwarfs the prevention cost.
