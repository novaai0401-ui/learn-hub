---
title: Parameters, headers, GET vs POST
description: Where request parameters come from, how the container merges query string and form body, multi-valued parameters, character encoding and the GET/POST semantics interviewers probe.
minutes: 12
objectives:
  - Explain how getParameter unifies query-string and form-body parameters
  - Handle multi-valued parameters and URL decoding
  - State the semantic and practical differences between GET and POST
---

## Explain it like I'm 10

When you fill in a form or click a link, the browser sends small pieces of information to the server, like "name = Mia". These are parameters. Some ride along in the web address itself, others travel tucked inside the request's body. There are also headers: notes about the request, like which language you prefer.

Think of posting a parcel. Writing on the outside of the envelope is like the address bar: anyone handling it can see it. Things packed inside the box are like the body. Stickers such as "Fragile" or "Deliver in English" are like headers.

Tiny example: the address /search?q=cats&page=2 carries q = "cats" and page = "2". A form that sends POST with colour=red and colour=blue gives one name with two values, so you ask for all values to get both.

Words to know:
- **Parameter**: a name and value sent by the browser, like q = cats.
- **Query string**: the part of a web address after the question mark that holds parameters.
- **Request body**: the hidden part of a request that can carry form data or files.
- **Header**: a labelled note about the request, such as Accept-Language or Content-Type.
- **GET vs POST**: GET asks to read something and should not change anything; POST sends data that may change things.
- **Character encoding**: the rule for turning letters into bytes, such as UTF-8, so names like "Zoë" survive the trip.


## Where parameters come from

`request.getParameter("q")` hides two sources:

1. the **query string** (`/search?q=jsp&page=2`) — for any method;
2. the **body** of a `POST` (or `PUT`) with `Content-Type: application/x-www-form-urlencoded`.

The container URL-decodes both (`%20` → space, `+` → space in forms) and merges them into one
`Map<String, String[]>`. Query-string values come **first** in `getParameterValues`. Reading the
body with `getInputStream()`/`getReader()` *before* `getParameter()` means the container never parses
the form — a classic "why is my parameter null?" bug. `multipart/form-data` needs `@MultipartConfig`
(Servlet 3.0) or a library; `getParameter` returns `null` for file parts otherwise.

| Method | Returns | Notes |
|---|---|---|
| `getParameter(n)` | first value or `null` | `""` for `?q=` (present but empty) |
| `getParameterValues(n)` | `String[]` or `null` | checkboxes, multi-select |
| `getParameterMap()` | unmodifiable `Map<String,String[]>` | |
| `getHeader(n)` | first header value or `null` | header names are case-insensitive |
| `getHeaders(n)` | `Enumeration<String>` | `Accept`, `Cookie` can repeat |

## A parameter parser in plain Java

```java run
import java.net.URLDecoder;
import java.nio.charset.StandardCharsets;
import java.util.*;

class FakeRequest {
    private final Map<String, List<String>> params = new LinkedHashMap<>();
    private final Map<String, String> headers = new TreeMap<>(String.CASE_INSENSITIVE_ORDER);

    FakeRequest(String method, String uri, String body) {
        int q = uri.indexOf('?');
        if (q >= 0) parse(uri.substring(q + 1));              // query string first
        if (method.equals("POST") && body != null) parse(body); // then form body
    }
    private void parse(String encoded) {
        for (String pair : encoded.split("&")) {
            if (pair.isEmpty()) continue;
            int eq = pair.indexOf('=');
            String k = eq < 0 ? pair : pair.substring(0, eq);
            String v = eq < 0 ? "" : pair.substring(eq + 1);
            params.computeIfAbsent(URLDecoder.decode(k, StandardCharsets.UTF_8), x -> new ArrayList<>())
                  .add(URLDecoder.decode(v, StandardCharsets.UTF_8));
        }
    }
    void header(String n, String v) { headers.put(n, v); }
    String getHeader(String n) { return headers.get(n); }
    String getParameter(String n) { List<String> v = params.get(n); return v == null ? null : v.get(0); }
    String[] getParameterValues(String n) { List<String> v = params.get(n); return v == null ? null : v.toArray(new String[0]); }
}

public class ParamsDemo {
    public static void main(String[] args) {
        FakeRequest r = new FakeRequest("POST", "/search?q=jsp+el&tag=web", "tag=java&tag=legacy&empty=&page=2");
        r.header("Content-Type", "application/x-www-form-urlencoded");

        System.out.println("q      = " + r.getParameter("q"));                 // decoded '+'
        System.out.println("tag    = " + Arrays.toString(r.getParameterValues("tag"))); // query first
        System.out.println("empty  = [" + r.getParameter("empty") + "]");     // "" not null
        System.out.println("missing= " + r.getParameter("missing"));         // null
        System.out.println("page   = " + Integer.parseInt(r.getParameter("page")));
        System.out.println("ctype  = " + r.getHeader("content-type"));         // case-insensitive
    }
}
```

## GET vs POST

| | GET | POST |
|---|---|---|
| Semantics | safe, idempotent, read | non-idempotent, create/change |
| Data | query string (visible, logged, bookmarkable, ~2–8 KB practical limit) | body (any size, not in history/logs) |
| Caching | cacheable by browsers/proxies | not cached by default |
| Browser refresh | just re-fetches | "Resubmit form?" dialog — double submits |
| Encoding | URL-encoded only | form-urlencoded, multipart, JSON… |

"POST is secure because the data is hidden" is **wrong** — both are plain text without TLS. The
real reasons to use POST are semantics, size, and keeping secrets out of URLs/logs/Referer headers.
The refresh problem is solved by the **POST-redirect-GET** pattern (next lesson).

### Character encoding

`request.setCharacterEncoding("UTF-8")` must be called **before** the first `getParameter`, or the
body is decoded with the container default (ISO-8859-1 in old Tomcat). Query strings use the
connector's `URIEncoding` (UTF-8 since Tomcat 8). Containers ship a `CharacterEncodingFilter`
(Spring Boot enables one automatically) so it is set for every request.

## Exercise: build a form-handling servlet

Implement `handle` so it returns the lines below. Rules: `name` required (else `400 name required`);
`langs` may repeat and should be joined with `,`; `age` optional, default `0`; non-numeric `age`
is `400 age must be a number`.

```java exercise id=form-params
import java.util.*;

class FakeRequest {
    private final Map<String, List<String>> params = new LinkedHashMap<>();
    FakeRequest(String query) {
        for (String pair : query.split("&")) {
            if (pair.isEmpty()) continue;
            int eq = pair.indexOf('=');
            String k = eq < 0 ? pair : pair.substring(0, eq);
            String v = eq < 0 ? "" : pair.substring(eq + 1);
            params.computeIfAbsent(k, x -> new ArrayList<>()).add(v);
        }
    }
    String getParameter(String n) { List<String> v = params.get(n); return v == null ? null : v.get(0); }
    String[] getParameterValues(String n) { List<String> v = params.get(n); return v == null ? null : v.toArray(new String[0]); }
}

public class Main {
    static String handle(FakeRequest req) {
        // TODO: implement the rules; success -> "200 name=<name> age=<age> langs=<a,b>"
        return "500 not implemented";
    }

    public static void main(String[] args) {
        System.out.println(handle(new FakeRequest("name=Ann&age=31&langs=java&langs=sql")));
        System.out.println(handle(new FakeRequest("name=Bob")));
        System.out.println(handle(new FakeRequest("age=5")));
        System.out.println(handle(new FakeRequest("name=&age=5")));
        System.out.println(handle(new FakeRequest("name=Cid&age=old")));
    }
}
```

```text expect id=form-params
200 name=Ann age=31 langs=java,sql
200 name=Bob age=0 langs=
400 name required
400 name required
400 age must be a number
```

```java solution id=form-params
import java.util.*;

class FakeRequest {
    private final Map<String, List<String>> params = new LinkedHashMap<>();
    FakeRequest(String query) {
        for (String pair : query.split("&")) {
            if (pair.isEmpty()) continue;
            int eq = pair.indexOf('=');
            String k = eq < 0 ? pair : pair.substring(0, eq);
            String v = eq < 0 ? "" : pair.substring(eq + 1);
            params.computeIfAbsent(k, x -> new ArrayList<>()).add(v);
        }
    }
    String getParameter(String n) { List<String> v = params.get(n); return v == null ? null : v.get(0); }
    String[] getParameterValues(String n) { List<String> v = params.get(n); return v == null ? null : v.toArray(new String[0]); }
}

public class Main {
    static String handle(FakeRequest req) {
        String name = req.getParameter("name");
        if (name == null || name.isBlank()) return "400 name required";
        int age = 0;
        String ageRaw = req.getParameter("age");
        if (ageRaw != null && !ageRaw.isEmpty()) {
            try { age = Integer.parseInt(ageRaw); }
            catch (NumberFormatException e) { return "400 age must be a number"; }
        }
        String[] langs = req.getParameterValues("langs");
        String joined = langs == null ? "" : String.join(",", langs);
        return "200 name=" + name + " age=" + age + " langs=" + joined;
    }

    public static void main(String[] args) {
        System.out.println(handle(new FakeRequest("name=Ann&age=31&langs=java&langs=sql")));
        System.out.println(handle(new FakeRequest("name=Bob")));
        System.out.println(handle(new FakeRequest("age=5")));
        System.out.println(handle(new FakeRequest("name=&age=5")));
        System.out.println(handle(new FakeRequest("name=Cid&age=old")));
    }
}
```

## Interview check

- **`getParameter` returns `null` for a POSTed field. Common causes?**
  > The body was already consumed via `getInputStream`/`getReader` (e.g. by a logging filter); the content type is `multipart/form-data` without `@MultipartConfig`; or it is JSON — `getParameter` only parses `application/x-www-form-urlencoded`.
- **Difference between `getParameter` and `getAttribute`?**
  > Parameters are `String`s sent by the client (query/form), read-only. Attributes are arbitrary `Object`s set server-side with `setAttribute` to pass data between servlet, filters and JSP within one request.
- **Is POST more secure than GET?**
  > Not in transit — both are plaintext without TLS. POST keeps data out of URLs, browser history, server access logs and `Referer` headers, and allows larger payloads; those are the real benefits.
- **Why must `setCharacterEncoding` be called before `getParameter`?**
  > Parameters are parsed lazily on the first `getParameter*` call using the encoding in force at that moment; later changes are ignored. Hence a filter at the front of the chain.
- **What is idempotency and why does it matter for GET?**
  > Repeating the request has the same effect as doing it once. Browsers, proxies and crawlers assume GET is safe/idempotent and may prefetch, retry or cache it — a GET that deletes a row will be executed by a link prefetcher.
