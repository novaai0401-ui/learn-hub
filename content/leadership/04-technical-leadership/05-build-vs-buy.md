---
title: Build vs buy
description: Deciding between building, buying, or adopting open source with total cost of ownership, strategic differentiation and exit costs.
minutes: 12
objectives:
  - List the factors beyond licence price in a build vs buy decision
  - Compute multi-year total cost of ownership and the break-even point
  - Plan for exit and vendor risk
---

## Explain it like I'm 10

When you need a tool, you can build it yourself, pay for one, or use a free open-source one. The right choice depends on the full cost over time and whether the tool makes your product special.

**Picture it:** you need a birthday cake. Baking costs flour and your time, and you can make it exactly how you like. Buying one is quick but costs more each time. If cake-making is what your bakery is famous for, you bake. If you just need a cake for a party, you buy.

**Tiny example:** buying costs 20,000 a year. Building costs 50,000 once plus 5,000 a year to look after. In year three building has cost 65,000 and buying 60,000; by year four building is cheaper, 70,000 versus 80,000. Break-even falls between years three and four.

Also count the cost of switching away later, called exit cost.

**Words to know:**
- **Build / buy / adopt**: make it, pay a vendor, or use open source.
- **TCO**: total cost of ownership, including setup, upkeep and people.
- **Differentiation**: what makes your product stand out.
- **Break-even**: the point where two options have cost the same.
- **Vendor lock-in / exit cost**: how hard and costly it is to leave a supplier.

## The core question

**Is this capability a differentiator for our business?** If customers choose you because of it, build (or at least own it). If it is commodity (auth, feature flags, error tracking, analytics, search infrastructure), buying or adopting open source usually wins, because your engineers' time is your scarcest resource.

## Factors

| Factor | Build | Buy (SaaS / vendor) | Open source (self-host) |
|---|---|---|---|
| Upfront cost | high (engineering time) | low | medium (integration) |
| Ongoing cost | maintenance, on-call, security patches | licence, often per seat or usage | upgrades, hosting, on-call |
| Time to value | slow | fast | medium |
| Fit to needs | exact | partial, roadmap not yours | partial, can fork |
| Control and data | full | limited, data leaves you | full |
| Exit cost | n/a | migration, data export, contracts | low to medium |
| Risk | team leaves, knowledge lost | vendor price rise, shutdown, outage | project abandoned, licence change |

Licence changes are a real risk: several popular infrastructure projects moved from open-source licences to source-available ones in recent years, forcing users to re-evaluate.

## TCO, not price

Total cost of ownership over a realistic horizon (3 years is common) includes **engineering time** at a loaded cost, not just invoices.

```js run
const loadedCostPerEngYear = 180000;
const build = { upfront: 1.5 * loadedCostPerEngYear, perYear: 0.5 * loadedCostPerEngYear };
const buy = { upfront: 0.2 * loadedCostPerEngYear, perYear: 60000 + 0.1 * loadedCostPerEngYear };
const tco = (o, years) => o.upfront + o.perYear * years;
for (const y of [1, 2, 3, 5]) console.log(`year ${y}: build ${tco(build, y)} vs buy ${tco(buy, y)}`);
```

Here buying is cheaper at every horizon shown, before even counting time to value. Build only wins if the capability is strategic or the vendor cannot meet a hard requirement (data residency, latency, scale).

## Exercise: break-even year

Write `breakEven(build, buy, maxYears)` returning the first whole year `y` (1..maxYears) at which the cumulative cost of building is **less than or equal to** the cumulative cost of buying, using `upfront + perYear * y`. Return `"never"` if it does not happen within `maxYears`.

```js exercise id=break-even
function breakEven(build, buy, maxYears) {
  // TODO
  return "never";
}
console.log(breakEven({ upfront: 300000, perYear: 50000 }, { upfront: 20000, perYear: 150000 }, 5));
console.log(breakEven({ upfront: 270000, perYear: 90000 }, { upfront: 36000, perYear: 78000 }, 10));
console.log(breakEven({ upfront: 100000, perYear: 10000 }, { upfront: 0, perYear: 60000 }, 5));
```

```text expect id=break-even
3
never
2
```

```js solution id=break-even
function breakEven(build, buy, maxYears) {
  for (let y = 1; y <= maxYears; y++) {
    if (build.upfront + build.perYear * y <= buy.upfront + buy.perYear * y) return y;
  }
  return "never";
}
console.log(breakEven({ upfront: 300000, perYear: 50000 }, { upfront: 20000, perYear: 150000 }, 5));
console.log(breakEven({ upfront: 270000, perYear: 90000 }, { upfront: 36000, perYear: 78000 }, 10));
console.log(breakEven({ upfront: 100000, perYear: 10000 }, { upfront: 0, perYear: 60000 }, 5));
```

## Telling a build vs buy story

> We needed feature flags across 12 micro-frontends. A team proposed building a flag service. I wrote a one-page comparison: build ~1.5 engineer-years upfront plus on-call; buy ~$60k/year with SDKs for React and Node. Flags were not a differentiator. I recommended buying, with an internal thin wrapper (`useFlag`) so we could swap vendors, and an exit clause for data export. We integrated in three weeks. Two years later we switched vendors in a sprint because of the wrapper.

The wrapper is the senior move: buy, but **isolate the dependency** behind your own interface.

## Interview check

**Q: How do you decide build vs buy?**
> Is it a differentiator? Then lean build. Otherwise compare 3-year TCO including engineering time and on-call, time to value, fit, data/compliance constraints, vendor and exit risk. Most commodity capabilities should be bought or adopted.

**Q: Why is licence price a poor comparison?**
> It ignores integration, maintenance, upgrades, on-call and opportunity cost of engineers, which usually dominate. Building "for free" costs engineer-years.

**Q: How do you reduce vendor lock-in when you buy?**
> Wrap the vendor SDK behind your own interface, keep data exportable, prefer open standards (OpenTelemetry, OpenFeature), and negotiate exit terms.

**Q: What are the risks of adopting open source?**
> Abandonment, security vulnerabilities, licence changes, and self-hosting operational cost. Assess maintainer health, release cadence and licence, and budget for upgrades.

**Q: When would you build despite a vendor existing?**
> When it is core to your product's differentiation, when no vendor meets a hard constraint (data residency, latency, scale, cost at your volume), or when the integration cost approaches the build cost.
