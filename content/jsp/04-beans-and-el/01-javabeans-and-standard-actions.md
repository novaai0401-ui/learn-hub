---
title: JavaBeans and the standard actions
description: The JavaBean conventions, jsp:useBean / jsp:setProperty / jsp:getProperty, the four scopes and how introspection maps property names to getters and setters.
minutes: 12
objectives:
  - State the JavaBean rules (no-arg constructor, getters/setters, Serializable)
  - Explain jsp:useBean's find-or-create semantics across the four scopes
  - Map a property name to its accessor the way java.beans.Introspector does
---

## Explain it like I'm 10

A JavaBean is just a simple Java class that follows a few naming rules: it has an empty constructor and gets and sets its values through methods named getName and setName. Because the rules are predictable, JSP tags can create beans, fill them from a form, and read their values, without you writing Java code in the page.

Think of a labelled pencil case: every slot has a name tag, "pens", "rulers". Anyone can put things in or take them out just by reading the tags, without knowing how the case was made. The tags are the getters and setters.

Tiny example: a form sends name = "Leo" and age = "9". The tag jsp:setProperty with property="*" finds setName and setAge and calls them, turning "9" into the number 9. Then jsp:getProperty name="age" prints 9. Filling everything automatically can be risky, so you might only allow name and age.

Words to know:
- **JavaBean**: a class with a no-argument constructor and get/set methods for its properties.
- **Property**: a named value reached through a getter and setter, like name through getName.
- **Standard actions**: built-in JSP tags such as jsp:useBean, jsp:setProperty, jsp:getProperty and jsp:forward.
- **Scope**: where a bean lives and how long: page, request, session or application.
- **Introspection**: Java looking at a class to discover its getters and setters by their names.


## The JavaBean conventions

A JavaBean is a plain class that follows naming rules so tools can discover properties
**reflectively**:

* a `public` no-arg constructor;
* properties exposed via `getX()`/`setX(v)` (`isX()` allowed for `boolean`);
* preferably `Serializable` (sessions may be serialized in a cluster).

The property name is derived from the accessor: `getTitle` → `title`, `getURL` → `URL` (two
leading capitals keep their case — `Introspector.decapitalize`), `isActive` → `active`. There is no
field requirement: `${book.title}` calls `getTitle()`, even if no `title` field exists.

```java
public class Book implements Serializable {
    private String title; private int publishedYear; private boolean inStock;
    public Book() {}
    public String getTitle() { return title; }
    public void setTitle(String t) { title = t; }
    public int getPublishedYear() { return publishedYear; }
    public void setPublishedYear(int y) { publishedYear = y; }
    public boolean isInStock() { return inStock; }
    public void setInStock(boolean b) { inStock = b; }
}
```

## The standard actions

```jsp
<jsp:useBean id="book" class="dev.learnhub.Book" scope="request"/>
<jsp:setProperty name="book" property="title" value="Dune"/>
<jsp:setProperty name="book" property="*"/>            <%-- copy ALL matching request params --%>
<jsp:setProperty name="book" property="publishedYear" param="year"/>
<p><jsp:getProperty name="book" property="title"/></p>  <%-- same as ${book.title} --%>
```

`jsp:useBean` is **find-or-create**: look for an attribute named `id` in the given scope; if
absent, instantiate `class` (no-arg constructor!) and store it there. The body of
`<jsp:useBean>…</jsp:useBean>` runs **only when the bean was created**, which is how you give
defaults once. `type` lets you declare an interface type when the bean already exists
(`type="java.util.List"` without `class` throws if nothing is found).

| `scope` | Lives in | Lifetime |
|---|---|---|
| `page` (default) | `pageContext` | this JSP's `_jspService` call |
| `request` | `request` attributes | until the response is sent (survives forward/include) |
| `session` | `HttpSession` | until invalidate/timeout |
| `application` | `ServletContext` | until the app is undeployed |

`property="*"` was the pre-Spring form binding: every request parameter with a matching setter is
converted (String → int/boolean…) and set. It is also a **mass-assignment** vulnerability — a user
can POST `admin=true` if the bean has `setAdmin`. Spring's `@InitBinder`/`setAllowedFields` and
DTOs exist for the same reason.

## useBean and setProperty modelled with reflection

```java run
import java.lang.reflect.*;
import java.util.*;

class Book {
    private String title; private int publishedYear; private boolean inStock;
    public Book() {}
    public String getTitle() { return title; }            public void setTitle(String t) { title = t; }
    public int getPublishedYear() { return publishedYear; } public void setPublishedYear(int y) { publishedYear = y; }
    public boolean isInStock() { return inStock; }        public void setInStock(boolean b) { inStock = b; }
    public String toString() { return title + " (" + publishedYear + ")" + (inStock ? " in stock" : ""); }
}

class Scopes {
    final Map<String, Map<String, Object>> byName = new LinkedHashMap<>();
    Scopes() { for (String s : List.of("page", "request", "session", "application")) byName.put(s, new HashMap<>()); }

    // <jsp:useBean id=.. class=.. scope=..>
    Object useBean(String id, Class<?> clazz, String scope) throws Exception {
        Map<String, Object> m = byName.get(scope);
        Object bean = m.get(id);
        if (bean == null) {
            bean = clazz.getConstructor().newInstance();      // needs the public no-arg constructor
            m.put(id, bean);
            System.out.println("  created " + id + " in " + scope + " scope");
        } else System.out.println("  found existing " + id + " in " + scope + " scope");
        return bean;
    }
}

public class BeanDemo {
    // <jsp:setProperty name=.. property=.. value=..> incl. String -> int/boolean conversion
    static void setProperty(Object bean, String prop, String value) throws Exception {
        String setter = "set" + Character.toUpperCase(prop.charAt(0)) + prop.substring(1);
        for (Method m : bean.getClass().getMethods()) {
            if (!m.getName().equals(setter) || m.getParameterCount() != 1) continue;
            Class<?> t = m.getParameterTypes()[0];
            Object converted = t == int.class ? Integer.valueOf(value) : t == boolean.class ? Boolean.valueOf(value) : value;
            m.invoke(bean, converted);
            return;
        }
        throw new IllegalArgumentException("no property " + prop);
    }

    public static void main(String[] args) throws Exception {
        Scopes scopes = new Scopes();
        Book b = (Book) scopes.useBean("book", Book.class, "request");
        setProperty(b, "title", "Dune");
        setProperty(b, "publishedYear", "1965");
        setProperty(b, "inStock", "true");
        System.out.println(b);

        Book again = (Book) scopes.useBean("book", Book.class, "request");   // second action: finds it
        System.out.println("same instance: " + (b == again));
        scopes.useBean("book", Book.class, "session");                       // different scope: new bean
    }
}
```

## Exercise: property="*" with an allow-list

Implement `populate(bean, params, allowed)`: for every request parameter whose name is in
`allowed` **and** has a matching setter, convert and set it. Return the list of names that were
rejected (not allowed or no setter), in request-parameter order.

```java exercise id=set-property-star
import java.lang.reflect.*;
import java.util.*;

class User {
    private String name; private int age; private boolean admin;
    public User() {}
    public String getName() { return name; }   public void setName(String n) { name = n; }
    public int getAge() { return age; }        public void setAge(int a) { age = a; }
    public boolean isAdmin() { return admin; } public void setAdmin(boolean b) { admin = b; }
    public String toString() { return name + "/" + age + "/admin=" + admin; }
}

public class Main {
    static List<String> populate(Object bean, LinkedHashMap<String, String> params, Set<String> allowed) throws Exception {
        List<String> rejected = new ArrayList<>();
        // TODO: for each param: if not allowed -> rejected; else find setX(one arg); none -> rejected;
        //       else convert (int, boolean, String) and invoke
        return rejected;
    }

    public static void main(String[] args) throws Exception {
        LinkedHashMap<String, String> params = new LinkedHashMap<>();
        params.put("name", "Ann"); params.put("age", "31"); params.put("admin", "true"); params.put("csrf", "abc");
        User u = new User();
        List<String> rejected = populate(u, params, Set.of("name", "age"));
        System.out.println(u);
        System.out.println("rejected: " + rejected);
    }
}
```

```text expect id=set-property-star
Ann/31/admin=false
rejected: [admin, csrf]
```

```java solution id=set-property-star
import java.lang.reflect.*;
import java.util.*;

class User {
    private String name; private int age; private boolean admin;
    public User() {}
    public String getName() { return name; }   public void setName(String n) { name = n; }
    public int getAge() { return age; }        public void setAge(int a) { age = a; }
    public boolean isAdmin() { return admin; } public void setAdmin(boolean b) { admin = b; }
    public String toString() { return name + "/" + age + "/admin=" + admin; }
}

public class Main {
    static List<String> populate(Object bean, LinkedHashMap<String, String> params, Set<String> allowed) throws Exception {
        List<String> rejected = new ArrayList<>();
        for (Map.Entry<String, String> e : params.entrySet()) {
            String prop = e.getKey();
            if (!allowed.contains(prop)) { rejected.add(prop); continue; }
            String setter = "set" + Character.toUpperCase(prop.charAt(0)) + prop.substring(1);
            Method found = null;
            for (Method m : bean.getClass().getMethods())
                if (m.getName().equals(setter) && m.getParameterCount() == 1) found = m;
            if (found == null) { rejected.add(prop); continue; }
            Class<?> t = found.getParameterTypes()[0];
            Object v = t == int.class ? Integer.valueOf(e.getValue()) : t == boolean.class ? Boolean.valueOf(e.getValue()) : e.getValue();
            found.invoke(bean, v);
        }
        return rejected;
    }

    public static void main(String[] args) throws Exception {
        LinkedHashMap<String, String> params = new LinkedHashMap<>();
        params.put("name", "Ann"); params.put("age", "31"); params.put("admin", "true"); params.put("csrf", "abc");
        User u = new User();
        List<String> rejected = populate(u, params, Set.of("name", "age"));
        System.out.println(u);
        System.out.println("rejected: " + rejected);
    }
}
```

## jsp:forward and jsp:param

```jsp
<c:if test="${empty sessionScope.user}">
    <jsp:forward page="/login.jsp">
        <jsp:param name="returnTo" value="${pageContext.request.requestURI}" />
    </jsp:forward>
</c:if>
```

`<jsp:forward>` is `RequestDispatcher.forward()` from inside a JSP: the rest of the current page is
**not executed**, and anything already written to the **uncommitted buffer is discarded**. If the
buffer has already been flushed (output exceeded `buffer`, default 8 KB, with `autoFlush`) the
forward throws `IllegalStateException`. `<jsp:param>` adds request parameters visible to the target
(also usable inside `<jsp:include>`). In Model 2 apps forwards belong in the controller servlet, not
in views.

## Interview check

- **What makes a class a JavaBean?**
  > Public no-arg constructor, properties via `getX`/`setX` (`isX` for boolean), typically `Serializable`. Frameworks (JSP, EL, Spring data binding, Jackson) discover properties by these conventions through reflection, not by fields.
- **What does `jsp:useBean` do if the bean already exists in scope?**
  > Returns it and skips the body. Only when it has to create the instance does the body (usually `jsp:setProperty` defaults) execute.
- **What is the danger of `<jsp:setProperty property="*">`?**
  > Mass assignment: any request parameter matching a setter is applied, including ones the form never showed (`admin`, `balance`). Use DTOs or an allow-list of fields — Spring's `DataBinder.setAllowedFields` solves the same problem.
- **Why does `${book.publishedYear}` work without a `publishedYear` field?**
  > EL resolves properties through `java.beans` introspection, calling `getPublishedYear()`; fields are irrelevant. Conversely a public field without a getter is *not* accessible.
- **`jsp:useBean` with `scope="session"` — what must the class do for a cluster?**
  > Implement `Serializable` (and all its referenced state too) so the container can replicate or passivate the session; otherwise `NotSerializableException` at failover.
