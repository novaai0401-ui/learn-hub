---
title: Caching headers and precompiling JSPs
description: Cache-Control and ETags for server-rendered pages, buffer and trimDirectiveWhitespaces settings, and JspC precompilation to kill first-hit latency.
minutes: 11
objectives:
  - Choose Cache-Control directives for private pages vs static assets
  - Implement conditional GET with ETag / If-None-Match
  - Explain first-request translation cost and precompiling with JspC
---

## Explain it like I'm 10

Making pages fast means not doing work twice. Caching lets the browser keep a copy of a page and ask "has this changed?" instead of downloading it again. Precompiling means turning all the JSPs into Java ahead of time, so the first visitor does not wait while the server converts the page.

Think of a library book. If you already have a copy, you just ask the librarian, "is my edition still the newest?" If yes, keep it; no need to carry a new one home. Precompiling is like the cook making the sauce before the restaurant opens, rather than when the first customer orders.

Tiny example: a page has a version tag "v7". Your browser asks, "I have v7, anything new?" The server says "Not modified" with no page body, which saves time. Without precompiling, the first visitor might wait a second or more while the JSP is translated and compiled; with it, they wait about as long as everyone else.

Words to know:
- **Cache-Control**: a header telling browsers and proxies whether and how long to keep a copy.
- **ETag**: a version label for a response, used to check whether it changed.
- **Conditional GET / 304**: a request that says "send it only if changed", answered by "Not Modified".
- **Buffer**: memory holding page output before it is sent.
- **trimDirectiveWhitespaces**: a page setting that removes blank lines left by directives.
- **JspC / precompiling**: translating and compiling JSPs at build time.


## HTTP caching

| Content | Header |
|---|---|
| Logged-in HTML pages | `Cache-Control: no-store` (or `private, no-cache`) |
| Public HTML that changes | `Cache-Control: no-cache` + `ETag` → cheap 304 revalidation |
| Fingerprinted CSS/JS (`app.3f2a.js`) | `Cache-Control: public, max-age=31536000, immutable` |

Spring's `ShallowEtagHeaderFilter` buffers the response, hashes it into an `ETag`, and returns
**304 Not Modified** with no body when `If-None-Match` matches — saving bandwidth (not CPU: the JSP
still renders). Spring Security adds `Cache-Control: no-cache, no-store` by default for authenticated
responses.

## JSP-level performance

* **First hit cost**: translate → `javac` → load. Precompile at build time with Jasper's **JspC**
  (`jspc-maven-plugin`) and map the generated servlets in `web.xml`, or warm up pages after deploy.
  Production Tomcat: `development=false`, `checkInterval=0` so Jasper stops stat-ing files.
* `<%@ page buffer="8kb" autoFlush="true" %>` — a larger buffer allows redirect/forward later in the
  page (once flushed, the response is committed and `IllegalStateException` follows).
* `<%@ page trimDirectiveWhitespaces="true" %>` drops blank lines left by directives and tags.
* Keep logic out of JSPs; heavy loops over lazy JPA collections cause N+1 queries during rendering
  (the workbench sets `spring.jpa.open-in-view=false` to surface this as `LazyInitializationException`).

## Conditional GET modelled

```java run
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.HexFormat;

public class Main {
    static String etag(String body) throws Exception {
        byte[] d = MessageDigest.getInstance("MD5").digest(body.getBytes(StandardCharsets.UTF_8));
        return "\"0" + HexFormat.of().formatHex(d) + "\"";
    }
    static String respond(String body, String ifNoneMatch) throws Exception {
        String tag = etag(body);
        if (tag.equals(ifNoneMatch)) return "304 Not Modified (0 bytes)";
        return "200 OK ETag=" + tag + " (" + body.length() + " bytes)";
    }
    public static void main(String[] args) throws Exception {
        String page = "<h1>Books (2)</h1>";
        String first = respond(page, null);
        System.out.println(first);
        System.out.println(respond(page, etag(page)));
        System.out.println(respond("<h1>Books (3)</h1>", etag(page)).startsWith("200") ? "changed -> 200" : "?");
    }
}
```

## Exercise: first-hit cost

Jasper recompiles when the `.jsp` timestamp is newer than the compiled class (dev mode). For requests
with jsp timestamps `[1, 1, 2, 2, 2]` and a class that starts at timestamp `0`, print `compile` or
`cached` per request. Then print the same for precompiled mode (class timestamp starts at `2`, no
checks: always `cached`).

```java exercise id=jsp-perf-recompile
public class Main {
    public static void main(String[] args) {
        long[] jspTs = {1, 1, 2, 2, 2};
        long classTs = 0;
        // TODO dev mode: compile when jspTs > classTs, then classTs = jspTs
        // TODO print "--- precompiled" then 5 x cached
    }
}
```

```text expect id=jsp-perf-recompile
compile
cached
compile
cached
cached
--- precompiled
cached
cached
cached
cached
cached
```

```java solution id=jsp-perf-recompile
public class Main {
    public static void main(String[] args) {
        long[] jspTs = {1, 1, 2, 2, 2};
        long classTs = 0;
        for (long ts : jspTs) {
            if (ts > classTs) { System.out.println("compile"); classTs = ts; }
            else System.out.println("cached");
        }
        System.out.println("--- precompiled");
        for (int i = 0; i < jspTs.length; i++) System.out.println("cached");
    }
}
```

## Interview check

- **Why is the first request to a JSP slow?**
  > Translation to Java, compilation and class loading happen on demand. Precompile with JspC or warm up.
- **What does `ShallowEtagHeaderFilter` save?**
  > Bandwidth only — the page is still rendered to compute the hash; a 304 skips sending the body.
- **Why can't you redirect at the bottom of a big JSP?**
  > The buffer flushed, committing headers; `sendRedirect` then throws `IllegalStateException`. Do redirects in the controller.
- **Caching for authenticated pages?**
  > `no-store` so shared proxies and the back button don't expose private data.
