---
title: GC tuning and reading GC logs
description: Choosing a collector, G1 regions and mixed collections, the flags that matter, Xms=Xmx, and how to read -Xlog:gc output.
minutes: 13
objectives:
  - Select a collector from latency, throughput and heap-size requirements
  - Explain G1 regions, young, concurrent marking, mixed collections and humongous objects
  - Read a unified GC log line and spot allocation pressure, promotion failure and Full GC
  - Apply a methodical tuning process instead of flag cargo-culting
---

## Explain it like I'm 10

Java has several garbage collectors: some finish the most work overall, some keep every pause tiny. Tuning means picking one and setting a few dials. GC logs are the diary the collector writes, so you can see how it is doing.

Cleaning a school: you can close it for one long weekly clean (lots done, long pause), or have cleaners work during lessons so classes stop only for a moment. G1, Java's usual collector, splits the school into many small rooms and cleans the messiest rooms first.

The diary says "before 336, after 152, out of 512": memory used before and after a clean, out of the total. Good cleans free a lot quickly. A full clean that takes over a second and frees almost nothing is a warning: the rooms hold things people still need, meaning a leak or a building that is too small. Next, look at what is in the rooms; do not twist more dials.

Example: 508 to 490 out of 512 frees only 18, less than a tenth.

Words to know:
- **Collector**: one GC strategy, such as G1 or ZGC.
- **Pause**: time the program stops for the GC.
- **Region**: one of G1's small equal heap chunks.
- **Mixed collection**: a G1 clean of young plus the messiest old regions.
- **Humongous object**: a very large object taking whole regions.
- **Full GC**: a long whole-heap clean, usually trouble.

## Choosing a collector

| Need | Collector | Flag |
|---|---|---|
| Small heap, 1 CPU, containers with < 2 CPUs or < 1792 MB (JVM picks it automatically) | Serial | `-XX:+UseSerialGC` |
| Batch throughput, pauses acceptable | Parallel | `-XX:+UseParallelGC` |
| General purpose, balanced (default since 9) | G1 | `-XX:+UseG1GC` |
| Sub-ms pauses, large heaps | ZGC (generational by default since 23) | `-XX:+UseZGC` |
| Low pause, OpenJDK builds from Red Hat etc. | Shenandoah | `-XX:+UseShenandoahGC` |

## G1 in detail

- The heap is split into equal **regions** (1-32 MB, `-XX:G1HeapRegionSize`); each region is
  Eden, Survivor, Old or Humongous at any time, so generations are not contiguous.
- **Young GC** (stop-the-world): evacuate live objects from Eden and Survivor regions to new
  Survivor/Old regions. G1 resizes the young generation to hit `-XX:MaxGCPauseMillis` (default 200).
- When old occupancy crosses the **IHOP** (`-XX:InitiatingHeapOccupancyPercent`, adaptive by default),
  G1 starts **concurrent marking** (with short Remark and Cleanup pauses).
- **Mixed GCs** follow: young regions plus the old regions with the most garbage ("garbage first"),
  spread over several pauses (`-XX:G1MixedGCCountTarget`).
- **Humongous** objects (>= half a region) go straight into contiguous old regions; many large
  arrays fragment the heap. Fix with a bigger region size or by avoiding huge buffers.
- **Full GC** (single pass, all regions, long pause) is the failure mode: evacuation failure /
  to-space exhausted because marking started too late or the heap is simply too small.

Remembered sets track cross-region pointers so a region can be collected without scanning the
whole heap; card-table write barriers maintain them (part of G1's throughput cost).

## Flags that matter

```text
-Xms4g -Xmx4g                        # equal: no resize pauses, memory committed up front (common in prod)
-XX:MaxRAMPercentage=75              # in containers, size from the cgroup limit instead of -Xmx
-XX:MaxGCPauseMillis=100             # G1 pause goal (a goal, not a guarantee)
-XX:+HeapDumpOnOutOfMemoryError -XX:HeapDumpPath=/dumps
-Xlog:gc*:file=/logs/gc.log:time,uptime,level,tags:filecount=5,filesize=20m
-XX:+AlwaysPreTouch                  # touch pages at startup; avoids page-fault latency later
```

Why `Xms = Xmx`? Growing and shrinking the heap triggers extra GCs and OS commits; for a dedicated
server you want predictable footprint. In Kubernetes also leave headroom: the container limit must
cover heap **plus** metaspace, thread stacks, code cache, direct buffers and GC structures, or the
pod is OOMKilled (exit 137) without any Java `OutOfMemoryError`.

## Reading a GC log

```text
[2.314s][info][gc,start    ] GC(12) Pause Young (Normal) (G1 Evacuation Pause)
[2.314s][info][gc,heap     ] GC(12) Eden regions: 50->0(48)
[2.314s][info][gc,heap     ] GC(12) Survivor regions: 4->5(7)
[2.314s][info][gc,heap     ] GC(12) Old regions: 30->33
[2.314s][info][gc          ] GC(12) Pause Young (Normal) (G1 Evacuation Pause) 336M->152M(512M) 8.412ms
[5.902s][info][gc          ] GC(20) Pause Young (Concurrent Start) (G1 Humongous Allocation) 410M->395M(512M) 12.1ms
[5.950s][info][gc          ] GC(21) Concurrent Mark Cycle 41.7ms
[6.120s][info][gc          ] GC(24) Pause Young (Mixed) (G1 Evacuation Pause) 420M->260M(512M) 15.3ms
[9.004s][info][gc          ] GC(40) Pause Full (G1 Compaction Pause) 508M->490M(512M) 1210.4ms
```

How to read it: `336M->152M(512M)` is heap used before -> after (committed). Healthy young GCs drop
a lot and are short. **Warning signs:**

- `Concurrent Start (G1 Humongous Allocation)`: large arrays forcing marking.
- `Pause Full` that frees little (`508M->490M`): the live set is almost the whole heap, i.e. a leak
  or an undersized heap. Next step is a heap dump, not more flags.
- Old regions growing after every mixed cycle: promotion of objects that should die young
  (caches, oversized batches).
- `To-space exhausted` / `Evacuation Failure`: start marking earlier or give more headroom.

The run cell below reads the same information programmatically (collector names vary by flags,
so it prints only stable facts).

```java run
import java.lang.management.*;
import java.util.*;

public class GcBeans {
    public static void main(String[] args) {
        List<byte[]> keep = new ArrayList<>();
        for (int i = 0; i < 200; i++) {
            byte[] chunk = new byte[100_000];          // churn: mostly short-lived
            if (i % 50 == 0) keep.add(chunk);          // a few survive
        }
        long collections = 0;
        for (GarbageCollectorMXBean gc : ManagementFactory.getGarbageCollectorMXBeans()) {
            collections += Math.max(0, gc.getCollectionCount());
        }
        MemoryUsage heap = ManagementFactory.getMemoryMXBean().getHeapMemoryUsage();
        System.out.println("kept " + keep.size() + " chunks");
        System.out.println("collection count is non-negative: " + (collections >= 0));
        System.out.println("used <= committed: " + (heap.getUsed() <= heap.getCommitted()));
    }
}
```

## A tuning process

1. Define the goal (p99 pause, throughput, footprint) and measure with GC logs / JFR under realistic load.
2. Fix allocation first: allocation rate is the dominant driver of young GC frequency.
3. Right-size the heap: live set after a full GC times 3-4 is a typical starting point.
4. Change one flag at a time; switch collector only if the goal is out of reach (e.g. G1 -> ZGC for pauses).

```java exercise id=gc-log-parse
import java.util.*;
import java.util.regex.*;

public class GcLogParse {
    static final List<String> LOG = List.of(
        "[2.3s][info][gc] GC(12) Pause Young (Normal) (G1 Evacuation Pause) 336M->152M(512M) 8.412ms",
        "[6.1s][info][gc] GC(24) Pause Young (Mixed) (G1 Evacuation Pause) 420M->260M(512M) 15.300ms",
        "[9.0s][info][gc] GC(40) Pause Full (G1 Compaction Pause) 508M->490M(512M) 1210.400ms");

    public static void main(String[] args) {
        // Pattern for "<kind words> <before>M-><after>M(<total>M) <ms>ms"
        Pattern p = Pattern.compile("Pause (\\w+).* (\\d+)M->(\\d+)M\\((\\d+)M\\) ([\\d.]+)ms");
        double maxPause = 0;
        for (String line : LOG) {
            Matcher m = p.matcher(line);
            if (!m.find()) continue;
            // TODO: print "<kind> freed=<before-after>M pause=<ms>ms" and track the max pause.
            //       If kind is "Full" and freed < 10% of total, also print "  WARNING: live set near heap size"
        }
        System.out.printf("max pause %.1f ms%n", maxPause);
    }
}
```

```text expect id=gc-log-parse
Young freed=184M pause=8.412ms
Young freed=160M pause=15.300ms
Full freed=18M pause=1210.400ms
  WARNING: live set near heap size
max pause 1210.4 ms
```

```java solution id=gc-log-parse
import java.util.*;
import java.util.regex.*;

public class GcLogParse {
    static final List<String> LOG = List.of(
        "[2.3s][info][gc] GC(12) Pause Young (Normal) (G1 Evacuation Pause) 336M->152M(512M) 8.412ms",
        "[6.1s][info][gc] GC(24) Pause Young (Mixed) (G1 Evacuation Pause) 420M->260M(512M) 15.300ms",
        "[9.0s][info][gc] GC(40) Pause Full (G1 Compaction Pause) 508M->490M(512M) 1210.400ms");

    public static void main(String[] args) {
        Pattern p = Pattern.compile("Pause (\\w+).* (\\d+)M->(\\d+)M\\((\\d+)M\\) ([\\d.]+)ms");
        double maxPause = 0;
        for (String line : LOG) {
            Matcher m = p.matcher(line);
            if (!m.find()) continue;
            String kind = m.group(1);
            int before = Integer.parseInt(m.group(2)), after = Integer.parseInt(m.group(3));
            int total = Integer.parseInt(m.group(4));
            String ms = m.group(5);
            int freed = before - after;
            System.out.println(kind + " freed=" + freed + "M pause=" + ms + "ms");
            if (kind.equals("Full") && freed < total / 10) System.out.println("  WARNING: live set near heap size");
            maxPause = Math.max(maxPause, Double.parseDouble(ms));
        }
        System.out.printf("max pause %.1f ms%n", maxPause);
    }
}
```

## Interview check

- **How does G1 decide what to collect?**
  > It tracks liveness per region after concurrent marking and, in mixed collections, evacuates the old regions with the most garbage first, choosing how many to fit the pause-time goal.
- **What is a humongous allocation and why does it matter?**
  > An object at least half a region in size, allocated directly into contiguous old regions. It can trigger marking early and fragment the heap; increase region size or avoid huge arrays.
- **Why set -Xms equal to -Xmx?**
  > It avoids resize-driven GCs and gives a fixed, predictable footprint. In containers, prefer `MaxRAMPercentage` and leave room for non-heap memory.
- **A Full GC frees almost nothing. What does that tell you and what next?**
  > The live set fills the heap: either a leak or undersizing. Take a heap dump (`jcmd <pid> GC.heap_dump`) and look at the dominator tree before touching flags.
- **When would you move from G1 to ZGC?**
  > When tail-latency goals need consistent sub-millisecond pauses, especially on large heaps, and you can afford some throughput and memory overhead.
