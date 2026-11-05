---
title: Cucumber in Java
description: Annotations, JUnit Platform engine, dependency injection, data tables and parallel runs.
minutes: 10
objectives:
  - Wire Cucumber into JUnit 5
  - Share state with dependency injection
  - Run in parallel
---

## Explain it like I'm 10

Cucumber also runs on Java. Step definitions are methods marked with annotations, the JUnit Platform runs them, and dependency injection shares objects between step classes. Data tables can be turned into lists of objects, and scenarios can run in parallel.

It is like the same play performed in a different country. The script is the same, but the stage crew speak Java and follow local rules.

Tiny example: a method marked "Given I have {int} items" receives 3. A table of two rows, "apple, 10" and "pear, 20", becomes a list of two item objects with names and prices. Running in parallel, each scenario gets its own fresh objects so they do not clash.

Words to know:
- JVM: the Java virtual machine, which runs Java programs.
- Annotation: a label in Java code, written with an at sign, that adds meaning.
- JUnit Platform: the system that runs Java tests.
- Dependency injection: giving objects what they need from outside instead of creating it inside.
- DataTable: Cucumber's type for tables in steps.
- Parallel runs: running several scenarios at the same time.

## Steps

```java
package com.example;

import io.cucumber.java.en.*;
import static org.junit.jupiter.api.Assertions.assertEquals;

public class AtmSteps {
    private final Account account;                 // injected, per scenario
    public AtmSteps(Account account) { this.account = account; }

    @Given("a balance of {int}")
    public void balance(int n) { account.deposit(n); }

    @When("I withdraw {int}")
    public void withdraw(int n) { account.withdraw(n); }

    @Then("the balance is {int}")
    public void check(int n) { assertEquals(n, account.balance()); }
}
```

## Runner

```java
import org.junit.platform.suite.api.*;

@Suite
@IncludeEngines("cucumber")
@SelectClasspathResource("features")
@ConfigurationParameter(key = "cucumber.glue", value = "com.example")
class RunCucumberTest {}
```

Dependencies: `io.cucumber:cucumber-java`, `cucumber-junit-platform-engine`, `org.junit.platform:junit-platform-suite` (versions from the JUnit and Cucumber BOMs), and `cucumber-picocontainer` or `cucumber-spring` for injection. The suite class matters: Surefire does not discover `.feature` resources itself, so the JUnit Platform Suite engine is the usual route in. Cucumber's README shows `@SelectPackages`; `@SelectClasspathResource` is the same idea for a resource folder. The glue key also exists as the constant `GLUE_PROPERTY_NAME`.

Parallelism is off by default and works per scenario:

```properties
# src/test/resources/junit-platform.properties
cucumber.execution.parallel.enabled=true
cucumber.execution.parallel.config.strategy=fixed
cucumber.execution.parallel.config.fixed.parallelism=4
cucumber.execution.parallel.config.fixed.max-pool-size=4
# serialise scenarios tagged @isolated (no @ in the key)
cucumber.execution.exclusive-resources.isolated.read-write=org.junit.platform.engine.support.hierarchical.ExclusiveResource.GLOBAL_KEY
```

The default strategy is `dynamic`: cores times `dynamic.factor` (1.0). `cucumber.execution.execution-mode.feature=same_thread` keeps a feature's scenarios on one thread, which is all JUnit 4 could do. `max-pool-size` caps threads but does not strictly guarantee concurrent scenarios stay under it. Without shared static fields, scenarios stay independent.

Hooks: `@Before`, `@After`, and `@BeforeAll`, from `io.cucumber.java`. .NET's SpecFlow reached end of life, and Reqnroll is the community successor.

## A runnable taste

```java run
import java.util.*;
import java.util.regex.*;

public class Steps {
    public static void main(String[] args) {
        Map<Pattern, String> defs = new LinkedHashMap<>();
        defs.put(Pattern.compile("^a balance of (\\d+)$"), "balance");
        defs.put(Pattern.compile("^I withdraw (\\d+)$"), "withdraw");
        for (String step : List.of("a balance of 100", "I withdraw 30", "I fly")) {
            String found = "undefined";
            for (var d : defs.entrySet()) {
                Matcher m = d.getKey().matcher(step);
                if (m.matches()) found = d.getValue() + "(" + m.group(1) + ")";
            }
            System.out.println(step + " -> " + found);
        }
    }
}
```

## Exercise: DataTable to objects

Cucumber converts tables to `List<Map<String,String>>`. Do that conversion yourself.

```typescript exercise id=dt
const table = [["name", "age"], ["Ann", "30"], ["Bo", "25"]];
function asMaps(t: string[][]): Record<string, string>[] {
  return []; // TODO
}
console.log(asMaps(table).map((r) => `${r.name}:${r.age}`).join(" "));
```

```text expect id=dt
Ann:30 Bo:25
```

```typescript solution id=dt
const table = [["name", "age"], ["Ann", "30"], ["Bo", "25"]];
function asMaps(t: string[][]): Record<string, string>[] {
  const [head, ...rows] = t;
  return rows.map((r) => Object.fromEntries(head.map((h, i) => [h, r[i]])));
}
console.log(asMaps(table).map((r) => `${r.name}:${r.age}`).join(" "));
```

## Interview check

**Q: How does Cucumber-JVM run under JUnit 5?**
> Through its JUnit Platform engine, selected with a `@Suite` and `@IncludeEngines("cucumber")`.

**Q: How do step classes share state?**
> Constructor injection with PicoContainer or Spring; one instance per scenario.

**Q: Why avoid static state?**
> It leaks between scenarios and breaks parallel runs.

**Q: How do you parallelise?**
> Set `cucumber.execution.parallel.enabled=true` plus a strategy in `junit-platform.properties`. Each scenario must own its data, and tagged exclusive resources serialise those that cannot.

**Q: What replaced SpecFlow?**
> Reqnroll, a community fork, after SpecFlow's end of life.
