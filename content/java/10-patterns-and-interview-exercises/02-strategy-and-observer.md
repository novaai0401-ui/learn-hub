---
title: "Behavioral patterns: strategy and observer"
description: Strategy with interfaces, enums and lambdas; observer/listener with registration, ordering, and memory-leak and threading pitfalls.
minutes: 12
objectives:
  - Replace conditionals with the strategy pattern, including lambda strategies
  - Implement an observer/event bus and know its pitfalls
  - Recognise these patterns in the JDK and Spring
---

## Explain it like I'm 10

These are two behaviour patterns. Strategy means "swap the method of doing something without changing the code that uses it". Observer means "let many listeners hear about an event without the sender knowing who they are".

Strategy is like a video game where you choose a character's attack style: sword, bow or magic. The game just says "attack", and the chosen style decides what happens. In shopping, the checkout just says "price this item", and the chosen price plan decides: regular, member with 10 percent off, or VIP.

Observer is like a school newsletter. Parents sign up, and every time there is news, the school sends it to everyone on the list. Parents can unsubscribe. Two things can go wrong: if a parent moves away but never unsubscribes, the school keeps their details forever (a leak), and if one letter bounces, the school should still send the rest.

Example: a cart of 100 and 50 costs 150 for a regular shopper and 135 for a member.

Words to know:
- **Strategy pattern**: choosing an algorithm by plugging in an object or lambda.
- **Observer pattern**: a subject notifying a list of subscribers about events.
- **Subject / observer**: the one sending news / the ones receiving it.
- **Listener**: another name for an observer.
- **Unsubscribe**: removing a listener so it no longer gets events.
- **Lapsed listener**: a listener never removed, which causes a memory leak.

## Strategy

Encapsulate interchangeable algorithms behind one interface and choose at runtime. In modern
Java a strategy is often just a **lambda** for a functional interface (`Comparator` is the JDK's
most famous strategy). Spring injects strategies as beans: `Map<String, PaymentStrategy>`
autowired by bean name is a common idiom to delete a big `switch`.

```java run
import java.util.*;
import java.util.function.*;

interface PricingStrategy { double price(double base); }

enum Tier implements PricingStrategy {          // enum strategies: a closed, named set
    REGULAR { public double price(double b) { return b; } },
    MEMBER  { public double price(double b) { return b * 0.9; } },
    VIP     { public double price(double b) { return Math.max(0, b * 0.8 - 5); } }
}

class Checkout {
    private final PricingStrategy strategy;
    Checkout(PricingStrategy strategy) { this.strategy = strategy; }
    double total(List<Double> items) {
        return items.stream().mapToDouble(strategy::price).sum();
    }
}

public class StrategyDemo {
    public static void main(String[] args) {
        List<Double> cart = List.of(100.0, 50.0);
        for (Tier t : Tier.values()) System.out.println(t + " " + new Checkout(t).total(cart));

        PricingStrategy blackFriday = b -> b / 2;                       // lambda as strategy
        System.out.println("BLACK_FRIDAY " + new Checkout(blackFriday).total(cart));

        Map<String, BinaryOperator<Integer>> ops = new LinkedHashMap<>();
        ops.put("+", Integer::sum);
        ops.put("*", (a, b) -> a * b);
        ops.put("max", Math::max);
        ops.forEach((name, op) -> System.out.println("6 " + name + " 7 = " + op.apply(6, 7)));
    }
}
```

## Observer

A **subject** keeps a list of **observers** and notifies them of events. Decouples publishers
from subscribers (JDK: `PropertyChangeListener`, Swing listeners; `java.util.Observer` is
deprecated). Spring: `ApplicationEventPublisher` + `@EventListener`. Reactive streams
(`Flow`, Reactor) are observer with back-pressure.

Pitfalls:

* **Lapsed listener leak**: observers never unregistered keep their owners alive.
* An observer that throws can stop the rest from being notified: isolate failures.
* Observers modifying the list during notification → `ConcurrentModificationException`:
  iterate a snapshot or use `CopyOnWriteArrayList`.
* Synchronous notification runs on the publisher's thread: slow observers slow the publisher.

```java run
import java.util.*;
import java.util.concurrent.CopyOnWriteArrayList;
import java.util.function.Consumer;

class EventBus<E> {
    private final List<Consumer<E>> listeners = new CopyOnWriteArrayList<>();

    Runnable subscribe(Consumer<E> l) {
        listeners.add(l);
        return () -> listeners.remove(l);          // handle to unsubscribe
    }

    void publish(E event) {
        for (Consumer<E> l : listeners) {
            try {
                l.accept(event);
            } catch (RuntimeException ex) {
                System.out.println("  listener failed: " + ex.getMessage());   // isolate failures
            }
        }
    }
}

record OrderPlaced(String id, double amount) {}

public class ObserverDemo {
    public static void main(String[] args) {
        EventBus<OrderPlaced> bus = new EventBus<>();
        List<String> audit = new ArrayList<>();

        Runnable unsubEmail = bus.subscribe(e -> System.out.println("  email for " + e.id()));
        bus.subscribe(e -> audit.add(e.id()));
        bus.subscribe(e -> { if (e.amount() > 1000) throw new IllegalStateException("fraud check down"); });

        System.out.println("publish A1");
        bus.publish(new OrderPlaced("A1", 20));
        System.out.println("publish B2");
        bus.publish(new OrderPlaced("B2", 5000));

        unsubEmail.run();
        System.out.println("publish C3 after unsubscribe");
        bus.publish(new OrderPlaced("C3", 10));
        System.out.println("audit " + audit);
    }
}
```

## Exercise: pluggable validation strategies

Build `validate(String input, List<Rule> rules)` that returns the names of all **failing** rules
in order, or `[OK]` if none fail. Define the three rules as lambdas.

```java exercise id=rule-strategies
import java.util.*;
import java.util.function.Predicate;

record Rule(String name, Predicate<String> check) {}

public class RuleStrategies {
    static List<String> validate(String input, List<Rule> rules) {
        // TODO
        return List.of();
    }

    public static void main(String[] args) {
        List<Rule> rules = List.of(
            new Rule("min-length", s -> true),     // TODO: at least 8 chars
            new Rule("has-digit", s -> true),      // TODO: contains a digit
            new Rule("has-upper", s -> true));     // TODO: contains an upper-case letter
        System.out.println(validate("Passw0rdX", rules));
        System.out.println(validate("short", rules));
        System.out.println(validate("longpassword1", rules));
    }
}
```

```text expect id=rule-strategies
[OK]
[min-length, has-digit, has-upper]
[has-upper]
```

```java solution id=rule-strategies
import java.util.*;
import java.util.function.Predicate;

record Rule(String name, Predicate<String> check) {}

public class RuleStrategies {
    static List<String> validate(String input, List<Rule> rules) {
        List<String> failed = new ArrayList<>();
        for (Rule r : rules) if (!r.check().test(input)) failed.add(r.name());
        return failed.isEmpty() ? List.of("OK") : failed;
    }

    public static void main(String[] args) {
        List<Rule> rules = List.of(
            new Rule("min-length", s -> s.length() >= 8),
            new Rule("has-digit", s -> s.chars().anyMatch(Character::isDigit)),
            new Rule("has-upper", s -> s.chars().anyMatch(Character::isUpperCase)));
        System.out.println(validate("Passw0rdX", rules));
        System.out.println(validate("short", rules));
        System.out.println(validate("longpassword1", rules));
    }
}
```

## Interview check

- **What problem does the strategy pattern solve?**
  > It replaces conditional logic selecting an algorithm with polymorphism: each algorithm is a class (or lambda) behind one interface, chosen at runtime, so new ones are added without modifying the client (open/closed principle).
- **Strategy vs State?**
  > Same structure. In Strategy the client picks the algorithm; in State the object switches its own behaviour object as its internal state changes.
- **What are the risks of the observer pattern?**
  > Memory leaks from forgotten subscriptions, unpredictable notification order, cascading updates, one failing listener breaking others, and concurrency issues if listeners mutate the list or run on the publisher's thread.
- **Where do you see these patterns in the JDK/Spring?**
  > Strategy: `Comparator`, `ThreadPoolExecutor` rejection handlers, Spring `Resource` loaders. Observer: Swing/AWT listeners, `PropertyChangeSupport`, Spring application events, reactive `Flow`.
