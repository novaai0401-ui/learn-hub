---
title: java.time, off-heap buffers and the FFM API
description: Instant vs LocalDateTime vs ZonedDateTime, Duration vs Period, DST gaps and overlaps, formatting; direct ByteBuffers and the Foreign Function and Memory API.
minutes: 13
objectives:
  - Choose the right java.time type for timestamps, calendar dates and user-facing times
  - Handle DST gaps and overlaps and the Duration vs Period difference
  - Write testable time code with an injected Clock
  - Explain heap vs direct ByteBuffer and the FFM Arena/MemorySegment model
---

## Explain it like I'm 10

Two topics: java.time, Java's date and time toolkit with different types for different questions, and off-heap memory, which lives outside the garbage-collected heap, plus the newer API for using it and calling native code safely.

Time types are different ways to say "when". "This exact moment everywhere" is an Instant. "My birthday, 4 July" is a LocalDate, with no time zone. "9 am in New York" is a ZonedDateTime, which knows New York's clock rules.

Daylight saving makes this tricky. On the day clocks jump forward, "add one day" lands at the same clock time tomorrow, but "add 24 hours" lands an hour later on the clock, because an hour was skipped. Some clock times never happen; others happen twice.

For tests, give code a pretend clock you can move forward.

Off-heap memory is a storage unit outside your house: the garbage collector does not tidy it directly; a plain direct buffer is emptied only when its small key tag is thrown away, maybe late. An Arena gives each unit a clear rental period and empties it at the end.

Example: 31 January 2024 plus one month gives 29 February.

Words to know:
- **Instant**: one exact point on the UTC timeline.
- **LocalDate / ZonedDateTime**: a date with no zone / a date-time with zone rules.
- **Duration / Period**: exact elapsed time / calendar days and months.
- **Clock**: a replaceable time source.
- **Direct ByteBuffer**: a buffer outside the heap.
- **FFM API, Arena, MemorySegment**: native memory access, its lifetime owner, a safe region.

## Which type?

| Type | Represents | Use for |
|---|---|---|
| `Instant` | point on the UTC timeline (nanos since epoch) | event timestamps, DB `timestamptz`, logs |
| `LocalDate` / `LocalTime` / `LocalDateTime` | calendar fields, **no zone** | birthdays, "store opens 09:00" |
| `ZonedDateTime` | local date-time + `ZoneId` rules (DST) | scheduling in a user's zone |
| `OffsetDateTime` | local date-time + fixed offset | APIs / ISO-8601 payloads |
| `Duration` | seconds + nanos (machine time) | timeouts, elapsed |
| `Period` | years, months, days (calendar time) | "add 1 month" |

All are **immutable and thread-safe** (unlike `java.util.Date`, `Calendar` and `SimpleDateFormat`),
so `plusDays` returns a new object. `DateTimeFormatter` is thread-safe and can be a constant.

## DST: Duration vs Period on a transition day

```java run
import java.time.*;
import java.time.format.*;

public class TimeDemo {
    public static void main(String[] args) {
        ZoneId ny = ZoneId.of("America/New_York");
        // US DST starts 2024-03-10 at 02:00 -> clocks jump to 03:00
        ZonedDateTime before = ZonedDateTime.of(2024, 3, 9, 12, 0, 0, 0, ny);
        System.out.println("plus Period 1 day : " + before.plus(Period.ofDays(1)));
        System.out.println("plus Duration 24h : " + before.plus(Duration.ofHours(24)));

        ZonedDateTime gap = ZonedDateTime.of(2024, 3, 10, 2, 30, 0, 0, ny);   // does not exist
        System.out.println("02:30 in the gap  : " + gap);

        LocalDateTime overlapLocal = LocalDateTime.of(2024, 11, 3, 1, 30);     // happens twice
        ZonedDateTime first = overlapLocal.atZone(ny);
        System.out.println("overlap earlier   : " + first.withEarlierOffsetAtOverlap().getOffset());
        System.out.println("overlap later     : " + first.withLaterOffsetAtOverlap().getOffset());

        Instant i = Instant.parse("2024-06-01T12:00:00Z");
        System.out.println("same instant Tokyo: " + i.atZone(ZoneId.of("Asia/Tokyo")).toLocalDateTime());
        System.out.println("Jan 31 + 1 month  : " + LocalDate.of(2024, 1, 31).plusMonths(1));
        System.out.println("formatted         : " + DateTimeFormatter.ofPattern("dd MMM uuuu").format(LocalDate.of(2024, 7, 4)));
        System.out.println("between           : " + Period.between(LocalDate.of(2020, 2, 29), LocalDate.of(2024, 3, 1)));
    }
}
```

Note `uuuu` (proleptic year) vs `yyyy` (year-of-era) and the classic bug `YYYY` (week-based year),
which prints the wrong year around 31 December.

## Testable time with Clock

Never call `Instant.now()` deep in business logic; inject a `Clock` and use `Clock.fixed` in tests.

```java exercise id=clock-expiry
import java.time.*;

class Session {
    private final Clock clock;
    private final Instant expiresAt;

    Session(Clock clock, Duration ttl) {
        this.clock = clock;
        this.expiresAt = Instant.now().plus(ttl);    // TODO: use the injected clock
    }

    boolean expired() {
        return false;                                // TODO: expired when the clock's now is not before expiresAt
    }

    Duration remaining() {
        return Duration.ZERO;                        // TODO: time until expiry, never negative
    }
}

class TestClock extends Clock {
    private Instant now;
    TestClock(Instant start) { now = start; }
    void advance(Duration d) { now = now.plus(d); }
    @Override public Instant instant() { return now; }
    @Override public ZoneId getZone() { return ZoneOffset.UTC; }
    @Override public Clock withZone(ZoneId zone) { return this; }
}

public class ClockExpiry {
    public static void main(String[] args) {
        TestClock clock = new TestClock(Instant.parse("2024-01-01T00:00:00Z"));
        Session s = new Session(clock, Duration.ofMinutes(30));
        System.out.println("at t0: expired=" + s.expired() + " remaining=" + s.remaining());
        clock.advance(Duration.ofMinutes(20));
        System.out.println("at t0+20m: expired=" + s.expired() + " remaining=" + s.remaining());
        clock.advance(Duration.ofMinutes(25));
        System.out.println("at t0+45m: expired=" + s.expired() + " remaining=" + s.remaining());
    }
}
```

```text expect id=clock-expiry
at t0: expired=false remaining=PT30M
at t0+20m: expired=false remaining=PT10M
at t0+45m: expired=true remaining=PT0S
```

```java solution id=clock-expiry
import java.time.*;

class Session {
    private final Clock clock;
    private final Instant expiresAt;

    Session(Clock clock, Duration ttl) {
        this.clock = clock;
        this.expiresAt = clock.instant().plus(ttl);
    }

    boolean expired() {
        return !clock.instant().isBefore(expiresAt);
    }

    Duration remaining() {
        Duration d = Duration.between(clock.instant(), expiresAt);
        return d.isNegative() ? Duration.ZERO : d;
    }
}

class TestClock extends Clock {
    private Instant now;
    TestClock(Instant start) { now = start; }
    void advance(Duration d) { now = now.plus(d); }
    @Override public Instant instant() { return now; }
    @Override public ZoneId getZone() { return ZoneOffset.UTC; }
    @Override public Clock withZone(ZoneId zone) { return this; }
}

public class ClockExpiry {
    public static void main(String[] args) {
        TestClock clock = new TestClock(Instant.parse("2024-01-01T00:00:00Z"));
        Session s = new Session(clock, Duration.ofMinutes(30));
        System.out.println("at t0: expired=" + s.expired() + " remaining=" + s.remaining());
        clock.advance(Duration.ofMinutes(20));
        System.out.println("at t0+20m: expired=" + s.expired() + " remaining=" + s.remaining());
        clock.advance(Duration.ofMinutes(25));
        System.out.println("at t0+45m: expired=" + s.expired() + " remaining=" + s.remaining());
    }
}
```

## Off-heap: direct ByteBuffers

`ByteBuffer.allocate(n)` is a `byte[]` on the heap. `ByteBuffer.allocateDirect(n)` is native memory
outside the heap: the OS can do I/O on it without a copy (NIO channels, Netty), and it does not add
GC copying cost. Downsides: allocation is slow (pool them), the memory is freed only when the small
`ByteBuffer` object is collected (a Cleaner), and it is capped by `-XX:MaxDirectMemorySize`, giving
`OutOfMemoryError: Cannot reserve ... bytes of direct buffer memory`, which heap dumps barely show.
Track it with Native Memory Tracking.

```java
ByteBuffer buf = ByteBuffer.allocateDirect(1024).order(ByteOrder.LITTLE_ENDIAN);
buf.putInt(42).putLong(7L);
buf.flip();                       // switch from writing to reading: limit = position, position = 0
int a = buf.getInt();
```

## The Foreign Function and Memory API (final in Java 22)

FFM (JEP 454) replaces `sun.misc.Unsafe` memory access and much of JNI:

- `Arena` owns memory with a clear lifetime: `Arena.ofConfined()` (one thread, closed by
  try-with-resources), `ofShared()`, `ofAuto()` (GC-managed), `global()`.
- `MemorySegment` is a bounds-checked, lifetime-checked region; access after close throws instead
  of crashing the JVM.
- `Linker.nativeLinker().downcallHandle(...)` calls C functions; `jextract` generates bindings from headers.

```java
try (Arena arena = Arena.ofConfined()) {
    MemorySegment seg = arena.allocate(ValueLayout.JAVA_INT, 10);   // 10 ints, off-heap
    for (int i = 0; i < 10; i++) seg.setAtIndex(ValueLayout.JAVA_INT, i, i * i);
    int nine = seg.getAtIndex(ValueLayout.JAVA_INT, 3);

    Linker linker = Linker.nativeLinker();
    MethodHandle strlen = linker.downcallHandle(
        linker.defaultLookup().find("strlen").orElseThrow(),
        FunctionDescriptor.of(ValueLayout.JAVA_LONG, ValueLayout.ADDRESS));
    long len = (long) strlen.invokeExact(arena.allocateFrom("hello"));   // 5
}                                                                       // memory freed here, deterministically
```

Native access prints a warning unless enabled with `--enable-native-access=ALL-UNNAMED`
(it is a restricted method).

## Interview check

- **Instant vs LocalDateTime?**
  > Instant is an absolute point on the UTC timeline. LocalDateTime is just calendar fields with no zone, so it cannot be converted to an instant without choosing a zone. Store timestamps as Instant.
- **Duration vs Period across a DST change?**
  > Duration adds exact elapsed seconds (24h may land at 13:00 after spring-forward). Period adds calendar days, keeping the same local time.
- **Why was SimpleDateFormat a problem?**
  > It is mutable and not thread-safe, so a shared static instance corrupts output under concurrency. `DateTimeFormatter` is immutable and safe to share.
- **How do you test time-dependent code?**
  > Inject a `java.time.Clock` and pass `Clock.fixed` or `Clock.offset` in tests instead of calling `now()` directly.
- **Heap vs direct ByteBuffer, and what does FFM add?**
  > Direct buffers live off-heap, avoid copies for I/O but are slow to allocate and freed only on GC. FFM adds explicit lifetimes via Arena, bounds- and lifetime-checked MemorySegments, and a safe way to call native functions.
