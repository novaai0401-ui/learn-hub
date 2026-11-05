---
title: The security filter chain, authentication vs authorization
description: How DelegatingFilterProxy and FilterChainProxy plug Spring Security into the servlet pipeline, what each filter does, and the difference between 401 and 403 — modelled with a chain of lambdas.
minutes: 14
objectives:
  - Trace a request through FilterChainProxy and the main security filters
  - Distinguish authentication (who) from authorization (allowed) and 401 from 403
  - Configure a SecurityFilterChain bean with requestMatchers
---

## Explain it like I'm 10

Spring Security protects your app by putting a line of checkpoint filters in front of it. Each request passes through them: who are you, are you allowed, is this request safe?

Think of a school entrance with a row of checks. First, the guard checks your badge to see who you are. Next, a teacher checks whether you are allowed into this classroom. If you have no badge, you are told "please identify yourself" (401). If you have a badge but the room is not for you, you are told "you can't go in here" (403).

Tiny example: DELETE /api/admin/cache with no token gets 401. With a valid user token but no ADMIN role, it gets 403. With an admin token, the request reaches the controller.

**Words to know**
- **Filter chain**: a sequence of filters each request passes through.
- **DelegatingFilterProxy**: the servlet filter that hands off to Spring's security filters.
- **FilterChainProxy**: Spring Security's filter that runs the right security chain.
- **SecurityFilterChain**: the configured list of security rules.
- **Authentication**: proving who you are.
- **Authorization**: checking what you may do.
- **401 / 403**: not authenticated, and authenticated but forbidden.

## Where Security lives

```
Servlet container filters
  └─ DelegatingFilterProxy("springSecurityFilterChain")      bridges servlet world -> Spring bean
       └─ FilterChainProxy                                    picks the FIRST SecurityFilterChain whose matcher fits
            ├─ SecurityContextHolderFilter                    load SecurityContext (session) / clear at end
            ├─ CorsFilter
            ├─ CsrfFilter
            ├─ LogoutFilter
            ├─ UsernamePasswordAuthenticationFilter / BearerTokenAuthenticationFilter   -> AuthenticationManager
            ├─ ExceptionTranslationFilter                     AuthenticationException -> 401 / entry point
            │                                                 AccessDeniedException    -> 403
            └─ AuthorizationFilter                            checks requestMatchers rules
                 └─ DispatcherServlet ...
```

* **Authentication** = establishing identity. An `AuthenticationManager` (`ProviderManager`) asks each `AuthenticationProvider`
  (DAO + `UserDetailsService` + `PasswordEncoder`, JWT, LDAP…). The result is an `Authentication` stored in the thread-local
  `SecurityContextHolder`.
* **Authorization** = deciding whether that identity may do this. `AuthorizationManager`s check URL rules and method annotations.
* **401 Unauthorized** means "not authenticated" (bad/missing credentials). **403 Forbidden** means "authenticated but not allowed".

## Spring Boot 3 configuration

```java
@Configuration
@EnableWebSecurity
class SecurityConfig {
    @Bean
    SecurityFilterChain api(HttpSecurity http) throws Exception {
        return http
            .securityMatcher("/api/**")
            .authorizeHttpRequests(a -> a
                .requestMatchers(HttpMethod.GET, "/api/books/**").permitAll()
                .requestMatchers("/api/admin/**").hasRole("ADMIN")
                .anyRequest().authenticated())
            .oauth2ResourceServer(o -> o.jwt(Customizer.withDefaults()))
            .sessionManagement(s -> s.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
            .csrf(c -> c.disable())                // stateless bearer-token API only
            .build();
    }
}
```

Rules are evaluated **in order**, first match wins: put specific matchers before general ones. `anyRequest()` must be last.

## A runnable model

```java run
import java.util.*;
import java.util.function.*;

public class Main {
    record Request(String method, String path, Map<String, String> headers) {}
    record Principal(String name, Set<String> roles) {}
    static final class Ctx { Principal user; String response; }

    interface Filter { void doFilter(Request r, Ctx c, Runnable chain); }

    static void run(List<Filter> filters, int i, Request r, Ctx c, Runnable servlet) {
        if (i == filters.size()) { servlet.run(); return; }
        filters.get(i).doFilter(r, c, () -> run(filters, i + 1, r, c, servlet));
    }

    static final Map<String, Principal> TOKENS = Map.of(
            "t-alice", new Principal("alice", Set.of("USER")),
            "t-root", new Principal("root", Set.of("USER", "ADMIN")));

    public static void main(String[] args) {
        Filter authentication = (r, c, chain) -> {
            String h = r.headers().get("Authorization");
            if (h != null) {
                Principal p = TOKENS.get(h.replace("Bearer ", ""));
                if (p == null) { c.response = "401 invalid token"; return; }
                c.user = p;
            }
            chain.run();
        };
        Filter authorization = (r, c, chain) -> {
            boolean publicGet = r.method().equals("GET") && r.path().startsWith("/api/books");
            if (publicGet) { chain.run(); return; }
            if (c.user == null) { c.response = "401 authentication required"; return; }
            if (r.path().startsWith("/api/admin") && !c.user.roles().contains("ADMIN")) { c.response = "403 forbidden"; return; }
            chain.run();
        };
        List<Filter> chain = List.of(authentication, authorization);

        List<Request> reqs = List.of(
                new Request("GET", "/api/books", Map.of()),
                new Request("POST", "/api/books", Map.of()),
                new Request("POST", "/api/books", Map.of("Authorization", "Bearer t-alice")),
                new Request("DELETE", "/api/admin/cache", Map.of("Authorization", "Bearer t-alice")),
                new Request("DELETE", "/api/admin/cache", Map.of("Authorization", "Bearer t-root")),
                new Request("GET", "/api/me", Map.of("Authorization", "Bearer forged")));
        for (Request r : reqs) {
            Ctx c = new Ctx();
            run(chain, 0, r, c, () -> c.response = "200 handled by controller" + (c.user == null ? "" : " for " + c.user.name()));
            System.out.printf("%-6s %-17s -> %s%n", r.method(), r.path(), c.response);
        }
    }
}
```

## Exercise: first matching rule wins

Implement `decide` over an **ordered** list of rules (`path prefix`, `required role` or `"permitAll"` / `"authenticated"`).
Return `200`, `401` or `403`. Rules are checked top to bottom; the first whose prefix matches decides.

```java exercise id=first-match-rule
import java.util.*;

public class Main {
    record Rule(String prefix, String access) {}

    static int decide(List<Rule> rules, String path, Set<String> roles /* null = anonymous */) {
        // TODO: first rule whose prefix matches path:
        //   "permitAll" -> 200; anonymous -> 401; "authenticated" -> 200; otherwise role must be in roles else 403
        return 200;
    }

    public static void main(String[] args) {
        List<Rule> rules = List.of(new Rule("/api/admin", "ADMIN"), new Rule("/api/public", "permitAll"),
                new Rule("/api", "authenticated"));
        System.out.println(decide(rules, "/api/public/info", null));
        System.out.println(decide(rules, "/api/orders", null));
        System.out.println(decide(rules, "/api/orders", Set.of("USER")));
        System.out.println(decide(rules, "/api/admin/users", Set.of("USER")));
        System.out.println(decide(rules, "/api/admin/users", Set.of("ADMIN")));
        System.out.println(decide(rules, "/api/admin/users", null));
    }
}
```

```text expect id=first-match-rule
200
401
200
403
200
401
```

```java solution id=first-match-rule
import java.util.*;

public class Main {
    record Rule(String prefix, String access) {}

    static int decide(List<Rule> rules, String path, Set<String> roles) {
        for (Rule r : rules) {
            if (!path.startsWith(r.prefix())) continue;
            if (r.access().equals("permitAll")) return 200;
            if (roles == null) return 401;
            if (r.access().equals("authenticated")) return 200;
            return roles.contains(r.access()) ? 200 : 403;
        }
        return 403;   // deny by default
    }

    public static void main(String[] args) {
        List<Rule> rules = List.of(new Rule("/api/admin", "ADMIN"), new Rule("/api/public", "permitAll"),
                new Rule("/api", "authenticated"));
        System.out.println(decide(rules, "/api/public/info", null));
        System.out.println(decide(rules, "/api/orders", null));
        System.out.println(decide(rules, "/api/orders", Set.of("USER")));
        System.out.println(decide(rules, "/api/admin/users", Set.of("USER")));
        System.out.println(decide(rules, "/api/admin/users", Set.of("ADMIN")));
        System.out.println(decide(rules, "/api/admin/users", null));
    }
}
```

> **Practice in the workbench:** add `spring-boot-starter-security` to `workbench/spring-lab` and a `SecurityFilterChain` that permits
> `GET /api/books/**` and `/actuator/health`, and requires HTTP Basic for everything else. Start with `logging.level.org.springframework.security=TRACE`
> and read the list of filters printed per request. Compare the status codes for no credentials vs a user lacking a role.

## Interview check

**Q: Authentication vs authorization?**
> Authentication proves identity and produces an `Authentication` in the `SecurityContext`; authorization decides access for that identity.
> Failure gives 401 vs 403 respectively.

**Q: What is `DelegatingFilterProxy` for?**
> A plain servlet filter registered with the container that delegates to the Spring-managed `FilterChainProxy` bean, so security filters
> can use DI and multiple `SecurityFilterChain`s.

**Q: Where is the current user stored, and what about async code?**
> `SecurityContextHolder`, a `ThreadLocal` by default. New threads do not see it unless you use delegating executors or an inheritable strategy.

**Q: Why did `requestMatchers("/api/**").authenticated()` make my admin rule useless?**
> Rules are first-match-wins. The broad rule matched before `/api/admin/**`. Order specific to general.

**Q: Who turns an `AccessDeniedException` into a response?**
> `ExceptionTranslationFilter`: anonymous user → `AuthenticationEntryPoint` (401 / login redirect), authenticated user → `AccessDeniedHandler` (403).
