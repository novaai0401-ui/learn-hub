---
title: Cucumber in Java
description: Annotations, JUnit Platform engine, dependency injection, data tables and parallel runs.
minutes: 10
objectives:
  - Wire Cucumber into JUnit 5
  - Share state with dependency injection
  - Run in parallel
---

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

Dependencies: `io.cucumber:cucumber-java`, `cucumber-junit-platform-engine`, `org.junit.platform:junit-platform-suite`, and `cucumber-picocontainer` or `cucumber-spring` for injection. Without shared static fields, scenarios stay independent. Parallelism uses `cucumber.execution.parallel.enabled=true` in `junit-platform.properties`.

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
> JUnit Platform properties; each scenario must own its data.

**Q: What replaced SpecFlow?**
> Reqnroll, a community fork, after SpecFlow's end of life.
