---
title: How a JSP becomes a servlet
description: Translation, compilation, the _jspService method, the JSP lifecycle (jspInit/_jspService/jspDestroy) and why the first request is slow.
minutes: 12
objectives:
  - Describe the translate → compile → load → jspInit → _jspService → jspDestroy pipeline
  - Explain what template text, expressions and scriptlets turn into in the generated servlet
  - Know where generated sources live and how to precompile
---

## Explain it like I'm 10

Writing a web page by printing HTML line by line from Java is clumsy. JSP lets you write a page that looks mostly like HTML, with a few special bits for changing data. Behind the scenes the server turns that page into a normal Java servlet, compiles it, and runs it. That conversion is why the very first visit is slow.

Think of a recipe card written in friendly words. The first time someone orders the dish, the head chef rewrites the card as exact step-by-step kitchen instructions (translation), then trains the cook (compilation). After that, every order is quick, because the instructions are ready.

Tiny example: hello.jsp contains "Hello, ${name}". The first request turns it into a class with one method that writes "Hello, " and then the name. Ana visits: "Hello, Ana" after a short delay. Ben visits next: "Hello, Ben" straight away.

Words to know:
- **JSP**: JavaServer Pages, an HTML-like page file that becomes a servlet.
- **Translation**: turning the .jsp file into Java source code.
- **Compilation**: turning that Java source into runnable bytecode.
- **_jspService**: the generated method that runs once per request and writes the page.
- **jspInit / jspDestroy**: methods that run once when the page starts and stops, like a servlet's init and destroy.
- **Jasper**: the part of Tomcat that does this translating and compiling.


## A JSP is a servlet you did not write

JavaServer Pages invert the servlet: instead of Java that prints HTML, you write HTML that embeds
Java. The container (via **Jasper**, Tomcat's JSP engine) turns it back into a servlet:

```
books.jsp ──translate──► books_jsp.java ──javac──► books_jsp.class ──load──► jspInit()
                                                                              │
         every request ────────────────────────────────────────────────► _jspService(req, resp)
                                                                              │
         undeploy / reload ─────────────────────────────────────────────► jspDestroy()
```

* **Translation** happens on the first request (or at deployment with precompilation). That is
  why the first hit on a JSP takes a second — interviewers love "why is the first request slow?"
* The generated class extends `HttpJspBase` (Tomcat) which extends `HttpServlet`; its `service()`
  is final and calls `_jspService`, which you cannot override. `jspInit`/`jspDestroy` are the
  hooks you *may* override (in a `<%! %>` declaration).
* Tomcat writes the generated source under `work/Catalina/localhost/<app>/org/apache/jsp/`. Read
  it when debugging line numbers in stack traces.
* In development Jasper checks the `.jsp` timestamp (`checkInterval`) and re-translates on change;
  in production set `development=false`.

## What the translator does

| In the JSP | In `_jspService` |
|---|---|
| template text `<h1>Books</h1>` | `out.write("<h1>Books</h1>");` |
| expression `<%= count %>` | `out.print(count);` |
| scriptlet `<% if (x) { %>` | `if (x) {` copied verbatim |
| declaration `<%! int n; %>` | a **field/method of the class** (shared by all requests!) |
| directive `<%@ page import="java.util.*" %>` | `import java.util.*;` at the top |
| EL `${books.size()}` | `out.write(evaluate("${books.size()}"))` via the EL API |
| JSTL / actions | calls to tag handler objects |

Because declarations become instance fields, `<%! int counter = 0; %>` is the servlet-thread-safety
bug from module 1 in disguise.

## A mini translator

```java run
import java.util.*;

public class JspTranslator {
    static String translate(String jsp) {
        StringBuilder java = new StringBuilder();
        java.append("public void _jspService(req, resp) {\n");
        int i = 0;
        while (i < jsp.length()) {
            int open = jsp.indexOf("<%", i);
            if (open < 0) { text(java, jsp.substring(i)); break; }
            text(java, jsp.substring(i, open));
            int close = jsp.indexOf("%>", open);
            String inner = jsp.substring(open + 2, close);
            if (inner.startsWith("="))      java.append("  out.print(").append(inner.substring(1).trim()).append(");\n");
            else if (inner.startsWith("--")) { /* <%-- JSP comment --%> produces nothing */ }
            else if (inner.startsWith("!"))  java.append("  /* declaration -> class member */\n");
            else                             java.append("  ").append(inner.trim()).append("\n");
            i = close + 2;
        }
        return java.append("}").toString();
    }
    static void text(StringBuilder java, String s) {
        if (s.isEmpty()) return;
        java.append("  out.write(\"").append(s.replace("\"", "\\\"").replace("\n", "\\n")).append("\");\n");
    }

    public static void main(String[] args) {
        String jsp = "<h1>Hi <%= name %></h1>\n"
                   + "<%-- hidden comment --%>"
                   + "<% for (int i = 0; i < 2; i++) { %><li><%= i %></li><% } %>";
        System.out.println(translate(jsp));
    }
}
```

The output *is* the shape of a real `books_jsp.java`, minus the boilerplate (`PageContext`,
`JspWriter out = pageContext.getOut()`, try/catch, `_jspxFactory.releasePageContext`).

## Lifecycle hooks and page directive knobs

```jsp
<%@ page session="false" buffer="16kb" errorPage="/WEB-INF/jsp/error.jsp" isELIgnored="false" %>
<%! public void jspInit()    { /* once, after translation+load */ }
    public void jspDestroy() { /* once, before unload */ } %>
```

* `session="false"` stops the page from creating a session just to populate the `session`
  implicit object.
* `buffer` controls the `JspWriter` buffer — once it overflows, the response is committed and you
  can no longer forward or set headers.
* `autoFlush="false"` throws instead of flushing when the buffer fills.

> **Workbench.** Run `mvn spring-boot:run` in `workbench/spring-lab`, open
> http://localhost:8080/books and time the first load vs a refresh. The gap is translation +
> compilation of `books.jsp`. Then edit the JSP, save, refresh: embedded Tomcat re-translates it.

## Exercise: complete the translator

Extend `translate` to handle the **page import directive** (`<%@ page import="java.util.*" %>`
→ an `import` line *before* the method) and **declarations** (`<%! ... %>` → copied verbatim as a
class member *before* the method). Everything else as above. Output the imports, then
declarations, then the method.

```java exercise id=jsp-translate
import java.util.*;

public class Main {
    static String translate(String jsp) {
        List<String> imports = new ArrayList<>();
        List<String> members = new ArrayList<>();
        StringBuilder body = new StringBuilder();
        int i = 0;
        while (i < jsp.length()) {
            int open = jsp.indexOf("<%", i);
            if (open < 0) { text(body, jsp.substring(i)); break; }
            text(body, jsp.substring(i, open));
            int close = jsp.indexOf("%>", open);
            String inner = jsp.substring(open + 2, close);
            if (inner.startsWith("="))       body.append("  out.print(").append(inner.substring(1).trim()).append(");\n");
            else if (inner.startsWith("--")) { }
            else if (inner.startsWith("@")) {
                // TODO: if it is `@ page import="X"` add "import X;" to imports (ignore other directives)
            }
            else if (inner.startsWith("!")) {
                // TODO: add the trimmed content (without '!') to members
            }
            else body.append("  ").append(inner.trim()).append("\n");
            i = close + 2;
        }
        StringBuilder out = new StringBuilder();
        for (String s : imports) out.append(s).append("\n");
        for (String s : members) out.append(s).append("\n");
        out.append("public void _jspService(req, resp) {\n").append(body).append("}");
        return out.toString();
    }
    static void text(StringBuilder java, String s) {
        if (s.isEmpty()) return;
        java.append("  out.write(\"").append(s.replace("\"", "\\\"").replace("\n", "\\n")).append("\");\n");
    }

    public static void main(String[] args) {
        String jsp = "<%@ page import=\"java.util.List\" %>"
                   + "<%@ page session=\"false\" %>"
                   + "<%! int hits = 0; %>"
                   + "<p>Hits: <%= ++hits %></p>";
        System.out.println(translate(jsp));
    }
}
```

```text expect id=jsp-translate
import java.util.List;
int hits = 0;
public void _jspService(req, resp) {
  out.write("<p>Hits: ");
  out.print(++hits);
  out.write("</p>");
}
```

```java solution id=jsp-translate
import java.util.*;

public class Main {
    static String translate(String jsp) {
        List<String> imports = new ArrayList<>();
        List<String> members = new ArrayList<>();
        StringBuilder body = new StringBuilder();
        int i = 0;
        while (i < jsp.length()) {
            int open = jsp.indexOf("<%", i);
            if (open < 0) { text(body, jsp.substring(i)); break; }
            text(body, jsp.substring(i, open));
            int close = jsp.indexOf("%>", open);
            String inner = jsp.substring(open + 2, close);
            if (inner.startsWith("="))       body.append("  out.print(").append(inner.substring(1).trim()).append(");\n");
            else if (inner.startsWith("--")) { }
            else if (inner.startsWith("@")) {
                String d = inner.substring(1).trim();
                int k = d.indexOf("import=\"");
                if (d.startsWith("page") && k >= 0) {
                    int end = d.indexOf('"', k + 8);
                    imports.add("import " + d.substring(k + 8, end) + ";");
                }
            }
            else if (inner.startsWith("!")) members.add(inner.substring(1).trim());
            else body.append("  ").append(inner.trim()).append("\n");
            i = close + 2;
        }
        StringBuilder out = new StringBuilder();
        for (String s : imports) out.append(s).append("\n");
        for (String s : members) out.append(s).append("\n");
        out.append("public void _jspService(req, resp) {\n").append(body).append("}");
        return out.toString();
    }
    static void text(StringBuilder java, String s) {
        if (s.isEmpty()) return;
        java.append("  out.write(\"").append(s.replace("\"", "\\\"").replace("\n", "\\n")).append("\");\n");
    }

    public static void main(String[] args) {
        String jsp = "<%@ page import=\"java.util.List\" %>"
                   + "<%@ page session=\"false\" %>"
                   + "<%! int hits = 0; %>"
                   + "<p>Hits: <%= ++hits %></p>";
        System.out.println(translate(jsp));
    }
}
```

## Interview check

- **Walk me through the JSP lifecycle.**
  > Translation (JSP → Java source), compilation (→ class), class loading and instantiation, `jspInit()` once, `_jspService()` per request, `jspDestroy()` once. The first three happen on first request unless precompiled.
- **Why is the first request to a JSP slow and how do you avoid it?**
  > Translation and javac compilation happen lazily. Precompile at build time (`jspc` Maven plugin / Ant `JspC`) and register the generated servlets in `web.xml`, or warm the pages up after deploy.
- **Can you override `_jspService`?**
  > No — the translator generates it and the base class's `service()` is final. You can define `jspInit`/`jspDestroy` in a declaration block.
- **What does `<%! int count = 0; %>` compile to, and what is wrong with it?**
  > An instance field of the generated servlet. Since one instance serves all requests concurrently, it is shared mutable state — a race condition.
- **Where is the generated Java for a JSP in Tomcat?**
  > `$CATALINA_BASE/work/Catalina/<host>/<context>/org/apache/jsp/…_jsp.java`. Useful for mapping stack trace line numbers (or use the SMAP/JSR-45 mapping Jasper emits).
