---
title: "Rapid fire: container, Boot and MVC"
description: The core questions a senior Spring interview opens with — startup sequence, bean lifecycle, auto-configuration, request flow — with a runnable model of SpringApplication.run.
minutes: 14
objectives:
  - Narrate what SpringApplication.run does, in order
  - Answer the 15 most common core questions in two sentences each
  - Spot the trick in "what happens if…" variants
---

## Explain it like I'm 10

A senior Spring interview often starts with quick core questions: what happens when the app starts, the life of a bean, how auto-configuration works, and the path of a web request. This lesson gives crisp answers and a runnable model of startup.

Think of opening a shop in the morning. Unlock (start), read the settings book (load configuration), set up the shelves (create beans), turn on the till (start the web server), then flip the sign to open (ready). Knowing each step in order lets you answer "what happens when..." questions.

Tiny example: SpringApplication.run prepares the environment, creates the context, refreshes it to create beans, starts the embedded server, runs your startup runners, then publishes "ready".

**Words to know**
- **SpringApplication.run**: the method that starts a Spring Boot app.
- **Environment**: all loaded settings and profiles.
- **ApplicationContext**: the container holding beans.
- **Refresh**: the step that creates and wires every bean.
- **Embedded server**: a web server like Tomcat inside your app.
- **CommandLineRunner / ApplicationRunner**: code run once after startup.
- **Bean lifecycle**: the steps from creating a bean to destroying it.

## SpringApplication.run, in order

```java run
import java.util.*;

public class Main {
    static int step;
    static void s(String text) { System.out.printf("%2d. %s%n", ++step, text); }

    public static void main(String[] args) {
        s("Create SpringApplication: deduce web type (SERVLET / REACTIVE / NONE) from the classpath");
        s("Load ApplicationContextInitializers and ApplicationListeners from META-INF/spring.factories");
        s("Prepare Environment: command line, env vars, application.yml, profiles (ApplicationEnvironmentPreparedEvent)");
        s("Print banner; create the ApplicationContext (AnnotationConfigServletWebServerApplicationContext)");
        s("Register the primary source (@SpringBootApplication class)");
        s("refresh(): invoke BeanFactoryPostProcessors -> ConfigurationClassPostProcessor parses @Configuration,");
        s("    @ComponentScan, @Import and AutoConfiguration.imports; evaluates @Conditional on each");
        s("Register BeanPostProcessors (autowiring, @PostConstruct, AOP proxy creator)");
        s("onRefresh(): create the embedded web server (Tomcat); it starts listening in finishRefresh, after the singletons");
        s("Instantiate all non-lazy singletons: constructor -> inject -> Aware -> BPP before -> @PostConstruct -> BPP after (proxy)");
        s("ContextRefreshedEvent; web server ready; ApplicationStartedEvent");
        s("Run CommandLineRunner / ApplicationRunner beans");
        s("ApplicationReadyEvent; readiness = ACCEPTING_TRAFFIC");
    }
}
```

## Fifteen questions, crisp answers

**1. `@SpringBootApplication` is?**
> `@SpringBootConfiguration` + `@EnableAutoConfiguration` + `@ComponentScan` (from the annotated class's package downwards).

**2. How does auto-configuration decide what to create?**
> Classes listed in `META-INF/spring/…AutoConfiguration.imports`, each guarded by `@ConditionalOnClass`, `@ConditionalOnMissingBean`,
> `@ConditionalOnProperty`… evaluated after user configuration, so your beans win. `--debug` prints the conditions report.

**3. Constructor vs field injection?**
> Constructor: immutable, mandatory dependencies explicit, testable without Spring, circular deps fail fast. Field injection hides dependencies.

**4. Singleton bean, prototype dependency — what goes wrong?**
> The prototype is injected once, so it behaves like a singleton. Use `ObjectProvider<T>`, `@Lookup` or a scoped proxy.

**5. Are singleton beans thread-safe?**
> No. Singleton means one instance per container. Keep them stateless or guard mutable state.

**6. `@Component` vs `@Bean`?**
> `@Component` is class-level and picked up by scanning; `@Bean` is a factory method in a `@Configuration`, for third-party classes or conditional construction.

**7. Why is `@Configuration` proxied?**
> CGLIB intercepts `@Bean` methods so calling one from another returns the container singleton (`proxyBeanMethods = true`). Lite mode skips this.

**8. Property precedence?**
> Command line > `SPRING_APPLICATION_JSON` > OS env > profile-specific external files > packaged files > defaults. External beats packaged; profile beats default.

**9. `@Value` vs `@ConfigurationProperties`?**
> `@ConfigurationProperties` gives typed, validated, relaxed-bound groups with metadata; `@Value` is for one-off values and supports SpEL.

**10. Request flow in MVC?**
> Filters → `DispatcherServlet` → `HandlerMapping` → interceptors `preHandle` → `HandlerAdapter` resolves arguments (binding, validation)
> → controller → return value handler / `HttpMessageConverter` → `postHandle`/`afterCompletion`; exceptions go to `HandlerExceptionResolver`s (`@ControllerAdvice`).

**11. `@Controller` vs `@RestController`?**
> `@RestController` = `@Controller` + `@ResponseBody`: return values are serialized, not resolved as view names.

**12. How do you return RFC 7807 / 9457 errors?**
> `ProblemDetail` / `ErrorResponseException` from a `@RestControllerAdvice`, or `spring.mvc.problemdetails.enabled=true`.

**13. Filter vs interceptor?**
> Filters are servlet-level and see every request (security, logging, CORS); interceptors are MVC-level and know the handler method.

**14. How does `@Transactional` work?**
> A proxy with `TransactionInterceptor` begins/joins a thread-bound transaction, commits on return, rolls back on runtime exceptions.
> Self-invocation, private/final methods and checked exceptions are the traps.

**15. What does Actuator give you in production?**
> Health (with liveness/readiness groups for Kubernetes), metrics via Micrometer, info, env/configprops/beans/mappings for diagnostics,
> loggers to change levels at runtime — expose only what you need and secure the rest.

## Exercise: put the lifecycle in order

Sort the callbacks into the order Spring invokes them for a single singleton bean with an aspect applied.

```java exercise id=lifecycle-order
import java.util.*;

public class Main {
    public static void main(String[] args) {
        List<String> callbacks = new ArrayList<>(List.of(
                "@PostConstruct", "constructor", "BeanPostProcessor.after (proxy created)", "setter/field injection",
                "BeanNameAware.setBeanName", "afterPropertiesSet", "BeanPostProcessor.before", "@PreDestroy"));
        List<String> order = List.of(
                // TODO: list the callbacks in the correct order
        );
        callbacks.sort(Comparator.comparingInt(c -> order.indexOf(c)));
        for (int i = 0; i < callbacks.size(); i++) System.out.println((i + 1) + " " + callbacks.get(i));
    }
}
```

```text expect id=lifecycle-order
1 constructor
2 setter/field injection
3 BeanNameAware.setBeanName
4 BeanPostProcessor.before
5 @PostConstruct
6 afterPropertiesSet
7 BeanPostProcessor.after (proxy created)
8 @PreDestroy
```

```java solution id=lifecycle-order
import java.util.*;

public class Main {
    public static void main(String[] args) {
        List<String> callbacks = new ArrayList<>(List.of(
                "@PostConstruct", "constructor", "BeanPostProcessor.after (proxy created)", "setter/field injection",
                "BeanNameAware.setBeanName", "afterPropertiesSet", "BeanPostProcessor.before", "@PreDestroy"));
        List<String> order = List.of(
                "constructor", "setter/field injection", "BeanNameAware.setBeanName", "BeanPostProcessor.before",
                "@PostConstruct", "afterPropertiesSet", "BeanPostProcessor.after (proxy created)", "@PreDestroy");
        callbacks.sort(Comparator.comparingInt(c -> order.indexOf(c)));
        for (int i = 0; i < callbacks.size(); i++) System.out.println((i + 1) + " " + callbacks.get(i));
    }
}
```

> Note: `@PostConstruct` is itself executed by a `BeanPostProcessor` (`CommonAnnotationBeanPostProcessor`) in its *before* phase,
> which is why it runs before `afterPropertiesSet`.

## Interview check

**Q: Walk me through what happens when a Boot app starts.**
> Environment prepared from property sources → context created → configuration classes and auto-configurations parsed with conditions
> → post-processors registered → embedded server started → singletons created (proxies applied) → runners → ready event.

**Q: What happens if two beans of the same type exist and you inject one?**
> `NoUniqueBeanDefinitionException`, unless one is `@Primary`, you use `@Qualifier`, or the parameter name matches a bean name.

**Q: What happens if you call a `@Bean` method directly from another `@Bean` method in a `@Component` class (not `@Configuration`)?**
> Lite mode: no CGLIB interception, so you get a **new** instance each call instead of the singleton.

**Q: How do you see why an auto-configuration did or did not apply?**
> Run with `--debug` (conditions evaluation report) or call `/actuator/conditions`.
