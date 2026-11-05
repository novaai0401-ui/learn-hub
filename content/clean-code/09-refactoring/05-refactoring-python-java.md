---
title: The same refactor in Python and Java
description: Where the before and after differ because the idioms differ.
minutes: 9
objectives:
  - Use comprehensions, dataclasses and generators in Python
  - Use records, streams, and sealed types in Java
---

## Explain it like I'm 10

The same clean-up ideas work in different languages, but each language has its own best tools for the job. Python has dataclasses and comprehensions; modern Java has records and streams. Learning both shows the idea is bigger than any one language.

Think of tidying two different houses. One has drawers, the other has shelves. The goal, putting things where they belong, is the same, but you use what each house has.

Tiny example: in Python, a dictionary `{"name": "Ana", "score": 9}` passed everywhere becomes `@dataclass class Player`. In Java, a class with 4 setters becomes `record Player(String name, int score)`.

Words to know:
- **Dataclass**: a Python shortcut for simple classes that hold data.
- **Comprehension**: Python's one-line way to build a list from a loop.
- **Record**: a Java type for immutable data with less boilerplate.
- **Stream**: Java's way of chaining operations like filter and map over a collection.
- **Mutable bean**: an old-style Java class full of getters and setters that anyone can change.

## Python: from loops and dicts to dataclasses

```python run
from dataclasses import dataclass

# Before
def top_v1(rows):
    r = []
    for x in rows:
        if x["score"] >= 50:
            r.append(x["name"].title())
    r.sort()
    return r

# After
@dataclass(frozen=True)
class Student:
    name: str
    score: int

PASS_MARK = 50

def passing_names(students):
    return sorted(s.name.title() for s in students if s.score >= PASS_MARK)

print(top_v1([{"name": "bo", "score": 60}, {"name": "al", "score": 70}, {"name": "cy", "score": 10}]))
print(passing_names([Student("bo", 60), Student("al", 70), Student("cy", 10)]))
```

Python idioms beat copied Java patterns: first-class functions replace most Strategy classes, and module functions replace static utility classes.

## Java: from mutable beans to records and streams

```java run
import java.util.*;
import java.util.stream.*;

public class Main {
    record Student(String name, int score) {
        boolean passed() { return score >= 50; }
    }
    public static void main(String[] args) {
        List<Student> all = List.of(new Student("bo", 60), new Student("al", 70), new Student("cy", 10));

        List<String> before = new ArrayList<>();
        for (Student s : all) { if (s.score() >= 50) before.add(s.name()); }
        Collections.sort(before);

        List<String> after = all.stream().filter(Student::passed).map(Student::name).sorted().toList();

        System.out.println(before + " " + after);
    }
}
```

`Student::passed` moved the rule to the data it belongs to. Streams aren't always better: checked exceptions and debugging are awkward inside them.

## Exercise: Python, output locked

Rewrite using a `Counter` and `most_common`. The last line inspects the compiled function to confirm both are really used.

```python exercise id=counter
def top(words):
    d = {}
    for w in words:
        if w in d:
            d[w] = d[w] + 1
        else:
            d[w] = 1
    return sorted(d.items(), key=lambda kv: -kv[1])[0]

print(top(["a", "b", "a"]))
print("most_common" in top.__code__.co_names, "Counter" in top.__code__.co_names)
```

```text expect id=counter
('a', 2)
True True
```

```python solution id=counter
from collections import Counter

def top(words):
    return Counter(words).most_common(1)[0]

print(top(["a", "b", "a"]))
print("most_common" in top.__code__.co_names, "Counter" in top.__code__.co_names)
```

## Exercise: Java, structure checked

Convert `Student` to a record, move the pass rule onto it as `passed()`, and write `passingNames` as a stream. Reflection confirms the shape.

```java exercise id=javastream
import java.util.*;
import java.util.stream.*;

public class Main {
    // TODO: record Student(String name, int score) with boolean passed()
    static class Student {
        String name; int score;
        Student(String name, int score) { this.name = name; this.score = score; }
    }
    static List<String> passingNames(List<Student> all) {
        List<String> names = new ArrayList<>();
        for (Student s : all) { if (s.score >= 50) names.add(s.name); }
        Collections.sort(names);
        return names;
    }
    public static void main(String[] args) {
        System.out.println(passingNames(List.of(new Student("bo", 60), new Student("al", 70), new Student("cy", 10))));
        boolean hasRule = Arrays.stream(Student.class.getDeclaredMethods()).anyMatch(m -> m.getName().equals("passed"));
        System.out.println(Student.class.isRecord() + " " + hasRule);
    }
}
```

```text expect id=javastream
[al, bo]
true true
```

```java solution id=javastream
import java.util.*;
import java.util.stream.*;

public class Main {
    record Student(String name, int score) {
        boolean passed() { return score >= 50; }
    }
    static List<String> passingNames(List<Student> all) {
        return all.stream().filter(Student::passed).map(Student::name).sorted().toList();
    }
    public static void main(String[] args) {
        System.out.println(passingNames(List.of(new Student("bo", 60), new Student("al", 70), new Student("cy", 10))));
        boolean hasRule = Arrays.stream(Student.class.getDeclaredMethods()).anyMatch(m -> m.getName().equals("passed"));
        System.out.println(Student.class.isRecord() + " " + hasRule);
    }
}
```

## Interview check

**Q: What makes code Pythonic versus Java-in-Python?**
> Comprehensions, dataclasses, duck typing, and functions rather than single-method classes.

**Q: What do Java records give?**
> Immutable shallow carriers with generated constructor, accessors, equals, hashCode, and toString.

**Q: When avoid streams?**
> When control flow is complex, exceptions are checked, or a loop is clearer. Parallel streams need a measured reason.

**Q: Why are static utility classes common in Java, not Python?**
> Java has no top-level functions; Python modules already are namespaces.

**Q: Why is `sorted(..., key=...)` stable sort useful in refactoring?**
> Python's sort is stable, so ties keep insertion order, which is observable behaviour you must preserve.
