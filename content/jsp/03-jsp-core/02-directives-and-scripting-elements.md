---
title: Directives, scriptlets, declarations and expressions
description: The three directives, the three scripting elements, what each becomes in the servlet, and why modern JSP bans scriptlets in favour of EL and JSTL.
minutes: 12
objectives:
  - Use page, include and taglib directives correctly
  - Tell scriptlets, declarations and expressions apart by their generated code
  - Argue the case against scriptlets and know how to enforce the ban
---

## Explain it like I'm 10

A JSP page has special marks mixed into its HTML. Directives are instructions to the translator, like "this page uses UTF-8" or "paste in that other file". Scripting elements let you drop raw Java into the page. Doing that used to be common, but it makes pages messy and buggy, so today we use simpler tags and expressions instead.

Think of a school play script. Notes in the margin for the stage crew ("lights dim here") are like directives: they are not spoken on stage. Lines written for actors are the page content. Letting each actor ad-lib whole scenes is like scriptlets: possible, but chaos.

Tiny example: <%! int count = 0; %> puts count on the single shared servlet, so every visitor bumps the same number: Ana sees 1, Ben sees 2. <% int count = 0; %> is a fresh local each time, so everyone sees 1.

Words to know:
- **Directive**: a <%@ ... %> instruction for the translator: page, include or taglib.
- **Scriptlet**: a block of Java code <% ... %> that runs inside the request method.
- **Declaration**: <%! ... %>, which adds a field or method to the generated servlet class.
- **Expression**: <%= ... %>, which prints the value of a piece of Java.
- **EL and JSTL**: the cleaner modern replacements, a small expression language and a tag library.


## Directives: instructions to the translator

```jsp
<%@ page contentType="text/html;charset=UTF-8" import="java.util.*, java.time.*"
         session="true" errorPage="error.jsp" isErrorPage="false" isELIgnored="false" %>
<%@ include file="/WEB-INF/jsp/header.jspf" %>      <%-- static, at translation time --%>
<%@ taglib prefix="c" uri="jakarta.tags.core" %>     <%-- Jakarta EE 10 URI; older: http://java.sun.com/jsp/jstl/core --%>
```

| Directive | Effect |
|---|---|
| `page` | class-level settings: imports, content type, buffering, session, error page, EL on/off |
| `include file=` | **static** include: the file's *source* is pasted in before translation → one servlet. Variables are shared; a change to the fragment needs the including page retranslated |
| `taglib` | declares a tag library prefix; the `uri` is looked up in the TLD files on the classpath |

Contrast `<%@ include file %>` with the **action** `<jsp:include page="x.jsp"/>`: the action is a
runtime `RequestDispatcher.include` of a separately-compiled page, and it can take `<jsp:param>`.
Static include is faster; dynamic include is modular.

## The three scripting elements

| Element | Syntax | Becomes | Scope of variables |
|---|---|---|---|
| **Scriptlet** | `<% code %>` | statements inside `_jspService` | local to the request |
| **Expression** | `<%= expr %>` | `out.print(expr)` — no semicolon! | — |
| **Declaration** | `<%! member %>` | fields/methods of the servlet **class** | shared by all requests |

```jsp
<%! private int visits = 0; %>                 <%-- shared field: race condition --%>
<% int local = 0; local++; %>                  <%-- per request --%>
<p><%= "visits: " + (++visits) %></p>          <%-- expression --%>
```

## Why scriptlets are discouraged

1. **No separation of concerns** — business logic in the view; untestable without a container.
2. **Thread-safety traps** via declarations.
3. **Not reusable**; copy-paste between pages.
4. **No automatic escaping** — `<%= userInput %>` is an XSS hole; `${}` with `<c:out>` or
   `<c:out value>` escapes by default.
5. **Tooling**: Java inside HTML defeats IDE checks, designers, and templating consistency.

JSP 2.0 (2003) gave EL and JSTL precisely so that pages need no Java. Enforce it with:

```xml
<jsp-config>
  <jsp-property-group>
    <url-pattern>*.jsp</url-pattern>
    <scripting-invalid>true</scripting-invalid>   <!-- translation error on any <% %> -->
    <el-ignored>false</el-ignored>
    <include-prelude>/WEB-INF/jsp/taglibs.jspf</include-prelude>
    <trim-directive-whitespaces>true</trim-directive-whitespaces>
  </jsp-property-group>
</jsp-config>
```

## Modelling the shared-declaration bug vs a local

```java run
import java.util.concurrent.*;
import java.util.concurrent.atomic.*;

// What `<%! int visits = 0; %>` and `<% int local = 0; %>` compile to
class Visits_jsp {
    int visits = 0;                           // declaration -> instance field
    void _jspService(StringBuilder out) {
        int local = 0;                        // scriptlet local -> stack
        local++;
        visits++;                             // shared, unsynchronized
        out.append("local=" + local);
    }
}

public class ScriptingDemo {
    public static void main(String[] args) throws Exception {
        Visits_jsp page = new Visits_jsp();
        ExecutorService pool = Executors.newFixedThreadPool(8);
        AtomicInteger wrongLocal = new AtomicInteger();
        for (int i = 0; i < 100_000; i++) pool.submit(() -> {
            StringBuilder out = new StringBuilder();
            page._jspService(out);
            if (!out.toString().equals("local=1")) wrongLocal.incrementAndGet();
        });
        pool.shutdown(); pool.awaitTermination(1, TimeUnit.MINUTES);
        System.out.println("scriptlet local wrong: " + wrongLocal.get());        // always 0
        System.out.println("declaration counter <= 100000: " + (page.visits <= 100_000) + " (the exact value varies run to run)");
    }
}
```

## Exercise: classify scripting elements

Write `classify` that returns `DIRECTIVE`, `DECLARATION`, `EXPRESSION`, `COMMENT`, `SCRIPTLET` or
`TEXT` for each snippet, and `generated` that returns what an expression or scriptlet becomes.

```java exercise id=classify-elements
import java.util.*;

public class Main {
    static String classify(String s) {
        // TODO: <%@ -> DIRECTIVE, <%! -> DECLARATION, <%= -> EXPRESSION, <%-- -> COMMENT,
        //       <% -> SCRIPTLET, anything else -> TEXT
        return "TEXT";
    }
    static String generated(String s) {
        // TODO: EXPRESSION "<%= x %>" -> "out.print(x);"   SCRIPTLET "<% x %>" -> "x"
        //       DECLARATION -> "/* class member */"   TEXT -> out.write("...");   others -> ""
        return "";
    }
    public static void main(String[] args) {
        String[] snippets = {
            "<%@ page import=\"java.util.*\" %>",
            "<%! int n; %>",
            "<%= user.getName() %>",
            "<%-- todo --%>",
            "<% if (ok) { %>",
            "<b>Hi</b>"
        };
        for (String s : snippets) System.out.println(classify(s) + " | " + generated(s));
    }
}
```

```text expect id=classify-elements
DIRECTIVE |
DECLARATION | /* class member */
EXPRESSION | out.print(user.getName());
COMMENT |
SCRIPTLET | if (ok) {
TEXT | out.write("<b>Hi</b>");
```

```java solution id=classify-elements
import java.util.*;

public class Main {
    static String classify(String s) {
        if (s.startsWith("<%@")) return "DIRECTIVE";
        if (s.startsWith("<%!")) return "DECLARATION";
        if (s.startsWith("<%=")) return "EXPRESSION";
        if (s.startsWith("<%--")) return "COMMENT";
        if (s.startsWith("<%")) return "SCRIPTLET";
        return "TEXT";
    }
    static String inner(String s) {
        return s.substring(3, s.length() - 2).trim();
    }
    static String generated(String s) {
        switch (classify(s)) {
            case "EXPRESSION":  return "out.print(" + inner(s) + ");";
            case "SCRIPTLET":   return s.substring(2, s.length() - 2).trim();
            case "DECLARATION": return "/* class member */";
            case "TEXT":        return "out.write(\"" + s + "\");";
            default:            return "";
        }
    }
    public static void main(String[] args) {
        String[] snippets = {
            "<%@ page import=\"java.util.*\" %>",
            "<%! int n; %>",
            "<%= user.getName() %>",
            "<%-- todo --%>",
            "<% if (ok) { %>",
            "<b>Hi</b>"
        };
        for (String s : snippets) System.out.println(classify(s) + " | " + generated(s));
    }
}
```

## Exercise: convert a scriptlet page to JSTL and EL

The everyday legacy task: turn scriptlets into JSTL and EL **and gain escaping on the way**. A raw
`<%= b.getTitle() %>` is an XSS hole; `<c:out value="${b.title}"/>` is not. Implement `convert` for
one line at a time:

* `<% for (Type v : items) { %>` becomes `<c:forEach var="v" items="${items}">`;
* `<% if (cond) { %>` becomes `<c:if test="${cond}">`. In `cond`, first turn `x.isEmpty()` into
  `empty x`, then apply the getter rule, then `==`, `!=`, `&&` and `||` become `eq`, `ne`, `and`
  and `or`. The order matters: `${books.empty}` on a `List` fails, because EL resolves a list's
  properties as indexes;
* `<% } %>` closes the innermost open block with `</c:if>` or `</c:forEach>`, or gives `ERROR unbalanced }`;
* any other line keeps its text, with each `<%= expr %>` replaced by `<c:out value="${expr}"/>`;
* the getter rule (`el`, given): `b.getTitle()` becomes `b.title` and `b.isOnSale()` becomes `b.onSale`;
* after the last line, a block that is still open adds `ERROR unclosed </c:...>`.

```java exercise id=scriptlet-to-jstl
import java.util.*;
import java.util.regex.*;

public class Main {
    /** b.getTitle() -> b.title, b.isActive() -> b.active, user -> user */
    static String el(String java) {
        Matcher m = Pattern.compile("\\.(get|is)([A-Z])(\\w*)\\(\\)").matcher(java.trim());
        StringBuilder sb = new StringBuilder();
        while (m.find()) m.appendReplacement(sb, "." + m.group(2).toLowerCase() + m.group(3));
        m.appendTail(sb);
        return sb.toString();
    }

    static List<String> convert(List<String> lines) {
        List<String> out = new ArrayList<>();
        Deque<String> open = new ArrayDeque<>();          // closing tag for each open block
        Pattern forEach = Pattern.compile("<% for \\(\\w+ (\\w+) : (\\w+)\\) \\{ %>");
        Pattern ifOpen  = Pattern.compile("<% if \\((.+)\\) \\{ %>");
        Pattern expr    = Pattern.compile("<%= (.+?) %>");
        for (String line : lines) {
            // TODO: apply the rules using forEach, ifOpen, expr and the open stack
            out.add(line);
        }
        return out;
    }

    public static void main(String[] args) {
        List<String> jsp = List.of(
            "<h1>Hi <%= user.getName() %></h1>",
            "<% if (books.isEmpty()) { %>",
            "<p>No books</p>",
            "<% } %>",
            "<% for (Book b : books) { %>",
            "<li><%= b.getTitle() %> (<%= b.getYear() %>)</li>",
            "<% if (b.isOnSale() && b.getStock() != 0) { %>",
            "<b>sale</b>",
            "<% } %>",
            "<% } %>");
        convert(jsp).forEach(System.out::println);
        System.out.println("--");
        convert(List.of("<% for (Book b : books) { %>", "<li><%= b.getTitle() %></li>")).forEach(System.out::println);
    }
}
```

```text expect id=scriptlet-to-jstl
<h1>Hi <c:out value="${user.name}"/></h1>
<c:if test="${empty books}">
<p>No books</p>
</c:if>
<c:forEach var="b" items="${books}">
<li><c:out value="${b.title}"/> (<c:out value="${b.year}"/>)</li>
<c:if test="${b.onSale and b.stock ne 0}">
<b>sale</b>
</c:if>
</c:forEach>
--
<c:forEach var="b" items="${books}">
<li><c:out value="${b.title}"/></li>
ERROR unclosed </c:forEach>
```

```java solution id=scriptlet-to-jstl
import java.util.*;
import java.util.regex.*;

public class Main {
    /** b.getTitle() -> b.title, b.isActive() -> b.active, user -> user */
    static String el(String java) {
        Matcher m = Pattern.compile("\\.(get|is)([A-Z])(\\w*)\\(\\)").matcher(java.trim());
        StringBuilder sb = new StringBuilder();
        while (m.find()) m.appendReplacement(sb, "." + m.group(2).toLowerCase() + m.group(3));
        m.appendTail(sb);
        return sb.toString();
    }

    static List<String> convert(List<String> lines) {
        List<String> out = new ArrayList<>();
        Deque<String> open = new ArrayDeque<>();          // closing tag for each open block
        Pattern forEach = Pattern.compile("<% for \\(\\w+ (\\w+) : (\\w+)\\) \\{ %>");
        Pattern ifOpen  = Pattern.compile("<% if \\((.+)\\) \\{ %>");
        Pattern expr    = Pattern.compile("<%= (.+?) %>");
        for (String line : lines) {
            Matcher m;
            if ((m = forEach.matcher(line)).matches()) {
                out.add("<c:forEach var=\"" + m.group(1) + "\" items=\"${" + m.group(2) + "}\">");
                open.push("</c:forEach>");
            } else if ((m = ifOpen.matcher(line)).matches()) {
                // isEmpty() first: ${books.empty} would fail, because EL resolves a List's properties as indexes
                String cond = m.group(1).replaceAll("(\\w[\\w.]*)\\.isEmpty\\(\\)", "empty $1");
                cond = el(cond).replace("==", "eq").replace("!=", "ne").replace("&&", "and").replace("||", "or");
                out.add("<c:if test=\"${" + cond + "}\">");
                open.push("</c:if>");
            } else if (line.equals("<% } %>")) {
                out.add(open.isEmpty() ? "ERROR unbalanced }" : open.pop());
            } else {
                StringBuilder sb = new StringBuilder();
                m = expr.matcher(line);
                while (m.find()) m.appendReplacement(sb, Matcher.quoteReplacement("<c:out value=\"${" + el(m.group(1)) + "}\"/>"));
                m.appendTail(sb);
                out.add(sb.toString());
            }
        }
        if (!open.isEmpty()) out.add("ERROR unclosed " + open.peek());
        return out;
    }

    public static void main(String[] args) {
        List<String> jsp = List.of(
            "<h1>Hi <%= user.getName() %></h1>",
            "<% if (books.isEmpty()) { %>",
            "<p>No books</p>",
            "<% } %>",
            "<% for (Book b : books) { %>",
            "<li><%= b.getTitle() %> (<%= b.getYear() %>)</li>",
            "<% if (b.isOnSale() && b.getStock() != 0) { %>",
            "<b>sale</b>",
            "<% } %>",
            "<% } %>");
        convert(jsp).forEach(System.out::println);
        System.out.println("--");
        convert(List.of("<% for (Book b : books) { %>", "<li><%= b.getTitle() %></li>")).forEach(System.out::println);
    }
}
```

## Interview check

- **`<%@ include file %>` vs `<jsp:include page %>`?**
  > The directive pastes source at translation time (one servlet, shared variables, fastest, fragment changes may not be picked up). The action calls `RequestDispatcher.include` at request time (separate servlet, can pass `jsp:param`, always current).
- **Why is `<%= x; %>` a translation error?**
  > It becomes `out.print(x;)` — the expression is wrapped in a method call, so the semicolon is a syntax error. Scriptlets need semicolons; expressions must not have them.
- **Give three reasons scriptlets are discouraged.**
  > Logic in the view is untestable; declarations create shared mutable state; `<%= %>` does not escape HTML (XSS); plus no reuse and poor tooling. EL + JSTL + custom tags replace all legitimate uses.
- **How do you forbid scriptlets project-wide?**
  > `<scripting-invalid>true</scripting-invalid>` in a `<jsp-property-group>` in `web.xml`; the translator then fails on any `<% %>`.
- **What does `isELIgnored` do and why does it exist?**
  > When `true`, `${...}` is treated as literal text. JSP 1.2 pages written before EL existed could contain `${}` sequences (e.g. for JavaScript templating), so web.xml version 2.3 apps default to ignoring EL for compatibility.
