---
title: JUnit 5 and 6
description: Jupiter from scratch, lifecycle, parameterized tests, and a mini engine in plain Java.
minutes: 13
objectives:
  - Set up JUnit with Maven or Gradle
  - Use lifecycle, nested and parameterized tests
  - Explain what JUnit 6 changed
---

## Explain it like I'm 10

JUnit is the main testing framework for Java. Tests are methods marked with annotations, it has setup and cleanup hooks, and it can run one test with many inputs. This lesson also builds a mini version in plain Java to show how it finds and runs tests.

It is like a school's exam system. Each question is labelled "test". Before each exam, desks are set up; after, they are cleared. One question can be asked with many different numbers.

Tiny example: a method marked Test checks a new cart is empty. A ParameterizedTest runs one squares check with rows 1 gives 1, 2 gives 4, 3 gives 9. BeforeEach creates a fresh cart before every test, and JUnit even makes a new test object for each test, so nothing leaks.

Words to know:
- JUnit: the standard Java testing framework.
- Jupiter: the name of JUnit 5's programming model.
- Annotation: a label in Java, written with an at sign.
- Lifecycle: the order of setup, test and cleanup.
- Parameterized test: one test run with many inputs.
- Engine: the part that discovers and runs tests.
- Reflection: Java code inspecting classes and methods at run time.

## Versions

**JUnit 6** shipped on 30 September 2025. The programming model is still **Jupiter** (`org.junit.jupiter.api`), so what people call "JUnit 5" code carries over. JUnit 6 sets a Java 17 and Kotlin 2.2 baseline and a single version for Platform, Jupiter and Vintage. Maven Central showed 6.1.3 as the latest when this was checked. On Java 8 or 11 you stay on 5.x.

What can bite on upgrade: `@CsvSource` moved from univocity to FastCSV, so characters after a closing quote now throw; `junit-platform-runner` and Surefire or Failsafe below 3.0.0 are gone; and the API carries JSpecify nullability annotations.

The architecture: **Platform** launches tests, **Jupiter** is the API and engine, **Vintage** runs JUnit 3/4 tests.

```xml
<dependency>
  <groupId>org.junit.jupiter</groupId>
  <artifactId>junit-jupiter</artifactId>
  <version>${junit.version}</version>
  <scope>test</scope>
</dependency>
```

Maven Surefire discovers `*Test` classes. Gradle: `test { useJUnitPlatform() }`.

```java
import static org.junit.jupiter.api.Assertions.*;
import org.junit.jupiter.api.*;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;

@DisplayName("Cart")
class CartTest {
    Cart cart;

    @BeforeEach void setUp() { cart = new Cart(); }

    @Test void startsEmpty() {
        assertAll(
            () -> assertEquals(0, cart.size()),
            () -> assertTrue(cart.isEmpty()));
    }

    @Test void rejectsNegative() {
        var e = assertThrows(IllegalArgumentException.class, () -> cart.add(-1));
        assertEquals("negative", e.getMessage());
    }

    @ParameterizedTest
    @CsvSource({"1,1", "2,4", "3,9"})
    void squares(int in, int want) { assertEquals(want, in * in); }

    @Nested class WhenItemAdded {
        @BeforeEach void add() { cart.add(1); }
        @Test void notEmpty() { assertFalse(cart.isEmpty()); }
    }
}
```

Jupiter creates a **new instance per test method** by default, so instance fields are not shared. `@BeforeAll` must be static unless you use `@TestInstance(Lifecycle.PER_CLASS)`.

Also: `@Tag("slow")` for filtering, `@ExtendWith` for extensions (Mockito, Spring), `@TempDir`, `@Timeout`, `@Disabled`. Parallel execution is enabled with `junit.jupiter.execution.parallel.enabled=true` in `junit-platform.properties`.

## A mini engine (no JUnit dependency)

This uses annotations and reflection, which is what the real engine is built on.

```java run
import java.lang.annotation.*;
import java.lang.reflect.*;
import java.util.*;

public class Mini {
    @Retention(RetentionPolicy.RUNTIME) @interface Test {}
    @Retention(RetentionPolicy.RUNTIME) @interface BeforeEach {}

    public static class Sample {
        int n;
        @BeforeEach public void init() { n = 1; }
        @Test public void a_passes() { if (n != 1) throw new AssertionError("n"); n++; }
        @Test public void b_isolated() { if (n != 1) throw new AssertionError("shared"); }
        @Test public void c_fails() { throw new AssertionError("boom"); }
    }

    public static void main(String[] args) throws Exception {
        Method[] ms = Sample.class.getDeclaredMethods();
        Arrays.sort(ms, Comparator.comparing(Method::getName));
        for (Method m : ms) {
            if (!m.isAnnotationPresent(Test.class)) continue;
            Object inst = Sample.class.getDeclaredConstructor().newInstance(); // new instance per test
            for (Method b : ms) if (b.isAnnotationPresent(BeforeEach.class)) b.invoke(inst);
            try { m.invoke(inst); System.out.println("PASS " + m.getName()); }
            catch (InvocationTargetException e) { System.out.println("FAIL " + m.getName() + ": " + e.getCause().getMessage()); }
        }
    }
}
```

## Exercise: fix the failing test

Boundary check. `isAdult(18)` should be true. Fix the method (do not change the table).

```java exercise id=junitfix
public class Fix {
    static boolean isAdult(int age) { return age > 18; }
    public static void main(String[] args) {
        int[][] table = {{17, 0}, {18, 1}, {19, 1}};
        boolean ok = true;
        for (int[] r : table) ok &= isAdult(r[0]) == (r[1] == 1);
        System.out.println(ok ? "PASS" : "FAIL");
    }
}
```

```text expect id=junitfix
PASS
```

```java solution id=junitfix
public class Fix {
    static boolean isAdult(int age) { return age >= 18; }
    public static void main(String[] args) {
        int[][] table = {{17, 0}, {18, 1}, {19, 1}};
        boolean ok = true;
        for (int[] r : table) ok &= isAdult(r[0]) == (r[1] == 1);
        System.out.println(ok ? "PASS" : "FAIL");
    }
}
```

## Interview check

**Q: What are Platform, Jupiter and Vintage?**
> Platform discovers and launches, Jupiter is the modern API and engine, and Vintage runs old JUnit tests.

**Q: JUnit 5 versus 6 for a developer?**
> The Jupiter API is largely the same. JUnit 6 needs Java 17, unifies versions, swaps the CSV parser to FastCSV, and needs Surefire 3.

**Q: Why are instance fields safe between tests?**
> Jupiter makes a new class instance per method by default.

**Q: `assertAll` purpose?**
> It runs all the grouped assertions and reports every failure rather than stopping at the first.

**Q: Why must `@BeforeAll` be static?**
> It runs before any instance exists, unless you switch to per-class lifecycle.
