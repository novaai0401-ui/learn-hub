---
title: Argument binding, ResponseEntity and content negotiation
description: How @PathVariable/@RequestParam/@RequestBody are resolved, how to shape the response with ResponseEntity, and how the Accept header picks a message converter.
minutes: 13
objectives:
  - Choose the right binding annotation and know its defaults
  - Build precise responses (status, headers, Location) with ResponseEntity
  - Implement Accept-header negotiation with quality values
---

## Explain it like I'm 10

A request carries information in different places: in the URL path, after a question mark, and in the body. Spring pulls each piece into your method's inputs. On the way out, you choose the status code and headers, and Spring picks the format the client asked for.

Think of a parcel. The address on the label is the path, a sticky note on top is the query, and what is inside the box is the body. On the way back, you choose the stamp ("delivered", "not found") and the language of the reply letter based on what the sender asked for.

Tiny example: GET /books/7?lang=en gives id 7 from the path and lang en from the query. A POST body {"title":"Holes"} becomes a Book object. Returning ResponseEntity.created(uri) sends 201 "created" plus a Location header saying where the new book lives. If Accept says application/json, the reply is JSON.

**Words to know**
- **@PathVariable**: a value taken from the URL path.
- **@RequestParam**: a value from the query string after ?.
- **@RequestBody**: the request body converted into an object.
- **ResponseEntity**: a way to set status, headers and body of a reply.
- **Status code**: a number like 200, 201 or 404 describing the result.
- **Content negotiation**: choosing the reply format from the Accept header.
- **Message converter**: turns objects into JSON or other formats and back.

## Where each piece of the request comes from

| Annotation | Source | Notes |
|---|---|---|
| `@PathVariable Long id` | URI template segment | type conversion via `ConversionService`; mismatch → 400 |
| `@RequestParam(defaultValue="0") int page` | query string or form body | required by default; missing → 400 |
| `@RequestHeader("X-Trace") String trace` | HTTP header | |
| `@CookieValue`, `@MatrixVariable` | cookie / matrix params | rare |
| `@RequestBody BookDto dto` | body, via `HttpMessageConverter` chosen by `Content-Type` | unreadable → 400 (`HttpMessageNotReadableException`); unsupported type → 415 |
| `@ModelAttribute` / plain POJO | query/form params bound by setter names | the default for non-annotated complex types |
| `HttpServletRequest`, `Principal`, `Pageable`, `Locale` | resolved by built-in resolvers | |

`@RequestBody` reads the stream **once**; a second `@RequestBody` parameter fails. A `GET` body is ignored by convention.
Jackson maps JSON to the DTO using getters/setters or a single constructor (`@JsonCreator` when ambiguous); unknown properties
fail by default in raw Jackson but Boot sets `FAIL_ON_UNKNOWN_PROPERTIES=false`.

## Shaping the response

```java
@PostMapping
public ResponseEntity<Book> create(@Valid @RequestBody Book book) {
    Book saved = service.create(book);
    return ResponseEntity.created(URI.create("/api/books/" + saved.getId()))   // 201 + Location header
                         .body(saved);
}

@DeleteMapping("/{id}") @ResponseStatus(HttpStatus.NO_CONTENT)                  // 204, no ResponseEntity needed
public void delete(@PathVariable Long id) { service.delete(id); }

@GetMapping("/{id}")
public ResponseEntity<Book> get(@PathVariable Long id) {
    return service.find(id).map(ResponseEntity::ok).orElse(ResponseEntity.notFound().build());
}
```

Return the plain object when 200 with no headers is right; use `ResponseEntity` whenever status or headers vary; use
`@ResponseStatus` for a fixed non-200 status. ETag / `Cache-Control` go on `ResponseEntity` too (`.eTag(...)`, `.cacheControl(...)`).

## Content negotiation

The client's `Accept` header is parsed into media types with quality values; Spring intersects them with the `produces`
clauses and the registered `HttpMessageConverter`s, highest quality first. No overlap → `406 Not Acceptable`.
Since Spring 5.3 path-extension negotiation (`/books.xml`) is off; a `format` query parameter can be enabled explicitly.

```java run
import java.util.*;

class MediaType implements Comparable<MediaType> {
    final String type; final double q; final int order;
    MediaType(String type, double q, int order) { this.type = type; this.q = q; this.order = order; }

    static List<MediaType> parseAccept(String header) {
        List<MediaType> out = new ArrayList<>();
        String[] parts = header.split(",");
        for (int i = 0; i < parts.length; i++) {
            String[] tokens = parts[i].trim().split(";");
            double q = 1.0;
            for (int j = 1; j < tokens.length; j++) {
                String t = tokens[j].trim();
                if (t.startsWith("q=")) q = Double.parseDouble(t.substring(2));
            }
            out.add(new MediaType(tokens[0].trim(), q, i));
        }
        Collections.sort(out);
        return out;
    }
    boolean includes(String concrete) {          // */* and text/* wildcards
        if (type.equals("*/*")) return true;
        if (type.endsWith("/*")) return concrete.startsWith(type.substring(0, type.length() - 1));
        return type.equals(concrete);
    }
    public int compareTo(MediaType o) {
        if (o.q != q) return Double.compare(o.q, q);                    // higher q first
        int wild = Integer.compare(wildcardLevel(), o.wildcardLevel()); // more specific first
        return wild != 0 ? wild : Integer.compare(order, o.order);
    }
    int wildcardLevel() { return type.equals("*/*") ? 2 : type.endsWith("/*") ? 1 : 0; }
}

class Negotiator {
    final List<String> producible;  // what the handler + converters can write, in registration order
    Negotiator(String... producible) { this.producible = Arrays.asList(producible); }

    String select(String acceptHeader) {
        for (MediaType accepted : MediaType.parseAccept(acceptHeader))
            for (String p : producible)
                if (accepted.q > 0 && accepted.includes(p)) return "200 Content-Type: " + p;
        return "406 Not Acceptable";
    }
}

public class Main {
    public static void main(String[] args) {
        Negotiator n = new Negotiator("application/json", "application/xml");
        String[] accepts = { "application/json", "application/xml", "text/html, application/xml;q=0.9, */*;q=0.8",
                             "*/*", "text/html", "application/json;q=0, application/xml" };
        for (String a : accepts) System.out.println(String.format("%-48s -> %s", "Accept: " + a, n.select(a)));
    }
}
```

The browser-style header (`text/html, application/xml;q=0.9, */*;q=0.8`) ends up with XML — the highest-quality type the
server can actually produce. `q=0` means "never".

## Exercise 1: `@RequestParam` defaults and required-ness

Implement `resolve`: a missing parameter uses `defaultValue` when provided; if there is no default and the parameter is required
the result is `400 Required parameter 'x' is not present`; converting to `int` must fail with `400 ... type mismatch` on bad input.

```java exercise id=request-param-binding
import java.util.*;

class RequestParam {
    final String name; final boolean required; final String defaultValue; final Class<?> type;
    RequestParam(String name, boolean required, String defaultValue, Class<?> type) { this.name = name; this.required = required; this.defaultValue = defaultValue; this.type = type; }
}

public class Main {
    static String resolve(RequestParam p, Map<String, String> query) {
        String raw = query.get(p.name);
        // TODO: null raw -> use defaultValue if not null; else if required -> "400 Required parameter '<name>' is not present"; else -> "null"
        // TODO: if type == int.class try Integer.parseInt; NumberFormatException -> "400 Parameter '<name>' type mismatch: '<raw>'"
        // TODO: otherwise return String.valueOf(converted value)
        return raw;
    }

    public static void main(String[] args) {
        Map<String, String> q = new HashMap<>();
        q.put("author", "Knuth");
        q.put("size", "ten");
        System.out.println(resolve(new RequestParam("author", true, null, String.class), q));
        System.out.println(resolve(new RequestParam("page", true, "0", int.class), q));
        System.out.println(resolve(new RequestParam("sort", false, null, String.class), q));
        System.out.println(resolve(new RequestParam("year", true, null, int.class), q));
        System.out.println(resolve(new RequestParam("size", true, "20", int.class), q));
    }
}
```

```text expect id=request-param-binding
Knuth
0
null
400 Required parameter 'year' is not present
400 Parameter 'size' type mismatch: 'ten'
```

```java solution id=request-param-binding
import java.util.*;

class RequestParam {
    final String name; final boolean required; final String defaultValue; final Class<?> type;
    RequestParam(String name, boolean required, String defaultValue, Class<?> type) { this.name = name; this.required = required; this.defaultValue = defaultValue; this.type = type; }
}

public class Main {
    static String resolve(RequestParam p, Map<String, String> query) {
        String raw = query.get(p.name);
        if (raw == null) {
            if (p.defaultValue != null) raw = p.defaultValue;
            else if (p.required) return "400 Required parameter '" + p.name + "' is not present";
            else return "null";
        }
        if (p.type == int.class) {
            try { return String.valueOf(Integer.parseInt(raw)); }
            catch (NumberFormatException e) { return "400 Parameter '" + p.name + "' type mismatch: '" + raw + "'"; }
        }
        return raw;
    }

    public static void main(String[] args) {
        Map<String, String> q = new HashMap<>();
        q.put("author", "Knuth");
        q.put("size", "ten");
        System.out.println(resolve(new RequestParam("author", true, null, String.class), q));
        System.out.println(resolve(new RequestParam("page", true, "0", int.class), q));
        System.out.println(resolve(new RequestParam("sort", false, null, String.class), q));
        System.out.println(resolve(new RequestParam("year", true, null, int.class), q));
        System.out.println(resolve(new RequestParam("size", true, "20", int.class), q));
    }
}
```

## Exercise 2: a ResponseEntity builder

Complete the fluent builder so that `created(uri)` sets 201 and `Location`, `noContent()` sets 204, `ok()` 200, and `eTag` adds a quoted
`ETag` header. `toString` renders the status line, headers (sorted by name) and the body.

```java exercise id=response-entity-builder
import java.util.*;

class ResponseEntity {
    final int status; final TreeMap<String, String> headers; final String body;
    ResponseEntity(int status, TreeMap<String, String> headers, String body) { this.status = status; this.headers = headers; this.body = body; }

    static Builder status(int code) { return new Builder(code); }
    static Builder ok() { return status(200); }
    static Builder created(String location) {
        // TODO: 201 with Location header
        return status(201);
    }
    static Builder noContent() { return status(204); }

    static class Builder {
        final int status; final TreeMap<String, String> headers = new TreeMap<>();
        Builder(int status) { this.status = status; }
        Builder header(String k, String v) { headers.put(k, v); return this; }
        Builder eTag(String tag) {
            // TODO: header ETag with the tag wrapped in double quotes
            return this;
        }
        ResponseEntity body(String body) { return new ResponseEntity(status, headers, body); }
        ResponseEntity build() { return body(null); }
    }

    public String toString() {
        StringBuilder sb = new StringBuilder("HTTP " + status);
        for (Map.Entry<String, String> h : headers.entrySet()) sb.append("\n").append(h.getKey()).append(": ").append(h.getValue());
        if (body != null) sb.append("\n\n").append(body);
        return sb.toString();
    }
}

public class Main {
    public static void main(String[] args) {
        System.out.println(ResponseEntity.created("/api/books/42").body("{\"id\":42}"));
        System.out.println("--");
        System.out.println(ResponseEntity.ok().eTag("v7").header("Cache-Control", "max-age=60").body("{\"id\":42,\"v\":7}"));
        System.out.println("--");
        System.out.println(ResponseEntity.noContent().build());
    }
}
```

```text expect id=response-entity-builder
HTTP 201
Location: /api/books/42

{"id":42}
--
HTTP 200
Cache-Control: max-age=60
ETag: "v7"

{"id":42,"v":7}
--
HTTP 204
```

```java solution id=response-entity-builder
import java.util.*;

class ResponseEntity {
    final int status; final TreeMap<String, String> headers; final String body;
    ResponseEntity(int status, TreeMap<String, String> headers, String body) { this.status = status; this.headers = headers; this.body = body; }

    static Builder status(int code) { return new Builder(code); }
    static Builder ok() { return status(200); }
    static Builder created(String location) { return status(201).header("Location", location); }
    static Builder noContent() { return status(204); }

    static class Builder {
        final int status; final TreeMap<String, String> headers = new TreeMap<>();
        Builder(int status) { this.status = status; }
        Builder header(String k, String v) { headers.put(k, v); return this; }
        Builder eTag(String tag) { return header("ETag", "\"" + tag + "\""); }
        ResponseEntity body(String body) { return new ResponseEntity(status, headers, body); }
        ResponseEntity build() { return body(null); }
    }

    public String toString() {
        StringBuilder sb = new StringBuilder("HTTP " + status);
        for (Map.Entry<String, String> h : headers.entrySet()) sb.append("\n").append(h.getKey()).append(": ").append(h.getValue());
        if (body != null) sb.append("\n\n").append(body);
        return sb.toString();
    }
}

public class Main {
    public static void main(String[] args) {
        System.out.println(ResponseEntity.created("/api/books/42").body("{\"id\":42}"));
        System.out.println("--");
        System.out.println(ResponseEntity.ok().eTag("v7").header("Cache-Control", "max-age=60").body("{\"id\":42,\"v\":7}"));
        System.out.println("--");
        System.out.println(ResponseEntity.noContent().build());
    }
}
```

> **Practice in the workbench:** `BookController.create` in `workbench/spring-lab` returns `ResponseEntity.created(...)`.
> `curl -i -X POST localhost:8080/api/books -H 'Content-Type: application/json' -d '{"title":"T","author":"A","publishedYear":2020,"price":9.5}'`
> and read the `Location` header. Then send `-H 'Accept: application/xml'` to a GET and explain the 406.

## Interview check

**Q: `@RequestParam` vs `@PathVariable` vs `@RequestBody`?**
> Path variables identify the resource (`/books/{id}`); request params filter/paginate (`?author=&page=`); the body carries the
> representation for POST/PUT/PATCH and is deserialized by an `HttpMessageConverter` chosen by `Content-Type`.

**Q: How does Spring choose JSON vs XML for a response?**
> Content negotiation: parse `Accept` with q-values, intersect with `produces` and the registered converters' supported types,
> pick the best; none → 406. Request side uses `Content-Type` → 415 when no converter can read it.

**Q: Can you read `@RequestBody` twice, e.g. in a filter and the controller?**
> Not directly: the input stream is consumed once. Wrap the request with `ContentCachingRequestWrapper` in a filter so the body is buffered.

**Q: How do you return 201 with a `Location` header?**
> `ResponseEntity.created(uri).body(saved)`; build the URI with `ServletUriComponentsBuilder.fromCurrentRequest().path("/{id}")` to stay host-agnostic.

**Q: What is the difference between `@ResponseStatus` and `ResponseEntity`?**
> `@ResponseStatus` is static — one status for the method (or an exception class). `ResponseEntity` is dynamic: status, headers and
> body per invocation.
