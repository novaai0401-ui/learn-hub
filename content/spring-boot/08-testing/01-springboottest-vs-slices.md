---
title: "@SpringBootTest vs test slices"
description: What each test annotation loads, why slices like @WebMvcTest and @DataJpaTest are faster, how the context cache works and what makes it reload.
minutes: 12
objectives:
  - Pick @SpringBootTest, @WebMvcTest, @DataJpaTest or a plain unit test for a given goal
  - Predict which beans a slice includes
  - Keep the test context cache warm
---

## Explain it like I'm 10

Spring offers different sizes of test. A full test starts the whole app. A slice test starts only the part you are checking, like just the web layer or just the database layer, so it runs much faster.

Think of testing a car. You could build the entire car and drive it round the track, which is thorough but slow. Or put only the engine on a test bench. Both are useful; you pick the right one for the question.

Tiny example: @SpringBootTest loads every bean, so it is the slowest. @WebMvcTest loads only controllers and web pieces, and your services must be replaced with mocks, so it starts much faster. If two test classes use the same setup, Spring reuses the started context. Adding a different mock bean to one class forces a fresh start.

**Words to know**
- **@SpringBootTest**: starts the full application context.
- **Slice test**: loads only one layer.
- **@WebMvcTest**: a slice for controllers.
- **@DataJpaTest**: a slice for JPA repositories.
- **Application context**: the container holding all beans.
- **Context cache**: Spring reuses a started context across tests with the same configuration.
- **Testing pyramid**: many small fast tests, fewer big slow ones.

## The testing pyramid in Spring terms

| Test | Loads | Speed | Use for |
|---|---|---|---|
| Plain JUnit + Mockito | nothing | ms | business logic in services (constructor injection makes this trivial) |
| `@WebMvcTest(BookController.class)` | MVC infra, the controller, `@ControllerAdvice`, filters, converters, Security | fast | request mapping, validation, status codes, JSON shape |
| `@DataJpaTest` | JPA, repositories, an embedded DB, `TestEntityManager`; **each test rolls back** | fast | queries, mappings, constraints |
| `@JsonTest`, `@RestClientTest`, `@WebFluxTest` | that layer only | fast | serialization, HTTP clients |
| `@SpringBootTest` | the **whole** application context | slow | wiring, end-to-end flows, config |
| `@SpringBootTest(webEnvironment = RANDOM_PORT)` | + real embedded server | slowest | full HTTP, filters, real serialization |

Slices work by **disabling auto-configuration** except for an allow-list (`@ImportAutoConfiguration` in the slice annotation) and applying a
`TypeExcludeFilter` that only registers certain component types. Your `@Service`s are **not** in a `@WebMvcTest` — mock them.

```java
@WebMvcTest(BookController.class)
class BookControllerTest {
    @Autowired MockMvc mvc;
    @MockitoBean BookService service;          // Spring Framework 6.2 / Boot 3.4+: replaces @MockBean (removed in Boot 4.0)

    @Test void returns404() throws Exception {
        when(service.find(9L)).thenThrow(new BookNotFoundException(9L));
        mvc.perform(get("/api/books/9")).andExpect(status().isNotFound())
           .andExpect(jsonPath("$.title").value("Book not found"));
    }
}

@DataJpaTest
class BookRepositoryTest {
    @Autowired BookRepository repo;
    @Test void derivedQuery() { ... }          // rolled back after each test
}
```

## A model of slice filtering

```java run
import java.util.*;

public class Main {
    record Bean(String name, String stereotype) {}

    static final Map<String, Set<String>> SLICE_INCLUDES = new LinkedHashMap<>();
    static {
        SLICE_INCLUDES.put("@SpringBootTest", Set.of("*"));
        SLICE_INCLUDES.put("@WebMvcTest", Set.of("Controller", "ControllerAdvice", "Filter", "WebMvcConfigurer", "Converter"));
        SLICE_INCLUDES.put("@DataJpaTest", Set.of("Repository", "Entity"));
    }

    public static void main(String[] args) {
        List<Bean> app = List.of(new Bean("BookController", "Controller"), new Bean("ApiExceptionHandler", "ControllerAdvice"),
                new Bean("BookService", "Service"), new Bean("BookRepository", "Repository"), new Bean("Book", "Entity"),
                new Bean("RequestIdFilter", "Filter"), new Bean("DataSeeder", "Component"));
        for (var slice : SLICE_INCLUDES.entrySet()) {
            List<String> loaded = new ArrayList<>();
            for (Bean b : app) if (slice.getValue().contains("*") || slice.getValue().contains(b.stereotype())) loaded.add(b.name());
            System.out.println(slice.getKey() + " -> " + loaded);
        }
    }
}
```

Note `DataSeeder` (a `CommandLineRunner` `@Component`) only runs in `@SpringBootTest` — a common reason a full test sees seeded rows
and a slice does not.

## The context cache

Spring caches application contexts across test classes **keyed by their configuration**: the annotation, active profiles, properties,
`@MockitoBean` set, `@Import`s, `@DynamicPropertySource`, etc. Every distinct combination builds a new context (seconds each).

* Avoid sprinkling a different `@MockitoBean` in every test class — each unique set is a new context. Use a shared base class.
* `@DirtiesContext` throws the context away; use rarely.
* `@TestPropertySource(properties = …)` per class also splits the cache.
* Default max contexts cached: 32 (`spring.test.context.cache.maxSize`).

## Exercise: count context builds

Each test class has a configuration key. Count how many contexts are **built** with a cache (identical keys reuse).

```java exercise id=context-cache
import java.util.*;

public class Main {
    record TestClass(String name, String annotation, String profile, List<String> mocks) {}

    public static void main(String[] args) {
        List<TestClass> suite = List.of(
                new TestClass("OrderFlowIT", "@SpringBootTest", "test", List.of()),
                new TestClass("PaymentIT", "@SpringBootTest", "test", List.of("PaymentGateway")),
                new TestClass("RefundIT", "@SpringBootTest", "test", List.of("PaymentGateway")),
                new TestClass("ShippingIT", "@SpringBootTest", "test", List.of()),
                new TestClass("BookControllerTest", "@WebMvcTest", "test", List.of("BookService")),
                new TestClass("SearchIT", "@SpringBootTest", "search", List.of()));
        Set<String> cache = new HashSet<>();
        int builds = 0;
        for (TestClass t : suite) {
            // TODO: build a key from annotation + profile + sorted mocks; if absent from cache, count a build and print "build for <name>"
            //       otherwise print "reuse for <name>"
        }
        System.out.println("contexts built: " + builds);
    }
}
```

```text expect id=context-cache
build for OrderFlowIT
build for PaymentIT
reuse for RefundIT
reuse for ShippingIT
build for BookControllerTest
build for SearchIT
contexts built: 4
```

```java solution id=context-cache
import java.util.*;

public class Main {
    record TestClass(String name, String annotation, String profile, List<String> mocks) {}

    public static void main(String[] args) {
        List<TestClass> suite = List.of(
                new TestClass("OrderFlowIT", "@SpringBootTest", "test", List.of()),
                new TestClass("PaymentIT", "@SpringBootTest", "test", List.of("PaymentGateway")),
                new TestClass("RefundIT", "@SpringBootTest", "test", List.of("PaymentGateway")),
                new TestClass("ShippingIT", "@SpringBootTest", "test", List.of()),
                new TestClass("BookControllerTest", "@WebMvcTest", "test", List.of("BookService")),
                new TestClass("SearchIT", "@SpringBootTest", "search", List.of()));
        Set<String> cache = new HashSet<>();
        int builds = 0;
        for (TestClass t : suite) {
            List<String> mocks = new ArrayList<>(t.mocks());
            Collections.sort(mocks);
            String key = t.annotation() + "|" + t.profile() + "|" + mocks;
            if (cache.add(key)) { builds++; System.out.println("build for " + t.name()); }
            else System.out.println("reuse for " + t.name());
        }
        System.out.println("contexts built: " + builds);
    }
}
```

> **Practice in the workbench:** remove `@Disabled` from `Lab02_SearchEndpoint` and run `mvn -Dtest=Lab02* test` — it is a
> full-context `@SpringBootTest` + `@AutoConfigureMockMvc` test of a `GET /api/books/search?author=` endpoint you add to
> `BookController`. Then open `BookControllerTest` and `BookRepositoryTest` under `src/test/java/dev/learnhub/springlab/book/`,
> note which annotation each uses, run `mvn test` and compare their timings in the Surefire report.

## Interview check

**Q: `@WebMvcTest` vs `@SpringBootTest` with MockMvc?**
> `@WebMvcTest` loads only the web layer (controllers, advice, filters) — services must be mocked. `@SpringBootTest` + `@AutoConfigureMockMvc`
> loads everything and goes through real services, still without a real server.

**Q: Why is my `@Service` "not found" in a `@WebMvcTest`?**
> Slices exclude non-web components. Provide it with `@MockitoBean` or `@Import` it explicitly.

**Q: Does `@DataJpaTest` commit?**
> No — every test method runs in a transaction that is rolled back. Use `@Commit` or `TestTransaction` to change that, and flush to see SQL errors.

**Q: Why is the test suite slow even though each test is small?**
> Too many distinct context configurations (different mocks, properties, profiles, `@DirtiesContext`) defeat the context cache.
