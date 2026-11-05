---
title: I/O and NIO basics
description: Byte vs character streams, decorators and buffering, charsets, java.nio.file Files and Path, channels and buffers, and blocking vs non-blocking I/O.
minutes: 12
objectives:
  - Choose between byte streams, readers/writers and the Files API
  - Explain the decorator design of java.io and why buffering matters
  - Contrast classic blocking I/O with NIO channels, buffers and selectors
---

## Explain it like I'm 10

I/O means input and output: reading and writing files, network data and other streams of information. Java has the classic way (java.io), a modern file helper (Files and Path), and NIO, which lets one thread look after many connections.

Classic I/O is water pipes screwed together. Start with a pipe of raw bytes, add a piece that turns bytes into letters, a bucket so you do not turn the tap for every drop (buffering), maybe a squeezer (compression). Each layer wraps the one before. Turning bytes into letters needs an agreed code, like UTF-8, so always name it.

NIO is a receptionist watching a wall of phone lights: instead of one person stuck waiting on each phone, one person answers whichever lines ring.

A buffer is a tray with a marker: fill it, then "flip" it so the marker returns to the start, and read back what you put in.

Example: "naïve café" has fewer letters than UTF-8 bytes, because some letters take two bytes.

Words to know:
- **Stream (I/O)**: a flow of bytes or characters.
- **Reader / Writer**: character streams.
- **Charset**: the code mapping characters to bytes, such as UTF-8.
- **Buffering**: fewer, bigger reads and writes.
- **Decorator**: an object wrapping another to add a feature.
- **Channel / Buffer / Selector**: NIO's connection, data tray and many-connection watcher.

## java.io: streams and decorators

| | Bytes | Characters |
|---|---|---|
| Read | `InputStream` (`FileInputStream`, `ByteArrayInputStream`) | `Reader` (`FileReader`, `StringReader`) |
| Write | `OutputStream` | `Writer` |
| Bridge | `InputStreamReader` / `OutputStreamWriter` **with an explicit charset** | |
| Decorators | `BufferedInputStream`, `DataInputStream`, `GZIPInputStream` | `BufferedReader` (`readLine`), `PrintWriter` |

java.io is the textbook **decorator pattern**: wrap a source in layers that add buffering,
decoding or compression. Unbuffered `read()` can mean one system call per byte; always buffer.

```java run
import java.io.*;
import java.nio.charset.StandardCharsets;
import java.util.zip.*;

public class IoDecorators {
    public static void main(String[] args) throws IOException {
        String text = "line one\nline two\nnaïve café\n";

        // Characters -> bytes with an explicit charset, then compress, all by wrapping
        ByteArrayOutputStream raw = new ByteArrayOutputStream();
        try (Writer w = new BufferedWriter(new OutputStreamWriter(new GZIPOutputStream(raw), StandardCharsets.UTF_8))) {
            w.write(text);
        }
        System.out.println("utf-8 bytes: " + text.getBytes(StandardCharsets.UTF_8).length + ", chars: " + text.length());

        // ... and back: bytes -> decompress -> decode -> buffered lines
        try (BufferedReader r = new BufferedReader(new InputStreamReader(
                new GZIPInputStream(new ByteArrayInputStream(raw.toByteArray())), StandardCharsets.UTF_8))) {
            String line;
            int n = 0;
            while ((line = r.readLine()) != null) System.out.println(++n + ": " + line.length() + " chars");
        }

        // DataOutputStream writes primitives in a fixed big-endian binary format
        ByteArrayOutputStream bin = new ByteArrayOutputStream();
        try (DataOutputStream out = new DataOutputStream(bin)) {
            out.writeInt(258);
            out.writeUTF("hi");
        }
        try (DataInputStream in = new DataInputStream(new ByteArrayInputStream(bin.toByteArray()))) {
            System.out.println(bin.size() + " bytes -> " + in.readInt() + " " + in.readUTF());
        }
    }
}
```

> Never rely on the platform default charset (`new FileReader(file)` before Java 18). Specify
> `StandardCharsets.UTF_8`. Java 18 made UTF-8 the default.

## java.nio.file (Java 7+): Path and Files

The modern file API. `Path` replaces `File`; `Files` has one-liners for common tasks and throws
meaningful exceptions (`NoSuchFileException`) instead of returning `false`.

```java
Path p = Path.of("data", "users.csv");                 // relative path
List<String> lines = Files.readAllLines(p);             // UTF-8; loads all into memory
String all = Files.readString(p);                       // Java 11
Files.writeString(p, "a,b\n", StandardOpenOption.CREATE, StandardOpenOption.APPEND);

try (Stream<String> s = Files.lines(p)) {               // lazy; MUST be closed
    long errors = s.filter(l -> l.contains("ERROR")).count();
}
try (Stream<Path> tree = Files.walk(Path.of("src"))) {
    tree.filter(f -> f.toString().endsWith(".java")).forEach(System.out::println);
}
Files.copy(src, dst, StandardCopyOption.REPLACE_EXISTING);
Files.move(tmp, target, StandardCopyOption.ATOMIC_MOVE);  // atomic rename for safe writes
```

## NIO: channels, buffers, selectors

* **Buffer**: fixed-capacity container with `position`, `limit`, `capacity`. Write into it, then
  `flip()` to read, `clear()`/`compact()` to write again. `allocateDirect` lives outside the heap
  (fewer copies for I/O, costlier to allocate).
* **Channel**: bidirectional connection to a file/socket (`FileChannel`, `SocketChannel`).
  `FileChannel.transferTo` can use zero-copy `sendfile`.
* **Selector**: one thread monitors many non-blocking channels for readiness. This is what Netty,
  and therefore Spring WebFlux and many servers, build on.

```java run
import java.nio.ByteBuffer;
import java.nio.CharBuffer;
import java.nio.charset.StandardCharsets;

public class Buffers {
    static String state(ByteBuffer b) { return "pos=" + b.position() + " lim=" + b.limit() + " cap=" + b.capacity(); }

    public static void main(String[] args) {
        ByteBuffer buf = ByteBuffer.allocate(8);
        System.out.println("new      " + state(buf));
        buf.put((byte) 'J').put((byte) 'V').put((byte) 'M');
        System.out.println("after put " + state(buf));
        buf.flip();                                     // switch to reading
        System.out.println("flipped  " + state(buf));
        StringBuilder sb = new StringBuilder();
        while (buf.hasRemaining()) sb.append((char) buf.get());
        System.out.println("read " + sb + " " + state(buf));
        buf.clear();                                    // ready to write again (data not erased)
        System.out.println("cleared  " + state(buf));

        ByteBuffer encoded = StandardCharsets.UTF_8.encode("é!");
        CharBuffer decoded = StandardCharsets.UTF_8.decode(encoded);
        System.out.println("encoded bytes " + encoded.limit() + ", decoded chars " + decoded.length());
    }
}
```

| | Classic I/O (java.io / blocking sockets) | NIO non-blocking + Selector |
|---|---|---|
| Model | thread per connection, blocks on read | few threads multiplex many channels |
| Code | simple, sequential | event loop, state machines |
| Scale | limited by threads (until virtual threads) | tens of thousands of connections |

## Exercise: count words from a Reader

Read the text through a `BufferedReader` over a `StringReader`, and print the number of lines,
words (split on whitespace, ignoring blank lines) and the longest word.

```java exercise id=reader-stats
import java.io.*;

public class ReaderStats {
    public static void main(String[] args) throws IOException {
        String text = "the quick brown fox\n\njumps over\nthe extraordinarily lazy dog\n";
        int lines = 0, words = 0;
        String longest = "";
        try (BufferedReader r = new BufferedReader(new StringReader(text))) {
            // TODO: readLine loop
        }
        System.out.println(lines + " lines, " + words + " words, longest=" + longest);
    }
}
```

```text expect id=reader-stats
4 lines, 10 words, longest=extraordinarily
```

```java solution id=reader-stats
import java.io.*;

public class ReaderStats {
    public static void main(String[] args) throws IOException {
        String text = "the quick brown fox\n\njumps over\nthe extraordinarily lazy dog\n";
        int lines = 0, words = 0;
        String longest = "";
        try (BufferedReader r = new BufferedReader(new StringReader(text))) {
            String line;
            while ((line = r.readLine()) != null) {
                lines++;
                if (line.isBlank()) continue;
                for (String w : line.trim().split("\\s+")) {
                    words++;
                    if (w.length() > longest.length()) longest = w;
                }
            }
        }
        System.out.println(lines + " lines, " + words + " words, longest=" + longest);
    }
}
```

## Interview check

- **Byte streams vs character streams?**
  > `InputStream`/`OutputStream` move raw bytes; `Reader`/`Writer` move chars and need a charset to convert. Bridge them with `InputStreamReader`/`OutputStreamWriter` and an explicit charset.
- **Why wrap streams in `Buffered*`?**
  > To batch many small reads/writes into few large system calls. Unbuffered byte-at-a-time I/O can be orders of magnitude slower.
- **What does `ByteBuffer.flip()` do?**
  > Sets `limit` to the current `position` and `position` to 0, switching the buffer from being written into to being read from.
- **Blocking I/O vs NIO with selectors?**
  > Blocking I/O dedicates a thread per connection that waits on reads. NIO puts channels in non-blocking mode and a selector tells one thread which channels are ready, scaling to many connections with few threads (the basis of Netty).
- **Why must `Files.lines` be closed?**
  > It lazily holds an open file handle; not closing the stream leaks file descriptors. Use try-with-resources.
