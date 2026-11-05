---
title: MockMvc, @MockitoBean and test doubles
description: Driving controllers through MockMvc without a server, replacing beans with @MockitoBean, stubbing and verifying interactions, and when a fake beats a mock.
minutes: 13
objectives:
  - Write MockMvc tests asserting status, headers and JSON paths
  - Use @MockitoBean / @MockitoSpyBean and verify interactions
  - Build a hand-rolled stub and spy to understand what Mockito does
---

## Explain it like I'm 10

MockMvc lets you send pretend web requests to your controllers without starting a real server. Mocks are fake objects that stand in for real parts so you can test one piece on its own.

Think of rehearsing a play. MockMvc is rehearsing on stage with no audience: everything works the same, but nobody bought tickets. A mock is a cardboard cut-out of another actor that says exactly the line you tell it to, so you can practise your scene.

Tiny example: mockMvc.perform(get("/api/books/7")) checks you get status 200 and the title "Holes". The real BookService is replaced by a mock told to return "Holes" for id 7. Afterwards you verify the mock was called once with 7. A fake, by contrast, is a tiny working version, like a list in memory instead of a database.

**Words to know**
- **MockMvc**: a tool to run requests through Spring MVC without a server.
- **Mock**: a fake object you program with answers and can check calls on.
- **@MockitoBean**: puts a Mockito mock into the Spring context in place of a real bean.
- **Stubbing**: telling a mock what to return.
- **Verifying**: checking how a mock was called.
- **Fake**: a simple real working implementation used for tests.

## MockMvc

`MockMvc` calls `DispatcherServlet` directly with a `MockHttpServletRequest` — the whole MVC pipeline (mapping, binding, validation,
advice, message converters, filters if registered) runs, but there is no socket and no real HTTP.

```java
mvc.perform(post("/api/books")
        .contentType(MediaType.APPLICATION_JSON)
        .content("""{"title":"","author":"X","publishedYear":2020,"price":1}"""))
   .andDo(print())
   .andExpect(status().isBadRequest())
   .andExpect(content().contentType(MediaType.APPLICATION_PROBLEM_JSON))
   .andExpect(jsonPath("$.errors.title").exists());

// Boot 3.4+: AssertJ-style
assertThat(mvcTester.get().uri("/api/books/1")).hasStatusOk().bodyJson().extractingPath("$.title").isEqualTo("Dune");
```

With Spring Security on the classpath, add `.with(user("alice").roles("USER"))` or `@WithMockUser`, and `.with(csrf())` for POSTs.

## Mocks in the context

| Annotation | Effect |
|---|---|
| `@MockitoBean` (Boot 3.4+, was `@MockBean`) | replaces / adds a bean with a Mockito mock in the test context |
| `@MockitoSpyBean` (was `@SpyBean`) | wraps the real bean in a spy |
| `@Mock` + `@InjectMocks` | plain Mockito, no Spring context — fastest |

```java
when(gateway.charge(any(), eq(100))).thenReturn(Receipt.ok("r1"));
when(gateway.charge(any(), eq(0))).thenThrow(new IllegalArgumentException());
verify(gateway, times(1)).charge(argThat(c -> c.id().equals("c1")), eq(100));
verifyNoMoreInteractions(gateway);
```

## What a mock is, without Mockito

A stub returns canned answers; a spy/mock also **records** calls so the test can verify them. A dynamic proxy can do both:

```java run
import java.lang.reflect.*;
import java.util.*;

interface PaymentGateway { String charge(String customer, int cents); }

class CheckoutService {
    private final PaymentGateway gateway;
    CheckoutService(PaymentGateway gateway) { this.gateway = gateway; }
    String checkout(String customer, int cents) {
        if (cents <= 0) return "nothing to pay";
        return "paid: " + gateway.charge(customer, cents);
    }
}

public class Main {
    static final List<String> calls = new ArrayList<>();

    static PaymentGateway mock(Map<String, Object> stubs) {
        return (PaymentGateway) Proxy.newProxyInstance(PaymentGateway.class.getClassLoader(), new Class<?>[]{PaymentGateway.class},
                (p, m, a) -> {
                    String sig = m.getName() + Arrays.toString(a);
                    calls.add(sig);
                    return stubs.getOrDefault(sig, null);        // unstubbed -> null, like Mockito
                });
    }

    public static void main(String[] args) {
        PaymentGateway gw = mock(Map.of("charge[c1, 500]", "receipt-77"));
        CheckoutService svc = new CheckoutService(gw);   // constructor injection: no Spring needed

        System.out.println(svc.checkout("c1", 500));
        System.out.println(svc.checkout("c1", 0));
        System.out.println(svc.checkout("c2", 100));
        System.out.println("verify charge called " + calls.size() + " times: " + calls);
    }
}
```

The third call returned `paid: null` — an unstubbed mock method returns a default. Mockito's strict stubs (`MockitoExtension`)
flag unused stubs; consider `@MockitoSettings(strictness = STRICT_STUBS)`.

## Mocks vs fakes

Mock the boundaries you don't own (payment gateway, email). For your own repositories prefer a real DB (`@DataJpaTest` + Testcontainers)
or an in-memory **fake** — over-mocked tests assert implementation details and break on every refactor.

## Exercise: verify with arguments

Write `verifyCalled(name, times)` that counts recorded calls by method name and prints `"verified <name> x<n>"` or
`"WANTED <times> but was <n>: <name>"`.

```java exercise id=verify-calls
import java.lang.reflect.*;
import java.util.*;

interface Mailer { void send(String to, String subject); }

public class Main {
    static final List<String> calls = new ArrayList<>();

    static void verifyCalled(String name, int times) {
        // TODO: count entries in `calls` that start with name + "(" and print the right message
    }

    public static void main(String[] args) {
        Mailer m = (Mailer) Proxy.newProxyInstance(Mailer.class.getClassLoader(), new Class<?>[]{Mailer.class},
                (p, method, a) -> { calls.add(method.getName() + "(" + String.join(",", (String) a[0], (String) a[1]) + ")"); return null; });
        for (String user : List.of("ann", "ben")) m.send(user, "Welcome");
        verifyCalled("send", 2);
        verifyCalled("send", 3);
        System.out.println(calls);
    }
}
```

```text expect id=verify-calls
verified send x2
WANTED 3 but was 2: send
[send(ann,Welcome), send(ben,Welcome)]
```

```java solution id=verify-calls
import java.lang.reflect.*;
import java.util.*;

interface Mailer { void send(String to, String subject); }

public class Main {
    static final List<String> calls = new ArrayList<>();

    static void verifyCalled(String name, int times) {
        long n = calls.stream().filter(c -> c.startsWith(name + "(")).count();
        if (n == times) System.out.println("verified " + name + " x" + n);
        else System.out.println("WANTED " + times + " but was " + n + ": " + name);
    }

    public static void main(String[] args) {
        Mailer m = (Mailer) Proxy.newProxyInstance(Mailer.class.getClassLoader(), new Class<?>[]{Mailer.class},
                (p, method, a) -> { calls.add(method.getName() + "(" + String.join(",", (String) a[0], (String) a[1]) + ")"); return null; });
        for (String user : List.of("ann", "ben")) m.send(user, "Welcome");
        verifyCalled("send", 2);
        verifyCalled("send", 3);
        System.out.println(calls);
    }
}
```

> **Practice in the workbench:** open `BookControllerTest` and add a test that POSTs an invalid book (blank title, negative price) and
> asserts `400` plus the field errors in the ProblemDetail body. Then write a `@WebMvcTest(BookController.class)` version that uses
> `@MockitoBean BookService` and `verify(service, never()).create(any())` to prove validation stops the call.

## Interview check

**Q: Does MockMvc start a server?**
> No. It invokes `DispatcherServlet` in-process with mock request/response objects. Use `RANDOM_PORT` + `TestRestTemplate`/`WebTestClient` for real HTTP.

**Q: `@MockitoBean` vs `@Mock`?**
> `@MockitoBean` registers the mock in the Spring context (replacing the bean everywhere it is injected) and changes the context cache key.
> `@Mock` is plain Mockito, no context.

**Q: Mock or spy?**
> A mock is fully fake (unstubbed methods return defaults). A spy wraps a real object and calls real methods unless stubbed — use sparingly;
> it often signals a class that does too much.

**Q: How do you test a secured endpoint with MockMvc?**
> `spring-security-test`: `@WithMockUser(roles = "ADMIN")` or `.with(user(...))`, `.with(jwt().authorities(...))` for resource servers, and `.with(csrf())` for state-changing requests.
