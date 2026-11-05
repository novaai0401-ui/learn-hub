---
title: "@ControllerAdvice, ProblemDetail and Bean Validation"
description: Centralised error mapping to RFC 7807 problem details, how handler selection picks the closest exception type, and a Bean-Validation-style annotation processor.
minutes: 15
objectives:
  - Map exceptions to HTTP responses with @RestControllerAdvice and ProblemDetail
  - Explain how Spring selects the most specific @ExceptionHandler
  - Validate request bodies with Bean Validation and know where @Valid is required
---

## Explain it like I'm 10

Things go wrong: missing records, bad input. Instead of every method handling errors its own way, you put error rules in one place, and send back a standard error message. Validation checks input before your code even runs.

Think of a school nurse's office. Instead of each teacher treating every scrape, all injuries go to the nurse, who has a plan for each kind: plaster for a cut, ice for a bump. And the gate checks every child has a permission slip before the trip.

Tiny example: a missing book throws BookNotFound. One central handler turns it into a 404 with a JSON body describing the problem. A request with an empty title fails the @NotBlank rule and returns 400 before the save code runs. If there is a handler for a parent error type and a more exact one, the closest match wins.

**Words to know**
- **Exception**: an error object thrown when something goes wrong.
- **@ControllerAdvice / @ExceptionHandler**: a central class and methods that handle errors for all controllers.
- **RFC 7807 / ProblemDetail**: a standard JSON shape for error replies.
- **Bean Validation**: rules on fields such as @NotBlank or @Size.
- **@Valid**: asks Spring to check an object against those rules.
- **400 / 404**: bad request, and not found.

## Centralised error handling

Scattering `try/catch` through controllers is a smell. Spring resolves exceptions through `HandlerExceptionResolver`s; the one
you write is an `@ExceptionHandler` method inside a `@RestControllerAdvice`:

```java
@RestControllerAdvice
public class ApiExceptionHandler {

    @ExceptionHandler(BookNotFoundException.class)
    ProblemDetail notFound(BookNotFoundException e) {
        return ProblemDetail.forStatusAndDetail(HttpStatus.NOT_FOUND, e.getMessage());
    }

    @ExceptionHandler(MethodArgumentNotValidException.class)        // thrown by @Valid @RequestBody
    ProblemDetail invalid(MethodArgumentNotValidException e) {
        String detail = e.getBindingResult().getFieldErrors().stream()
                .map(f -> f.getField() + " " + f.getDefaultMessage()).sorted().collect(Collectors.joining("; "));
        return ProblemDetail.forStatusAndDetail(HttpStatus.BAD_REQUEST, detail);
    }

    @ExceptionHandler(Exception.class)                                // catch-all: never leak stack traces
    ProblemDetail fallback(Exception e) {
        return ProblemDetail.forStatusAndDetail(HttpStatus.INTERNAL_SERVER_ERROR, "Unexpected error");
    }
}
```

`ProblemDetail` (Spring 6) renders RFC 7807 JSON with `application/problem+json`:

```json
{ "type": "about:blank", "title": "Not Found", "status": 404, "detail": "Book 99 not found", "instance": "/api/books/99" }
```

Setting `spring.mvc.problemdetails.enabled=true` makes Spring's own exceptions (404, 405, 415, type mismatch…) render the
same way, or extend `ResponseEntityExceptionHandler` to customise them. **Handler selection** is by exception type: Spring
collects all `@ExceptionHandler` methods, and picks the one whose declared type is the *closest* superclass of the thrown exception
(`ExceptionDepthComparator`) — so a `BookNotFoundException` handler beats `RuntimeException` beats `Exception`. Controller-local
`@ExceptionHandler` methods win over advice; among advices `@Order` decides.

> **Practice in the workbench:** `workbench/spring-lab/.../book/ApiExceptionHandler.java` is exactly the advice above.
> `curl -i localhost:8080/api/books/9999` and look at the `Content-Type` and body. Then POST `{"title":""}` and read the `detail`.

### `ResponseStatusException` for one-off errors

When defining a custom exception class plus a handler is too much, throw
`new ResponseStatusException(HttpStatus.NOT_FOUND, "book 42 not found")`. It implements `ErrorResponse`, so with
`spring.mvc.problemdetails.enabled=true` it is rendered as a ProblemDetail body. The alternative is
`@ResponseStatus(HttpStatus.NOT_FOUND)` on your own exception class. Prefer domain exceptions plus `@RestControllerAdvice`
when the same error is thrown from many places.

## Exception resolution in plain Java

```java run
import java.util.*;
import java.util.function.Function;

class ProblemDetail {
    final int status; final String title; final String detail;
    ProblemDetail(int status, String title, String detail) { this.status = status; this.title = title; this.detail = detail; }
    public String toString() { return "{\"status\":" + status + ",\"title\":\"" + title + "\",\"detail\":\"" + detail + "\"}"; }
}

class BookNotFoundException extends RuntimeException { BookNotFoundException(long id) { super("Book " + id + " not found"); } }
class ValidationException extends RuntimeException { ValidationException(String m) { super(m); } }

class ExceptionHandlerResolver {
    private final Map<Class<? extends Throwable>, Function<Throwable, ProblemDetail>> handlers = new LinkedHashMap<>();

    <E extends Throwable> void on(Class<E> type, Function<Throwable, ProblemDetail> h) { handlers.put(type, h); }

    /** Pick the handler whose declared type is the closest superclass of the thrown exception. */
    ProblemDetail resolve(Throwable ex) {
        Class<?> c = ex.getClass();
        int depth = 0;
        while (c != null) {
            Function<Throwable, ProblemDetail> h = handlers.get(c);
            if (h != null) { System.out.println("  matched " + c.getSimpleName() + " at depth " + depth); return h.apply(ex); }
            c = c.getSuperclass(); depth++;
        }
        return null;
    }
}

public class Main {
    public static void main(String[] args) {
        ExceptionHandlerResolver advice = new ExceptionHandlerResolver();
        advice.on(BookNotFoundException.class, e -> new ProblemDetail(404, "Not Found", e.getMessage()));
        advice.on(IllegalArgumentException.class, e -> new ProblemDetail(400, "Bad Request", e.getMessage()));
        advice.on(Exception.class, e -> new ProblemDetail(500, "Internal Server Error", "Unexpected error"));

        Throwable[] thrown = { new BookNotFoundException(99), new NumberFormatException("For input string: \"x\""),
                               new ValidationException("title must not be blank"), new IllegalStateException("db down") };
        for (Throwable t : thrown) {
            System.out.println(t.getClass().getSimpleName() + ":");
            System.out.println("  " + advice.resolve(t));
        }
    }
}
```

`NumberFormatException extends IllegalArgumentException`, so it lands on the 400 handler at depth 1. `ValidationException`
has no specific handler and falls through to `Exception` — real code would add one (it maps to 400 too).

## Bean Validation

```java
public class Book {
    @NotBlank @Size(max = 200) private String title;
    @NotBlank private String author;
    @Min(1450) private int publishedYear;
    @DecimalMin("0.0") private BigDecimal price;
}

@PostMapping public ResponseEntity<Book> create(@Valid @RequestBody Book book) { ... }   // @Valid triggers validation
```

Rules worth stating precisely:

* Validation runs only where you ask: `@Valid` (or `@Validated`) on the `@RequestBody`/`@ModelAttribute` parameter.
  Nested objects need `@Valid` on the field too, otherwise only the top level is checked.
* Failure on a `@RequestBody` → `MethodArgumentNotValidException`; on `@RequestParam`/`@PathVariable` (class annotated
  `@Validated`) → `ConstraintViolationException` / `HandlerMethodValidationException` (Spring 6.1).
* `@NotNull` ≠ `@NotEmpty` ≠ `@NotBlank`: null only / null+empty / null+empty+whitespace.
* Groups (`@Validated(OnCreate.class)`) let `id` be required on update but forbidden on create.
* Custom constraint = an annotation meta-annotated `@Constraint(validatedBy = ...)` plus a `ConstraintValidator`.
* Validation is also applied at the JPA layer before `persist`/`update` by Hibernate Validator — a second line of defence, not a substitute.

## Exercise 1: a Bean-Validation-like processor

Implement `validate(Object)` to walk the declared fields and check `@NotBlank` (non-null and not only whitespace),
`@Min` (numeric minimum) and `@Size(max)` (string length). Collect messages as `field message`, sorted, joined by `; `.

```java exercise id=mini-bean-validation
import java.lang.annotation.*;
import java.lang.reflect.*;
import java.util.*;

@Retention(RetentionPolicy.RUNTIME) @Target(ElementType.FIELD) @interface NotBlank { String message() default "must not be blank"; }
@Retention(RetentionPolicy.RUNTIME) @Target(ElementType.FIELD) @interface Min { int value(); }
@Retention(RetentionPolicy.RUNTIME) @Target(ElementType.FIELD) @interface Size { int max(); }

class Book {
    @NotBlank @Size(max = 10) String title;
    @NotBlank String author;
    @Min(1450) int publishedYear;
    Book(String t, String a, int y) { title = t; author = a; publishedYear = y; }
}

public class Main {
    static List<String> validate(Object target) throws Exception {
        List<String> errors = new ArrayList<>();
        for (Field f : target.getClass().getDeclaredFields()) {
            f.setAccessible(true);
            Object value = f.get(target);
            // TODO @NotBlank: value == null || value.toString().trim().isEmpty() -> "<field> must not be blank"
            // TODO @Min: ((Number) value).intValue() < min -> "<field> must be greater than or equal to <min>"
            // TODO @Size: value != null && value.toString().length() > max -> "<field> size must be between 0 and <max>"
        }
        Collections.sort(errors);
        return errors;
    }

    static String post(Book b) throws Exception {
        List<String> errors = validate(b);
        if (errors.isEmpty()) return "201 Created";
        return "400 {\"detail\":\"" + String.join("; ", errors) + "\"}";
    }

    public static void main(String[] args) throws Exception {
        System.out.println(post(new Book("Dune", "Herbert", 1965)));
        System.out.println(post(new Book("", "A", 1000)));
        System.out.println(post(new Book("A very long title", "   ", 2020)));
    }
}
```

```text expect id=mini-bean-validation
201 Created
400 {"detail":"publishedYear must be greater than or equal to 1450; title must not be blank"}
400 {"detail":"author must not be blank; title size must be between 0 and 10"}
```

```java solution id=mini-bean-validation
import java.lang.annotation.*;
import java.lang.reflect.*;
import java.util.*;

@Retention(RetentionPolicy.RUNTIME) @Target(ElementType.FIELD) @interface NotBlank { String message() default "must not be blank"; }
@Retention(RetentionPolicy.RUNTIME) @Target(ElementType.FIELD) @interface Min { int value(); }
@Retention(RetentionPolicy.RUNTIME) @Target(ElementType.FIELD) @interface Size { int max(); }

class Book {
    @NotBlank @Size(max = 10) String title;
    @NotBlank String author;
    @Min(1450) int publishedYear;
    Book(String t, String a, int y) { title = t; author = a; publishedYear = y; }
}

public class Main {
    static List<String> validate(Object target) throws Exception {
        List<String> errors = new ArrayList<>();
        for (Field f : target.getClass().getDeclaredFields()) {
            f.setAccessible(true);
            Object value = f.get(target);
            NotBlank nb = f.getAnnotation(NotBlank.class);
            if (nb != null && (value == null || value.toString().trim().isEmpty())) errors.add(f.getName() + " " + nb.message());
            Min min = f.getAnnotation(Min.class);
            if (min != null && ((Number) value).intValue() < min.value()) errors.add(f.getName() + " must be greater than or equal to " + min.value());
            Size size = f.getAnnotation(Size.class);
            if (size != null && value != null && value.toString().length() > size.max()) errors.add(f.getName() + " size must be between 0 and " + size.max());
        }
        Collections.sort(errors);
        return errors;
    }

    static String post(Book b) throws Exception {
        List<String> errors = validate(b);
        if (errors.isEmpty()) return "201 Created";
        return "400 {\"detail\":\"" + String.join("; ", errors) + "\"}";
    }

    public static void main(String[] args) throws Exception {
        System.out.println(post(new Book("Dune", "Herbert", 1965)));
        System.out.println(post(new Book("", "A", 1000)));
        System.out.println(post(new Book("A very long title", "   ", 2020)));
    }
}
```

## Exercise 2: controller-local handler beats global advice

Spring consults the controller's own `@ExceptionHandler` methods before any `@ControllerAdvice`. Implement `resolve` to try the
local resolver first (closest-type rule inside each), then the global one.

```java exercise id=local-before-global
import java.util.*;
import java.util.function.Function;

class Resolver {
    final String name;
    final Map<Class<?>, Function<Throwable, String>> handlers = new LinkedHashMap<>();
    Resolver(String name) { this.name = name; }
    Resolver on(Class<?> type, Function<Throwable, String> h) { handlers.put(type, h); return this; }
    String tryResolve(Throwable ex) {
        for (Class<?> c = ex.getClass(); c != null; c = c.getSuperclass())
            if (handlers.containsKey(c)) return name + " -> " + handlers.get(c).apply(ex);
        return null;
    }
}

class NotFound extends RuntimeException { NotFound(String m) { super(m); } }

public class Main {
    static String resolve(Throwable ex, Resolver local, Resolver global) {
        // TODO: local first, then global, else "unhandled: " + ex.getClass().getSimpleName()
        return null;
    }

    public static void main(String[] args) {
        Resolver local = new Resolver("BookController").on(NotFound.class, e -> "404 (custom body) " + e.getMessage());
        Resolver global = new Resolver("ApiExceptionHandler").on(NotFound.class, e -> "404 " + e.getMessage())
                                                             .on(RuntimeException.class, e -> "500 Unexpected error");
        System.out.println(resolve(new NotFound("Book 1 not found"), local, global));
        System.out.println(resolve(new IllegalStateException("boom"), local, global));
        System.out.println(resolve(new Exception("checked"), local, global));
    }
}
```

```text expect id=local-before-global
BookController -> 404 (custom body) Book 1 not found
ApiExceptionHandler -> 500 Unexpected error
unhandled: Exception
```

```java solution id=local-before-global
import java.util.*;
import java.util.function.Function;

class Resolver {
    final String name;
    final Map<Class<?>, Function<Throwable, String>> handlers = new LinkedHashMap<>();
    Resolver(String name) { this.name = name; }
    Resolver on(Class<?> type, Function<Throwable, String> h) { handlers.put(type, h); return this; }
    String tryResolve(Throwable ex) {
        for (Class<?> c = ex.getClass(); c != null; c = c.getSuperclass())
            if (handlers.containsKey(c)) return name + " -> " + handlers.get(c).apply(ex);
        return null;
    }
}

class NotFound extends RuntimeException { NotFound(String m) { super(m); } }

public class Main {
    static String resolve(Throwable ex, Resolver local, Resolver global) {
        String r = local.tryResolve(ex);
        if (r == null) r = global.tryResolve(ex);
        return r != null ? r : "unhandled: " + ex.getClass().getSimpleName();
    }

    public static void main(String[] args) {
        Resolver local = new Resolver("BookController").on(NotFound.class, e -> "404 (custom body) " + e.getMessage());
        Resolver global = new Resolver("ApiExceptionHandler").on(NotFound.class, e -> "404 " + e.getMessage())
                                                             .on(RuntimeException.class, e -> "500 Unexpected error");
        System.out.println(resolve(new NotFound("Book 1 not found"), local, global));
        System.out.println(resolve(new IllegalStateException("boom"), local, global));
        System.out.println(resolve(new Exception("checked"), local, global));
    }
}
```

## Interview check

**Q: How does Spring pick between `@ExceptionHandler(RuntimeException.class)` and `@ExceptionHandler(Exception.class)` for an `IllegalStateException`?**
> By inheritance distance: the handler whose type is the nearest superclass wins (`ExceptionDepthComparator`). Controller-local
> handlers are consulted before `@ControllerAdvice` beans; among advices, `@Order` and `basePackages`/`assignableTypes` scoping apply.

**Q: What is `ProblemDetail` and why use it?**
> Spring 6's RFC 7807 model: `type`, `title`, `status`, `detail`, `instance` plus extension properties, serialized as
> `application/problem+json`. It gives clients one error shape across services instead of ad-hoc error DTOs.

**Q: `@Valid` vs `@Validated`?**
> `@Valid` is the Bean Validation standard, cascades into nested objects, and works on method parameters. `@Validated` is Spring's,
> supports validation groups, and at class level turns on method-level validation via an AOP proxy.

**Q: Why did my `@NotBlank` on a nested DTO field not fire?**
> Cascading is opt-in: the parent field holding the nested object must itself be annotated `@Valid`.

**Q: Which exception does a failed `@Valid @RequestBody` throw, and what status should it map to?**
> `MethodArgumentNotValidException` → 400 with the field errors in the body. Malformed JSON that cannot even be parsed is a different
> exception, `HttpMessageNotReadableException`, also 400.
