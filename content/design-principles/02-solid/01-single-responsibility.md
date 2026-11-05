---
title: Single Responsibility Principle
description: A module should have one reason to change, meaning one actor it answers to; split by axis of change, not by number of methods.
minutes: 13
objectives:
  - State SRP in Robert Martin's "one actor" form
  - Spot multiple reasons to change in a class
  - Refactor a god class into cohesive collaborators
---

## Explain it like I'm 10

SOLID is five principles for tidy object-oriented code. The first, Single Responsibility, says a piece of code should have one reason to change, meaning it should answer to one group of people.

**Picture it:** a school report card is checked by teachers for marks and by the office for addresses. If one person's job is both, a change in how the office stores addresses could accidentally scramble marks. Better to give the two jobs to two people.

**Tiny example:** one payroll class works out pay (finance cares), turns it into a CSV report (the report owners care) and saves the file (the infrastructure team cares). A change to CSV quoting lands in the same file as the overtime rule and can break it. Splitting into a pay calculator, a CSV formatter and a repository, joined by a thin coordinator, stops that.

It does not mean "one method per class". It means one axis of change.

**Words to know:**
- **SOLID**: Single responsibility, Open/closed, Liskov substitution, Interface segregation, Dependency inversion.
- **Responsibility**: a reason the code might need to change.
- **Actor**: the person or group who asks for those changes.
- **Axis of change**: a direction in which requirements tend to change.
- **Cohesion**: how closely the parts of a module belong together.

## The definition interviewers want

The common phrasing "a class should do one thing" is vague. Robert Martin's refined form (Clean
Architecture, 2017): **"A module should be responsible to one, and only one, actor."** An actor is a
group of stakeholders who request changes: finance, ops, the UI team.

If the CFO's request to change *how overtime is calculated* and the ops request to change *the
report layout* both edit the same class, the class has two responsibilities. Merge conflicts and
accidental breakage follow.

## Violation

```typescript run
class EmployeeReport {
  constructor(private rows: { name: string; hours: number; rate: number }[]) {}

  // Actor 1: finance (pay rules)
  pay(row: { hours: number; rate: number }) {
    const overtime = Math.max(0, row.hours - 40);
    return (row.hours - overtime) * row.rate + overtime * row.rate * 1.5;
  }
  // Actor 2: whoever owns the report format
  toCsv() {
    return ["name,pay", ...this.rows.map((r) => `${r.name},${this.pay(r)}`)].join("\n");
  }
  // Actor 3: infrastructure (where it goes)
  save(store: Map<string, string>) { store.set("report.csv", this.toCsv()); }
}

const store = new Map<string, string>();
new EmployeeReport([{ name: "Ada", hours: 45, rate: 10 }]).save(store);
console.log(store.get("report.csv"));
```

Three reasons to change, one class. A test of pay rules must construct a report; a change to CSV
quoting risks the pay code in the same diff.

## Refactor

```typescript run
type Row = { name: string; hours: number; rate: number };

const PayCalculator = {                            // finance owns this
  pay({ hours, rate }: Row) {
    const ot = Math.max(0, hours - 40);
    return (hours - ot) * rate + ot * rate * 1.5;
  },
};
const CsvFormatter = {                             // report owners own this
  format(lines: { name: string; pay: number }[]) {
    return ["name,pay", ...lines.map((l) => `${l.name},${l.pay}`)].join("\n");
  },
};
class ReportRepository {                           // infrastructure owns this
  constructor(private store: Map<string, string>) {}
  save(name: string, body: string) { this.store.set(name, body); }
}

// A thin coordinator wires them; it changes only when the workflow changes.
function runPayroll(rows: Row[], repo: ReportRepository) {
  const csv = CsvFormatter.format(rows.map((r) => ({ name: r.name, pay: PayCalculator.pay(r) })));
  repo.save("report.csv", csv);
}

const store = new Map<string, string>();
runPayroll([{ name: "Ada", hours: 45, rate: 10 }, { name: "Bo", hours: 30, rate: 20 }], new ReportRepository(store));
console.log(store.get("report.csv"));
```

## Pitfalls

- **Over-splitting.** One-method classes for every verb produces "ravioli code". SRP is about
  *reasons to change*, so things that always change together belong together (high cohesion).
- **SRP applies at every level:** functions, modules, React components (a component that fetches,
  transforms and renders has three reasons to change), and services.

## Exercise: split the user service

`UserService.register` validates, hashes (fake), stores and builds a welcome email. Extract
`validateEmail(email)` (returns boolean: contains exactly one `@` and a `.` after it),
`buildWelcome(name)` (returns `"Welcome, <name>!"`) and keep `register` as a coordinator that returns
`"invalid"` or the welcome text and stores the user.

```typescript exercise id=srp-user
const users = new Map<string, string>();

function validateEmail(email: string): boolean {
  return false; // TODO
}
function buildWelcome(name: string): string {
  return ""; // TODO
}
function register(name: string, email: string): string {
  // TODO: use the helpers; store users.set(email, name) only when valid
  return "invalid";
}

console.log(register("Ada", "ada@example.com"));
console.log(register("Bo", "bo@@example.com"));
console.log(register("Cy", "cy@localhost"));
console.log(users.size);
```

```text expect id=srp-user
Welcome, Ada!
invalid
invalid
1
```

```typescript solution id=srp-user
const users = new Map<string, string>();

function validateEmail(email: string): boolean {
  const parts = email.split("@");
  return parts.length === 2 && parts[0].length > 0 && parts[1].includes(".");
}
function buildWelcome(name: string): string {
  return `Welcome, ${name}!`;
}
function register(name: string, email: string): string {
  if (!validateEmail(email)) return "invalid";
  users.set(email, name);
  return buildWelcome(name);
}

console.log(register("Ada", "ada@example.com"));
console.log(register("Bo", "bo@@example.com"));
console.log(register("Cy", "cy@localhost"));
console.log(users.size);
```

## Interview check

**Q: Define SRP precisely.**
> A module should have one reason to change; Martin's later wording is that it should be responsible
> to one actor, the group of people who would request changes to it.

**Q: How do you detect an SRP violation in a code review?**
> Unrelated imports (DB plus HTTP plus formatting), method groups that never touch each other's
> fields, commits for unrelated features hitting the same file, and tests needing heavy setup for
> one small rule.

**Q: Can SRP be taken too far?**
> Yes: splitting things that always change together creates scattered logic and shotgun surgery.
> The goal is high cohesion, not minimal class size.

**Q: How does SRP apply to React components?**
> Separate data fetching (a hook or container), state logic (a reducer or hook) and rendering
> (presentational component), so a design change does not touch fetch logic.

**Q: SRP versus separation of concerns?**
> Separation of concerns is the general idea of dividing a program by concern; SRP is a specific,
> stakeholder-oriented rule for where to draw module boundaries.
