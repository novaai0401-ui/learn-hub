---
title: Expression Language - syntax and scope resolution
description: ${} and #{}, the dot and bracket operators, EL implicit objects, and the exact order in which an unqualified name is resolved across the four scopes.
minutes: 14
objectives:
  - Read and write EL expressions with . and [] for beans, maps, lists and arrays
  - Name the EL implicit objects and when to use pageScope/param/header/cookie
  - Implement the page → request → session → application lookup EL performs
---

## Explain it like I'm 10

Expression Language, or EL, is a short way to show data in a page by writing ${something} instead of Java code. You can reach inside objects with a dot, like ${user.name}. When you write a plain name, EL hunts for it through four storage areas in a fixed order and uses the first one it finds.

Think of looking for your lost hat. You check your own pocket first, then your school bag, then your locker, then the school's lost-and-found. You stop as soon as you find a hat, even if there is another hat further along.

Tiny example: "colour" is "red" in the request and "blue" in the session. ${colour} shows red, because request is checked before session. ${sessionScope.colour} goes straight to the session and shows blue.

Words to know:
- **EL**: Expression Language, the ${...} syntax for reading values in JSP.
- **Dot and bracket**: user.name and user["name"] both read a property; brackets also work for map keys and list positions.
- **Scope**: a storage area: page, request, session or application.
- **Scope resolution order**: page, then request, then session, then application.
- **EL implicit objects**: built-in names like param, header, cookie, sessionScope, which are different from the JSP implicit objects.
- **#{...}**: deferred syntax, evaluated later by frameworks like JSF rather than straight away.


## Syntax

```jsp
${book.title}            <%-- bean getter: getTitle() --%>
${book["title"]}         <%-- same; [] allows dynamic / non-identifier keys --%>
${prices["dune"]}        <%-- Map.get("dune") --%>
${books[0].author}       <%-- List.get(0) / array[0], then getAuthor() --%>
${header["user-agent"]}  <%-- key with a dash: must use [] --%>
${books.size()}          <%-- method invocation (EL 2.2+) --%>
${1 + 2} ${a gt b} ${empty list} ${x == null ? 'n/a' : x}
```

Resolution of `${a.b}`: evaluate `a` (variable lookup), then resolve `b` on it:
`Map` → `get("b")`; `List`/array → index; otherwise a **bean property** via `getB()`/`isB()`.
EL is **null-safe on the base**: if `book` is null, `${book.title}` is `""` (empty string), not an
exception — EL never prints `null`, it prints nothing. But `${book.author.name}` with a null
`book.author` also prints `""` only because the chain short-circuits; a method call on null does
throw.

`${}` is **immediate** evaluation (JSP). `#{}` is **deferred** — the expression is handed to a tag
(JSF, Spring Web Flow) as a `ValueExpression` it can read *and write* later. In plain JSP 2.1+
`#{}` in template text is an error unless `deferredSyntaxAllowedAsLiteral` is set.

## Implicit objects of EL (not the same as the JSP ones!)

| EL object | Type | Example |
|---|---|---|
| `pageScope`, `requestScope`, `sessionScope`, `applicationScope` | `Map<String,Object>` | `${sessionScope.user}` |
| `param` / `paramValues` | `Map<String,String>` / `Map<String,String[]>` | `${param.id}`, `${paramValues.tag[0]}` |
| `header` / `headerValues` | maps | `${header.host}` |
| `cookie` | `Map<String,Cookie>` | `${cookie.JSESSIONID.value}` |
| `initParam` | `Map<String,String>` | context params |
| `pageContext` | `PageContext` | `${pageContext.request.contextPath}` |

Only `pageContext` is a real object; the rest are maps, and `request`, `session` and `out` are
**not** available by those names in EL. `${request.contextPath}` is a common mistake — it looks up
an attribute called `request` and prints nothing. Use `${pageContext.request.contextPath}`.

## Scope resolution order

An unqualified name `${title}` is resolved by `pageContext.findAttribute("title")`:
**page → request → session → application**, first non-null wins. Qualify with a scope map to skip
the search: `${sessionScope.title}`.

Spring MVC puts `Model` attributes in **request** scope before forwarding, so `${books}` in
`books.jsp` finds them at step two. A stale session attribute of the same name would **not** shadow
it (request is searched first) — but a page-scoped `<c:set var="books">` would.

```java run
import java.util.*;

public class ElScopeDemo {
    static final String[] ORDER = {"page", "request", "session", "application"};
    static Map<String, Map<String, Object>> scopes = new LinkedHashMap<>();
    static { for (String s : ORDER) scopes.put(s, new HashMap<>()); }

    /** ${name} */
    static Object findAttribute(String name) {
        for (String s : ORDER) {
            Object v = scopes.get(s).get(name);
            if (v != null) return v;
        }
        return null;
    }
    /** ${xxxScope.name} */
    static Object scoped(String scope, String name) { return scopes.get(scope).get(name); }

    /** EL prints null as "" */
    static String render(Object v) { return v == null ? "" : String.valueOf(v); }

    public static void main(String[] args) {
        scopes.get("application").put("title", "Default title");
        scopes.get("session").put("user", "ann");
        scopes.get("session").put("title", "Ann's title");
        scopes.get("request").put("books", List.of("Dune", "Emma"));

        System.out.println("${title}             -> " + render(findAttribute("title")));
        System.out.println("${applicationScope.title} -> " + render(scoped("application", "title")));
        System.out.println("${requestScope.title} -> [" + render(scoped("request", "title")) + "]");
        System.out.println("${books}             -> " + render(findAttribute("books")));
        System.out.println("${nothing}           -> [" + render(findAttribute("nothing")) + "]");

        scopes.get("page").put("title", "c:set page title");         // <c:set var="title" value=".."/>
        System.out.println("after c:set: ${title} -> " + render(findAttribute("title")));
    }
}
```

## Exercise: a tiny EL evaluator

Implement `eval(expr, scopes)` for expressions of the form `${a.b.c}` where each segment after
the first is resolved against a `Map` (by key) or a bean (by `getX()`/`isX()` via reflection).
Null anywhere in the chain yields `""`. Also support `${scopeName.x}` where `scopeName` is one of
`pageScope`, `requestScope`, `sessionScope`, `applicationScope`.

```java exercise id=el-evaluator
import java.lang.reflect.*;
import java.util.*;

class Author { private final String name; Author(String n) { name = n; } public String getName() { return name; } }
class Book {
    private final String title; private final Author author; private final boolean available;
    Book(String t, Author a, boolean av) { title = t; author = a; available = av; }
    public String getTitle() { return title; }
    public Author getAuthor() { return author; }
    public boolean isAvailable() { return available; }
}

public class Main {
    static final String[] ORDER = {"page", "request", "session", "application"};

    static String eval(String expr, Map<String, Map<String, Object>> scopes) throws Exception {
        String inner = expr.substring(2, expr.length() - 1);
        String[] parts = inner.split("\\.");
        Object current = null;
        int start = 1;
        // TODO 1: if parts[0] ends with "Scope" -> current = scopes.get(<prefix>).get(parts[1]); start = 2
        //         else: search ORDER for parts[0]
        // TODO 2: for each remaining part: if current == null -> return "";
        //         Map -> get(part); else bean -> call getPart() or isPart()
        // TODO 3: return current == null ? "" : String.valueOf(current)
        return "";
    }

    public static void main(String[] args) throws Exception {
        Map<String, Map<String, Object>> scopes = new LinkedHashMap<>();
        for (String s : ORDER) scopes.put(s, new HashMap<>());
        scopes.get("request").put("book", new Book("Dune", new Author("Herbert"), true));
        scopes.get("request").put("orphan", new Book("Anon", null, false));
        scopes.get("session").put("user", Map.of("name", "ann", "roles", List.of("ADMIN")));
        scopes.get("application").put("book", "APP-LEVEL");

        for (String e : new String[] {"${book.title}", "${book.author.name}", "${book.available}",
                                      "${orphan.author.name}", "${user.name}", "${user.roles}",
                                      "${applicationScope.book}", "${missing.x}"}) {
            System.out.println(e + " = [" + eval(e, scopes) + "]");
        }
    }
}
```

```text expect id=el-evaluator
${book.title} = [Dune]
${book.author.name} = [Herbert]
${book.available} = [true]
${orphan.author.name} = []
${user.name} = [ann]
${user.roles} = [[ADMIN]]
${applicationScope.book} = [APP-LEVEL]
${missing.x} = []
```

```java solution id=el-evaluator
import java.lang.reflect.*;
import java.util.*;

class Author { private final String name; Author(String n) { name = n; } public String getName() { return name; } }
class Book {
    private final String title; private final Author author; private final boolean available;
    Book(String t, Author a, boolean av) { title = t; author = a; available = av; }
    public String getTitle() { return title; }
    public Author getAuthor() { return author; }
    public boolean isAvailable() { return available; }
}

public class Main {
    static final String[] ORDER = {"page", "request", "session", "application"};

    static String eval(String expr, Map<String, Map<String, Object>> scopes) throws Exception {
        String inner = expr.substring(2, expr.length() - 1);
        String[] parts = inner.split("\\.");
        Object current = null;
        int start = 1;
        if (parts[0].endsWith("Scope")) {
            String scope = parts[0].substring(0, parts[0].length() - 5);
            current = scopes.get(scope).get(parts[1]);
            start = 2;
        } else {
            for (String s : ORDER) { current = scopes.get(s).get(parts[0]); if (current != null) break; }
        }
        for (int i = start; i < parts.length; i++) {
            if (current == null) return "";
            current = resolve(current, parts[i]);
        }
        return current == null ? "" : String.valueOf(current);
    }

    static Object resolve(Object base, String prop) throws Exception {
        if (base instanceof Map) return ((Map<?, ?>) base).get(prop);
        String cap = Character.toUpperCase(prop.charAt(0)) + prop.substring(1);
        for (String prefix : new String[] {"get", "is"}) {
            try { return base.getClass().getMethod(prefix + cap).invoke(base); }
            catch (NoSuchMethodException ignored) { }
        }
        throw new IllegalArgumentException("no property " + prop);
    }

    public static void main(String[] args) throws Exception {
        Map<String, Map<String, Object>> scopes = new LinkedHashMap<>();
        for (String s : ORDER) scopes.put(s, new HashMap<>());
        scopes.get("request").put("book", new Book("Dune", new Author("Herbert"), true));
        scopes.get("request").put("orphan", new Book("Anon", null, false));
        scopes.get("session").put("user", Map.of("name", "ann", "roles", List.of("ADMIN")));
        scopes.get("application").put("book", "APP-LEVEL");

        for (String e : new String[] {"${book.title}", "${book.author.name}", "${book.available}",
                                      "${orphan.author.name}", "${user.name}", "${user.roles}",
                                      "${applicationScope.book}", "${missing.x}"}) {
            System.out.println(e + " = [" + eval(e, scopes) + "]");
        }
    }
}
```

## Interview check

- **In which order does `${name}` search the scopes?**
  > page, request, session, application — `PageContext.findAttribute`. First non-null wins; `null` in a narrower scope does not stop the search.
- **`${book.title}` vs `${book["title"]}`?**
  > Equivalent. `[]` is required when the key is not a valid identifier (`header["user-agent"]`), is dynamic (`map[key]`), or is a numeric index.
- **Why does `${request.contextPath}` print nothing?**
  > `request` is a JSP scripting implicit object, not an EL one. EL looks for an attribute named `request`, finds none, and renders `""`. Use `${pageContext.request.contextPath}`.
- **What does EL print for a null value?**
  > The empty string (and `0`/`false` for numeric/boolean coercion contexts). This is both convenient and a source of silent bugs — a typo in a property name shows as blank, not as an error, unless the property truly does not exist on a non-null bean, which throws `PropertyNotFoundException`.
- **`${}` vs `#{}`?**
  > `${}` evaluates immediately when the page renders. `#{}` creates a deferred `ValueExpression` for a tag/component to evaluate later (and possibly set), used by JSF; plain JSP treats it as an error in template text.
