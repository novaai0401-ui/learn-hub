---
title: Custom tags with SimpleTagSupport and tag files
description: Writing your own tag handlers, the TLD, attributes and JspFragment bodies, and the lighter-weight .tag file alternative.
minutes: 13
objectives:
  - Implement a SimpleTagSupport handler with attributes and a body
  - Register it with a TLD or write it as a .tag file
  - Explain the handler lifecycle (new instance per use)
---

## SimpleTagSupport

The JSP 2.0 "simple" tag API replaced the classic `TagSupport` state machine
(`doStartTag`/`EVAL_BODY_INCLUDE`/`doEndTag`). You override one method, `doTag()`:

```java
public class RepeatTag extends SimpleTagSupport {
    private int times;
    public void setTimes(int times) { this.times = times; }   // attribute -> setter (bean rules)

    @Override
    public void doTag() throws JspException, IOException {
        for (int i = 0; i < times; i++) {
            getJspContext().setAttribute("i", i);
            getJspBody().invoke(null);   // render the body to the current JspWriter
        }
    }
}
```

```xml
<!-- /WEB-INF/tags/lh.tld -->
<taglib xmlns="https://jakarta.ee/xml/ns/jakartaee" version="3.0">
  <tlib-version>1.0</tlib-version>
  <short-name>lh</short-name>
  <uri>https://learnhub.dev/tags</uri>
  <tag>
    <name>repeat</name>
    <tag-class>dev.learnhub.tags.RepeatTag</tag-class>
    <body-content>scriptless</body-content>
    <attribute><name>times</name><required>true</required><rtexprvalue>true</rtexprvalue></attribute>
  </tag>
</taglib>
```

```jsp
<%@ taglib prefix="lh" uri="https://learnhub.dev/tags" %>
<lh:repeat times="3">row ${i}<br/></lh:repeat>
```

Lifecycle per use: **new instance** → `setJspContext` → `setParent` → attribute setters →
`setJspBody(fragment)` → `doTag()`. Simple tags are never pooled, so instance fields are safe
(classic tags *were* pooled — a famous source of state-leak bugs). `getJspBody()` is a `JspFragment`:
the body compiled into an object you can invoke zero, one or many times, or into a `StringWriter`
to post-process.

## Tag files: no Java, no TLD

```jsp
<%-- /WEB-INF/tags/card.tag --%>
<%@ tag body-content="scriptless" %>
<%@ attribute name="title" required="true" %>
<div class="card"><h3><c:out value="${title}"/></h3><jsp:doBody/></div>
```

```jsp
<%@ taglib prefix="ui" tagdir="/WEB-INF/tags" %>
<ui:card title="Dune">Classic sci-fi.</ui:card>
```

Jasper compiles the `.tag` file into a `SimpleTagSupport` subclass. Tag files are the JSP answer
to "components" / layouts; use Java handlers when you need logic.

## Modelling a tag handler and fragment

```java run
import java.util.*;

interface JspFragment { void invoke(StringBuilder out, Map<String, Object> ctx); }

abstract class SimpleTag {
    Map<String, Object> ctx; JspFragment body; StringBuilder out;
    abstract void doTag();
}

class RepeatTag extends SimpleTag {
    int times;
    void setTimes(int t) { times = t; }
    void doTag() {
        for (int i = 0; i < times; i++) { ctx.put("i", i); body.invoke(out, ctx); }
    }
}

public class Main {
    public static void main(String[] args) {
        StringBuilder out = new StringBuilder();
        Map<String, Object> page = new HashMap<>();
        // what Jasper generates for <lh:repeat times="3">row ${i}<br/></lh:repeat>
        RepeatTag tag = new RepeatTag();            // new instance per use
        tag.ctx = page; tag.out = out;
        tag.setTimes(3);
        tag.body = (o, c) -> o.append("row ").append(c.get("i")).append("<br/>\n");
        tag.doTag();
        System.out.print(out);
    }
}
```

## Exercise: an uppercase tag that post-processes its body

Implement `UpperTag.doTag()`: invoke the body into a separate buffer (like
`getJspBody().invoke(stringWriter)`), then append the uppercased result wrapped in `<strong>`.

```java exercise id=jsp-custom-tag-body
import java.util.*;

interface JspFragment { void invoke(StringBuilder out, Map<String, Object> ctx); }

class UpperTag {
    Map<String, Object> ctx; JspFragment body; StringBuilder out;
    void doTag() {
        // TODO: render body into a new StringBuilder, then out.append("<strong>" + upper + "</strong>")
    }
}

public class Main {
    public static void main(String[] args) {
        Map<String, Object> ctx = new HashMap<>(Map.of("user", "ann"));
        StringBuilder out = new StringBuilder("Hi ");
        UpperTag t = new UpperTag();
        t.ctx = ctx; t.out = out;
        t.body = (o, c) -> o.append("welcome ").append(c.get("user"));
        t.doTag();
        System.out.println(out);
    }
}
```

```text expect id=jsp-custom-tag-body
Hi <strong>WELCOME ANN</strong>
```

```java solution id=jsp-custom-tag-body
import java.util.*;

interface JspFragment { void invoke(StringBuilder out, Map<String, Object> ctx); }

class UpperTag {
    Map<String, Object> ctx; JspFragment body; StringBuilder out;
    void doTag() {
        StringBuilder buf = new StringBuilder();
        body.invoke(buf, ctx);
        out.append("<strong>").append(buf.toString().toUpperCase()).append("</strong>");
    }
}

public class Main {
    public static void main(String[] args) {
        Map<String, Object> ctx = new HashMap<>(Map.of("user", "ann"));
        StringBuilder out = new StringBuilder("Hi ");
        UpperTag t = new UpperTag();
        t.ctx = ctx; t.out = out;
        t.body = (o, c) -> o.append("welcome ").append(c.get("user"));
        t.doTag();
        System.out.println(out);
    }
}
```

## Interview check

- **SimpleTagSupport vs TagSupport?**
  > Simple tags have one `doTag()` method, a `JspFragment` body and a fresh instance per invocation. Classic tags use `doStartTag/doAfterBody/doEndTag` return codes and may be pooled, so fields leak between uses unless reset in `release()`.
- **What is a JspFragment?**
  > The tag body compiled into an object; `invoke(writer)` renders it — to the page (`null`) or to a buffer for post-processing — any number of times.
- **When a tag file instead of a Java tag?**
  > Markup-heavy reusable fragments (cards, layouts, form rows). No TLD needed — reference via `tagdir`. Use Java handlers for logic.
- **What does `body-content="scriptless"` mean?**
  > The body may contain EL, template text and tags, but no scriptlets. `empty` forbids a body; `tagdependent` passes it raw.
