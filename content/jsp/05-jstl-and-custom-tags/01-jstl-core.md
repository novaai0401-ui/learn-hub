---
title: "JSTL core: c:forEach, c:if, c:choose, c:set, c:url, c:out"
description: The core tag library that replaced scriptlets, what each tag compiles to, and the varStatus object.
minutes: 13
objectives:
  - Use c:forEach with items, begin/end/step and varStatus
  - Choose between c:if and c:choose/c:when/c:otherwise
  - Explain why c:url and c:out exist (encoding and escaping)
---

## Explain it like I'm 10

JSTL is a set of ready-made tags that do common page jobs, such as loops, if-checks and printing values safely, so you do not have to write Java inside the page. The page stays looking like HTML and is much easier to read.

Think of a box of rubber stamps: one stamp says "repeat this for each child", another says "only if it is raining", another prints a name neatly. You use stamps instead of writing everything by hand every time.

Tiny example: with a list of three pets, Rex, Tom and Bubbles, the tag c:forEach repeats a line three times. Its status object tells you the position, so you can write "1. Rex", "2. Tom", "3. Bubbles". A c:if test="${pets.size() > 2}" shows "That's a lot of pets!".

Words to know:
- **JSTL**: JSP Standard Tag Library, the official set of reusable JSP tags.
- **c:forEach**: loops over a list or a range of numbers.
- **c:if / c:choose**: show something only when a condition is true; c:choose works like "if, else if, else".
- **c:set**: stores a value in a scope under a name.
- **c:out**: prints a value with special characters escaped, which is safer.
- **c:url**: builds a link with the right app path and encoded parameters.
- **varStatus**: an object giving loop details like index, count, first and last.


## Why JSTL

Scriptlets (`<% for (...) { %>`) mix Java into markup, cannot be reused and are untestable. JSTL is a
**standard tag library**: each tag is a Java class the container calls, so the page stays declarative.
In Jakarta EE 10 / Spring Boot 3 the URIs are the short `jakarta.tags.*` names:

```jsp
<%@ taglib prefix="c"   uri="jakarta.tags.core" %>
<%@ taglib prefix="fmt" uri="jakarta.tags.fmt" %>
<%@ taglib prefix="fn"  uri="jakarta.tags.functions" %>
<%-- Old javax-era URI: http://java.sun.com/jsp/jstl/core  (still accepted by JSTL 3.0 impls) --%>
```

## The core tags

```jsp
<c:set var="total" value="${0}" scope="page"/>
<c:forEach var="book" items="${books}" varStatus="st">
  <tr class="${st.index % 2 == 0 ? 'even' : 'odd'}">
    <td>${st.count}</td><td><c:out value="${book.title}"/></td>
  </tr>
  <c:set var="total" value="${total + book.price}"/>
</c:forEach>

<c:choose>
  <c:when test="${empty books}">No books.</c:when>
  <c:when test="${fn:length(books) == 1}">One book.</c:when>
  <c:otherwise>${fn:length(books)} books.</c:otherwise>
</c:choose>

<a href="<c:url value='/books'><c:param name='q' value='${q}'/></c:url>">search</a>
```

| Tag | Purpose / pitfall |
|---|---|
| `c:forEach` | iterate Collection, array, Map (entries: `${e.key}`), or `begin`/`end`/`step` ranges. `varStatus` gives `index` (0-based), `count` (1-based), `first`, `last`. |
| `c:if` | single branch, **no else**. |
| `c:choose/when/otherwise` | if / else-if / else; first true `when` wins. |
| `c:set` | write an attribute into a scope (default `page`); `target`+`property` sets a bean/Map property. |
| `c:remove` | remove an attribute. |
| `c:out` | write a value **HTML-escaped** (`escapeXml="true"` default), with a `default`. |
| `c:url` | prepends the context path, URL-encodes `c:param`s, and appends `;jsessionid` if cookies are off. |
| `c:import` | include a resource, even from another URL (unlike `jsp:include`). |
| `c:catch` | swallow an exception into a variable. |

Look at `workbench/spring-lab/src/main/webapp/WEB-INF/jsp/books.jsp`: `c:forEach` with `varStatus`,
`c:out` for user-controlled text and `c:if test="${empty books}"` for the empty state.

## c:forEach modelled in Java

The tag handler stores each element as a page attribute named `var`, plus a status object, then
evaluates its body. The model below renders a table string the same way.

```java run
import java.util.*;

record Book(String title, String author, int year) {}

class Status {
    int index; int count; boolean first; boolean last;
}

public class Main {
    static String esc(String s) {
        return s.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")
                .replace("\"", "&#034;").replace("'", "&#039;");
    }

    public static void main(String[] args) {
        List<Book> books = List.of(new Book("Dune", "Herbert", 1965),
                                   new Book("<b>Hack</b>", "Eve", 2024),
                                   new Book("Emma", "Austen", 1815));
        StringBuilder out = new StringBuilder("<table>\n");
        Status st = new Status();
        for (int i = 0; i < books.size(); i++) {
            st.index = i; st.count = i + 1; st.first = i == 0; st.last = i == books.size() - 1;
            Book book = books.get(i);           // pageContext.setAttribute("book", ...)
            out.append("  <tr class=\"").append(st.index % 2 == 0 ? "even" : "odd").append("\">")
               .append("<td>").append(st.count).append("</td>")
               .append("<td>").append(esc(book.title())).append("</td>")   // <c:out>
               .append(st.last ? "<td>last</td>" : "")
               .append("</tr>\n");
        }
        out.append("</table>");
        System.out.println(out);
    }
}
```

## Exercise: c:choose and begin/end/step

Model `<c:forEach begin="1" end="10" step="3" var="n">` with a `c:choose` inside: print `n fizz`
when `n` is divisible by 2, `n big` when `n > 5`, otherwise `n plain` (first matching `when` wins).

```java exercise id=jsp-jstl-choose
public class Main {
    public static void main(String[] args) {
        // TODO: loop begin=1 end=10 step=3 (inclusive end) and apply the c:choose rules
    }
}
```

```text expect id=jsp-jstl-choose
1 plain
4 fizz
7 big
10 fizz
```

```java solution id=jsp-jstl-choose
public class Main {
    public static void main(String[] args) {
        for (int n = 1; n <= 10; n += 3) {
            String label;
            if (n % 2 == 0) label = "fizz";        // first <c:when>
            else if (n > 5) label = "big";         // second <c:when>
            else label = "plain";                  // <c:otherwise>
            System.out.println(n + " " + label);
        }
    }
}
```

## Exercise: c:url encoding

`c:url` prepends the context path and URL-encodes params. Build `/shop/books?q=...&page=2` for
context path `/shop` and `q = "c++ & java"` using `URLEncoder.encode(v, UTF_8)`.

```java exercise id=jsp-jstl-url
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;

public class Main {
    public static void main(String[] args) {
        String contextPath = "/shop";
        String q = "c++ & java";
        // TODO: print contextPath + "/books?q=" + encoded q + "&page=2"
    }
}
```

```text expect id=jsp-jstl-url
/shop/books?q=c%2B%2B+%26+java&page=2
```

```java solution id=jsp-jstl-url
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;

public class Main {
    public static void main(String[] args) {
        String contextPath = "/shop";
        String q = "c++ & java";
        System.out.println(contextPath + "/books?q=" + URLEncoder.encode(q, StandardCharsets.UTF_8) + "&page=2");
    }
}
```

## The sql tag library (and why not)

JSTL also ships `sql` tags (`<sql:setDataSource>`, `<sql:query>`, `<sql:update>`). They are
deliberately not taught here: they put data access in the view, bypass transactions and the service
layer, and invite SQL injection. Interview answer: "it exists, it is for prototypes, never in
production MVC."

## Interview check

- **`varStatus.index` vs `varStatus.count`?**
  > `index` is 0-based (and with `begin` it is the actual position), `count` is 1-based iteration number. `first`/`last` are booleans.
- **How do you write an else with JSTL?**
  > `c:if` has none; use `c:choose` with `c:when` and `c:otherwise`.
- **Why `c:url` instead of a literal href?**
  > It prepends the context path (app may not be deployed at `/`), URL-encodes params, and rewrites with `jsessionid` when cookies are disabled.
- **Difference between `c:import` and `jsp:include`?**
  > Both include at request time, but `c:import` can fetch absolute URLs from other apps and can store the result in a variable.
- **Where does `c:set` write by default?**
  > Page scope. Pass `scope="request|session|application"` to change it.
