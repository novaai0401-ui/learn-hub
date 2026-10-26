---
title: "@Scheduled: fixedRate, fixedDelay and cron"
description: How the scheduler fires tasks, the difference between fixedRate and fixedDelay when a run is slow, cron expressions, the single-thread default, and running jobs safely on many pods.
minutes: 11
objectives:
  - Predict start times for fixedRate vs fixedDelay with slow tasks
  - Read Spring's six-field cron expressions and zones
  - Explain why scheduled jobs need distributed locking in a cluster
---

## The annotations

```java
@EnableScheduling
@SpringBootApplication class App { }

@Component
class Jobs {
    @Scheduled(fixedRate = 5000)                        // start every 5 s, measured start-to-start
    void heartbeat() { }

    @Scheduled(fixedDelay = 5000, initialDelay = 10000) // wait 5 s after the previous run FINISHES
    void pollQueue() { }

    @Scheduled(cron = "0 0 2 * * MON-FRI", zone = "Europe/Berlin")  // sec min hour day month weekday
    void nightlyReport() { }
}
```

* Spring cron has **six** fields (seconds first), unlike Unix cron's five. Macros: `@hourly`, `@daily`, `@weekly`.
* Durations can be properties: `fixedDelayString = "${jobs.poll:PT5S}"`.
* Boot's `TaskScheduler` has **one thread** by default (`spring.task.scheduling.pool.size=1`). A slow job delays all others.
  With Java 21 set `spring.threads.virtual.enabled=true` or raise the pool size.

## fixedRate vs fixedDelay on a virtual clock

With one scheduler thread, a fixedRate task that overruns does not run concurrently with itself; the next run starts immediately
after the late one finishes. Durations in this model are milliseconds:

```java run
import java.util.*;

public class Main {
    static void simulate(String mode, long period, long[] durations) {
        long nextPlanned = 0, clock = 0;
        StringBuilder sb = new StringBuilder(mode + ": ");
        for (long d : durations) {
            long start = Math.max(clock, nextPlanned);
            long end = start + d;
            sb.append("[").append(start).append("-").append(end).append("] ");
            nextPlanned = mode.equals("fixedRate") ? nextPlanned + period : end + period;
            clock = end;
        }
        System.out.println(sb.toString().trim());
    }

    public static void main(String[] args) {
        long[] durations = {200, 1500, 200, 200};      // the 2nd run is slow
        simulate("fixedRate", 1000, durations);
        simulate("fixedDelay", 1000, durations);
    }
}
```

fixedRate tries to keep a cadence (and catches up after a slow run); fixedDelay guarantees a gap between runs — the right choice for polling.

## Running on many instances

Every pod runs every `@Scheduled` method. For "exactly one instance" jobs:

* **ShedLock** (`@SchedulerLock(name = "nightlyReport", lockAtMostFor = "PT30M")`) storing the lock in a DB/Redis table.
* A Kubernetes `CronJob` that runs a one-shot container instead of an in-app scheduler.
* Quartz in clustered JDBC mode for complex calendars and misfire handling.

Exceptions thrown from a scheduled method are logged and the schedule continues; they are not propagated anywhere. Add metrics/alerts.

## Exercise: a minimal cron matcher

Spring cron fields support `*`, a number, ranges `a-b`, lists `a,b` and steps `*/n`. Implement `fieldMatches` and use it to decide
whether `"0 */15 9-17 * * *"` fires at given times.

```java exercise id=cron-match
public class Main {
    static boolean fieldMatches(String field, int value) {
        // TODO: support "*", "*/n", "a-b", "a,b,c" and a plain number
        return false;
    }

    static boolean fires(String cron, int sec, int min, int hour) {
        String[] f = cron.split(" ");
        return fieldMatches(f[0], sec) && fieldMatches(f[1], min) && fieldMatches(f[2], hour);
    }

    public static void main(String[] args) {
        String cron = "0 */15 9-17 * * *";
        int[][] times = {{0, 0, 9}, {0, 15, 12}, {0, 20, 12}, {30, 45, 10}, {0, 0, 18}, {0, 45, 17}};
        for (int[] t : times)
            System.out.printf("%02d:%02d:%02d %s%n", t[2], t[1], t[0], fires(cron, t[0], t[1], t[2]) ? "FIRE" : "-");
        System.out.println(fieldMatches("1,3,5", 3) + " " + fieldMatches("1,3,5", 4));
    }
}
```

```text expect id=cron-match
09:00:00 FIRE
12:15:00 FIRE
12:20:00 -
10:45:30 -
18:00:00 -
17:45:00 FIRE
true false
```

```java solution id=cron-match
public class Main {
    static boolean fieldMatches(String field, int value) {
        for (String part : field.split(",")) {
            if (part.equals("*")) return true;
            if (part.startsWith("*/")) { if (value % Integer.parseInt(part.substring(2)) == 0) return true; continue; }
            if (part.contains("-")) {
                String[] r = part.split("-");
                if (value >= Integer.parseInt(r[0]) && value <= Integer.parseInt(r[1])) return true;
                continue;
            }
            if (Integer.parseInt(part) == value) return true;
        }
        return false;
    }

    static boolean fires(String cron, int sec, int min, int hour) {
        String[] f = cron.split(" ");
        return fieldMatches(f[0], sec) && fieldMatches(f[1], min) && fieldMatches(f[2], hour);
    }

    public static void main(String[] args) {
        String cron = "0 */15 9-17 * * *";
        int[][] times = {{0, 0, 9}, {0, 15, 12}, {0, 20, 12}, {30, 45, 10}, {0, 0, 18}, {0, 45, 17}};
        for (int[] t : times)
            System.out.printf("%02d:%02d:%02d %s%n", t[2], t[1], t[0], fires(cron, t[0], t[1], t[2]) ? "FIRE" : "-");
        System.out.println(fieldMatches("1,3,5", 3) + " " + fieldMatches("1,3,5", 4));
    }
}
```

## Interview check

**Q: fixedRate vs fixedDelay?**
> fixedRate measures start-to-start (keeps cadence, may run back-to-back after an overrun); fixedDelay measures end-to-start (guaranteed pause).

**Q: Why might a scheduled job silently stop running on time?**
> The default scheduler pool has one thread; another job is blocked or slow. Increase `spring.task.scheduling.pool.size` or use async execution.

**Q: Your app runs on 4 pods and the nightly email is sent 4 times. Fix?**
> Distributed lock (ShedLock), leader election, or move the job to a Kubernetes CronJob / external scheduler.

**Q: How is Spring cron different from Unix cron?**
> Six fields with seconds first, optional `zone`, and macros like `@daily`; Unix cron has five fields starting at minutes.
