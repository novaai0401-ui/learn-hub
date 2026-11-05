---
title: Heap, stack and JVM memory areas
description: What lives on the stack vs heap, metaspace, pass-by-value of references, StackOverflowError vs OutOfMemoryError, and escape analysis.
minutes: 12
objectives:
  - Place locals, objects, statics and class metadata in the right memory area
  - Explain why Java is always pass-by-value
  - Distinguish StackOverflowError from the OutOfMemoryError variants
---

## Explain it like I'm 10

A running Java program splits its memory into areas with different jobs. The big two are the stack, a small private notepad for each thread, and the heap, a big shared room where all objects live.

Each student in a school has a notepad (the stack). Starting a task adds a fresh page with scribbles for that task; finishing tears it off. The shared art room (the heap) holds the actual projects. A page can say "my project is on table 4", but the project sits in the art room.

Start tasks inside tasks forever and the notepad runs out of pages: StackOverflowError. Fill the art room and there is no space left: OutOfMemoryError. A separate cupboard (metaspace) stores the plans for each kind of object.

Example: a method given the number 5 adds 1 to its own copy; the caller still has 5. A method given "table 4" can add glitter to that project, and everyone sees it.

Where the picture stops working: the JIT can notice a small object never leaves one task and skip putting it in the art room at all.

Words to know:
- **Stack**: per-thread memory for each call's local variables.
- **Heap**: shared memory holding all objects.
- **Reference**: a value pointing to an object on the heap.
- **Metaspace**: memory for class information.
- **Escape analysis**: the JIT checking whether an object leaves its method.

## Runtime data areas

| Area | Per | Holds | Failure |
|---|---|---|---|
| **Heap** | JVM (shared) | all objects and arrays, including their instance fields; static fields (inside the `Class` mirror) | `OutOfMemoryError: Java heap space` |
| **Stack** | thread | one **frame** per call: local variables (primitives and *references*), operand stack | `StackOverflowError` |
| **Metaspace** (Java 8+, replaced PermGen) | JVM, native memory | class metadata, method bytecode, runtime constant pool | `OutOfMemoryError: Metaspace` |
| PC register / native stack | thread | current instruction, JNI frames | |
| Code cache | JVM | JIT-compiled machine code | |
| Direct memory | JVM | `ByteBuffer.allocateDirect`, NIO | `OutOfMemoryError: Direct buffer memory` |

The String pool lives on the heap since Java 7.

```java run
public class StackVsHeap {
    static int depth = 0;
    static void recurse() { depth++; recurse(); }

    static void reassign(StringBuilder sb) { sb = new StringBuilder("new"); }   // changes local copy only
    static void mutate(StringBuilder sb) { sb.append("+mutated"); }            // same object
    static void bump(int x) { x++; }

    public static void main(String[] args) {
        int local = 5;                                 // primitive on main's stack frame
        StringBuilder sb = new StringBuilder("orig");  // reference on the stack, object on the heap

        bump(local);
        reassign(sb);
        mutate(sb);
        System.out.println(local + " " + sb);         // 5 orig+mutated: Java passes copies of values

        try {
            recurse();
        } catch (StackOverflowError e) {
            System.out.println("StackOverflowError after deep recursion: " + (depth > 1000));
        }

        Runtime rt = Runtime.getRuntime();
        System.out.println("max heap is positive: " + (rt.maxMemory() > 0));
    }
}
```

> **Pass-by-value, always.** For objects the value copied is the *reference*. A method can mutate
> the object the caller sees, but cannot make the caller's variable point somewhere else.

## Escape analysis

The JIT may prove an object never **escapes** the method (not stored in a field, not returned,
not passed to unknown code) and then apply **scalar replacement**: its fields become locals and no
heap allocation happens at all. "All objects live on the heap" is the language model; the
optimised machine code may differ.

## Key flags

```
-Xms512m -Xmx2g            initial / max heap
-Xss1m                     thread stack size
-XX:MaxMetaspaceSize=256m  cap metaspace (unbounded by default)
-XX:+HeapDumpOnOutOfMemoryError -XX:HeapDumpPath=/dumps
-XX:MaxRAMPercentage=75    container-aware heap sizing (prefer this in Kubernetes)
```

## Exercise: predict pass-by-value

Without running it first, fill in the four `TODO` strings with what you expect, then run to check.
The program prints `true` for each correct prediction.

```java exercise id=pass-by-value
import java.util.*;

public class PassByValue {
    static void a(List<String> l) { l.add("x"); }
    static void b(List<String> l) { l = new ArrayList<>(); l.add("y"); }
    static void c(int[] arr) { arr[0] = 99; }
    static void d(String s) { s = s + "!"; }

    public static void main(String[] args) {
        List<String> list = new ArrayList<>();
        a(list); b(list);
        int[] arr = { 1 };
        c(arr);
        String s = "hi";
        d(s);

        String p1 = "TODO";   // list.toString()
        String p2 = "TODO";   // String.valueOf(list.size())
        String p3 = "TODO";   // String.valueOf(arr[0])
        String p4 = "TODO";   // s
        System.out.println(p1.equals(list.toString()));
        System.out.println(p2.equals(String.valueOf(list.size())));
        System.out.println(p3.equals(String.valueOf(arr[0])));
        System.out.println(p4.equals(s));
    }
}
```

```text expect id=pass-by-value
true
true
true
true
```

```java solution id=pass-by-value
import java.util.*;

public class PassByValue {
    static void a(List<String> l) { l.add("x"); }
    static void b(List<String> l) { l = new ArrayList<>(); l.add("y"); }
    static void c(int[] arr) { arr[0] = 99; }
    static void d(String s) { s = s + "!"; }

    public static void main(String[] args) {
        List<String> list = new ArrayList<>();
        a(list); b(list);
        int[] arr = { 1 };
        c(arr);
        String s = "hi";
        d(s);

        String p1 = "[x]";
        String p2 = "1";
        String p3 = "99";
        String p4 = "hi";
        System.out.println(p1.equals(list.toString()));
        System.out.println(p2.equals(String.valueOf(list.size())));
        System.out.println(p3.equals(String.valueOf(arr[0])));
        System.out.println(p4.equals(s));
    }
}
```

## Interview check

- **What is stored on the stack vs the heap?**
  > Each thread's stack holds frames with local primitives and references; objects, arrays and their fields live on the shared heap. Class metadata lives in metaspace (native memory).
- **Is Java pass-by-reference?**
  > No, strictly pass-by-value. Object arguments pass a copy of the reference, so the callee can mutate the object but cannot rebind the caller's variable.
- **StackOverflowError vs OutOfMemoryError?**
  > `StackOverflowError`: a thread's stack is exhausted, usually unbounded recursion. `OutOfMemoryError`: the heap (or metaspace, direct memory, native threads) cannot satisfy an allocation even after GC.
- **What replaced PermGen and why?**
  > Metaspace in Java 8, allocated in native memory and auto-sized, removing the fixed PermGen limit that caused `OutOfMemoryError: PermGen space` in apps with many classes or redeploys.
- **What is escape analysis?**
  > A JIT analysis that determines whether an object can be seen outside the method or thread; if not, it can eliminate locks on it and replace the allocation with scalars (no heap allocation).
