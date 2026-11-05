---
title: Custom tags with SimpleTagSupport and tag files
description: Writing your own tag handlers, the TLD, attributes and JspFragment bodies, and the lighter-weight .tag file alternative.
minutes: 13
objectives:
  - Implement a SimpleTagSupport handler with attributes and a body
  - Register it with a TLD or write it as a .tag file
  - Explain the handler lifecycle (new instance per use)
---

## Explain it like I'm 10

Sometimes the ready-made tags are not enough and you want your own, like <my:greeting name="Sam"/>. You can write a small Java class that does the work, plus a description file listing the tag's name and allowed settings. Or, more simply, you can write a tag file, which is a little JSP snippet that becomes a tag with no Java at all.

Think of making your own custom stamp. One way is ordering it from a stamp maker with a form describing it (Java class plus description file). The easy way is carving it yourself out of a potato (a tag file): quick, good enough for many jobs.

Tiny example: <my:upper>hello world</my:upper> runs the inside text, gets "hello world", and prints "HELLO WORLD". If you write <lh:repeat> but leave out its required times setting, the translator refuses to build the page, so the first visit gets an error instead of the page, before any of your tag code runs.

Words to know:
- **Custom tag**: a tag you define yourself for use in JSP pages.
- **SimpleTagSupport**: the base Java class you extend to write a tag handler.
- **Tag handler**: the class whose doTag method runs when the tag is used.
- **TLD**: tag library descriptor, an XML file listing tags, their classes and attributes.
- **JspFragment**: the tag's body, held so the handler can run it zero, one or many times.
- **Tag file**: a .tag file written like JSP that works as a tag without Java or a TLD.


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

## Exercise: what the TLD makes Jasper reject

The TLD is not documentation: Jasper reads it at **translation time** and refuses to compile a
page that breaks it. The page then fails with a `JasperException` on its first request, before any
handler code runs. Implement `validate` for one tag use, checking in this order and returning the
first problem (the messages are modelled on Jasper's):

1. tag not in the TLD: `No tag [NAME] defined in tag library imported with prefix [lh]`;
2. for each given attribute, in order: not declared gives `Attribute [A] invalid for tag [NAME] according to TLD`;
   declared with `rtexprvalue` false but the value contains `${` gives
   `According to TLD or attribute directive in tag file, attribute [A] does not accept any expressions`;
3. a `required` attribute missing:
   `According to TLD or attribute directive in tag file, attribute [A] is mandatory for tag [NAME]`;
4. a body on a tag whose `body-content` is `empty`: `According to TLD, tag [lh:NAME] must be empty, but is not`;
5. otherwise `ok -> new <SimpleClassName>()`, since a simple tag gets a fresh handler instance per use.

```java exercise id=jsp-tld-validate
import java.util.*;

/** One <attribute> of a TLD <tag>: name, required, rtexprvalue. */
record AttrDef(String name, boolean required, boolean rtexprvalue) {}

/** One <tag>: name, tag-class, body-content, attributes. */
record TagDef(String name, String tagClass, String bodyContent, List<AttrDef> attrs) {}

public class Main {
    // /WEB-INF/tags/lh.tld, parsed
    static final Map<String, TagDef> TLD = Map.of(
        "repeat", new TagDef("repeat", "dev.learnhub.tags.RepeatTag", "scriptless",
            List.of(new AttrDef("times", true, true))),
        "price", new TagDef("price", "dev.learnhub.tags.PriceTag", "empty",
            List.of(new AttrDef("value", true, true), new AttrDef("currency", false, false))));

    /** What Jasper checks at translation time for <lh:NAME attr="..."> (body = has a body). */
    static String validate(String tag, LinkedHashMap<String, String> attrs, boolean body) {
        TagDef def = TLD.get(tag);
        // TODO: the five checks, in order
        return "ok";
    }

    static LinkedHashMap<String, String> attrs(String... kv) {
        LinkedHashMap<String, String> m = new LinkedHashMap<>();
        for (int i = 0; i < kv.length; i += 2) m.put(kv[i], kv[i + 1]);
        return m;
    }

    public static void main(String[] args) {
        System.out.println(validate("repeat", attrs("times", "${n}"), true));
        System.out.println(validate("repeat", attrs(), true));
        System.out.println(validate("repeat", attrs("times", "3", "step", "2"), true));
        System.out.println(validate("price", attrs("value", "${b.price}", "currency", "${cur}"), false));
        System.out.println(validate("price", attrs("value", "${b.price}", "currency", "EUR"), true));
        System.out.println(validate("price", attrs("value", "${b.price}", "currency", "EUR"), false));
        System.out.println(validate("badge", attrs(), false));
    }
}
```

```text expect id=jsp-tld-validate
ok -> new RepeatTag()
According to TLD or attribute directive in tag file, attribute [times] is mandatory for tag [repeat]
Attribute [step] invalid for tag [repeat] according to TLD
According to TLD or attribute directive in tag file, attribute [currency] does not accept any expressions
According to TLD, tag [lh:price] must be empty, but is not
ok -> new PriceTag()
No tag [badge] defined in tag library imported with prefix [lh]
```

```java solution id=jsp-tld-validate
import java.util.*;

/** One <attribute> of a TLD <tag>: name, required, rtexprvalue. */
record AttrDef(String name, boolean required, boolean rtexprvalue) {}

/** One <tag>: name, tag-class, body-content, attributes. */
record TagDef(String name, String tagClass, String bodyContent, List<AttrDef> attrs) {}

public class Main {
    // /WEB-INF/tags/lh.tld, parsed
    static final Map<String, TagDef> TLD = Map.of(
        "repeat", new TagDef("repeat", "dev.learnhub.tags.RepeatTag", "scriptless",
            List.of(new AttrDef("times", true, true))),
        "price", new TagDef("price", "dev.learnhub.tags.PriceTag", "empty",
            List.of(new AttrDef("value", true, true), new AttrDef("currency", false, false))));

    /** What Jasper checks at translation time for <lh:NAME attr="..."> (body = has a body). */
    static String validate(String tag, LinkedHashMap<String, String> attrs, boolean body) {
        TagDef def = TLD.get(tag);
        if (def == null) return "No tag [" + tag + "] defined in tag library imported with prefix [lh]";
        for (String given : attrs.keySet()) {
            Optional<AttrDef> a = def.attrs().stream().filter(x -> x.name().equals(given)).findFirst();
            if (a.isEmpty()) return "Attribute [" + given + "] invalid for tag [" + tag + "] according to TLD";
            if (!a.get().rtexprvalue() && attrs.get(given).contains("${"))
                return "According to TLD or attribute directive in tag file, attribute [" + given + "] does not accept any expressions";
        }
        for (AttrDef a : def.attrs())
            if (a.required() && !attrs.containsKey(a.name()))
                return "According to TLD or attribute directive in tag file, attribute [" + a.name() + "] is mandatory for tag [" + tag + "]";
        if (body && def.bodyContent().equals("empty"))
            return "According to TLD, tag [lh:" + tag + "] must be empty, but is not";
        return "ok -> new " + def.tagClass().substring(def.tagClass().lastIndexOf('.') + 1) + "()";
    }

    static LinkedHashMap<String, String> attrs(String... kv) {
        LinkedHashMap<String, String> m = new LinkedHashMap<>();
        for (int i = 0; i < kv.length; i += 2) m.put(kv[i], kv[i + 1]);
        return m;
    }

    public static void main(String[] args) {
        System.out.println(validate("repeat", attrs("times", "${n}"), true));
        System.out.println(validate("repeat", attrs(), true));
        System.out.println(validate("repeat", attrs("times", "3", "step", "2"), true));
        System.out.println(validate("price", attrs("value", "${b.price}", "currency", "${cur}"), false));
        System.out.println(validate("price", attrs("value", "${b.price}", "currency", "EUR"), true));
        System.out.println(validate("price", attrs("value", "${b.price}", "currency", "EUR"), false));
        System.out.println(validate("badge", attrs(), false));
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
