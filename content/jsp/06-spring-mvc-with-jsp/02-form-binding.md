---
title: Form binding with the Spring form tags
description: form:form, modelAttribute, data binding and conversion, BindingResult and form:errors, and protecting against mass assignment.
minutes: 13
objectives:
  - Bind a form to a command object with form:form and form:input
  - Explain how WebDataBinder converts and validates parameters
  - Render errors and redisplay submitted values
---

## Explain it like I'm 10

Web forms send everything as text. Spring can take that text and fill a Java object for you, turning "9" into a number and checking it. If something is wrong, it collects the problems so the page can show "Age must be a number" next to the right box. Spring's form tags make the HTML form and the object match up.

Think of a teacher copying answers from a paper quiz into a grade book. They check each answer fits the column, and if one does not, they put a sticky note next to it instead of guessing. They also only copy the questions that are on the quiz, so nobody can sneak in "give me an A" as an extra line.

Tiny example: the form sends name = "Zara" and age = "ten". Name copies fine; age fails to become a number, so an error is recorded and the form is shown again with "Zara" still filled in. If someone also sends admin = true, an allow-list ignores it.

Words to know:
- **Data binding**: copying request parameters into an object's fields, converting types as needed.
- **form:form / modelAttribute**: Spring's form tag and the name of the object it is tied to.
- **BindingResult**: the object that holds binding and validation errors.
- **form:errors**: a tag that prints those errors beside the right field.
- **Mass assignment**: an attack that sets fields the form never meant to expose.
- **Validation**: checking values follow rules, like "not blank" or "at least 1".


## The Spring form tag library

```jsp
<%@ taglib prefix="form" uri="http://www.springframework.org/tags/form" %>
<form:form method="post" action="/books" modelAttribute="book">
  <form:input path="title"/>          <form:errors path="title" cssClass="err"/>
  <form:input path="publishedYear"/>  <form:errors path="publishedYear" cssClass="err"/>
  <button>Save</button>
</form:form>
```

```java
@GetMapping("/books/new")
String form(Model model) { model.addAttribute("book", new BookForm()); return "book-form"; }

@PostMapping("/books")
String save(@Valid @ModelAttribute("book") BookForm form, BindingResult result) {
    if (result.hasErrors()) return "book-form";   // re-render with values + errors
    service.create(form);
    return "redirect:/books";                     // Post/Redirect/Get
}
```

What `form:` tags add over plain HTML: `path` → `name`, `id` and the **current value** from the
model object (so a failed submit redisplays input), HTML-escaped values, errors from `BindingResult`,
and — with Spring Security — `form:form` automatically emits the hidden **CSRF token** input.

`WebDataBinder` does what `jsp:setProperty property="*"` did, safely: for each parameter matching a
property it converts the String (`ConversionService`), records a type-mismatch error instead of
throwing, then Bean Validation runs. `BindingResult` must come **immediately after** the bound
parameter, otherwise Spring throws `BindException` (400).

Mass assignment: bind to a dedicated form DTO, or restrict with
`@InitBinder void init(WebDataBinder b) { b.setAllowedFields("title", "publishedYear"); }`.

## Modelling the binder

```java run
import java.util.*;

class BookForm {
    String title; Integer publishedYear; boolean admin;
    public String toString() { return "BookForm[title=" + title + ", year=" + publishedYear + ", admin=" + admin + "]"; }
}

public class Main {
    public static void main(String[] args) {
        Map<String, String> params = new LinkedHashMap<>();
        params.put("title", "");
        params.put("publishedYear", "19x5");
        params.put("admin", "true");                 // attacker-added
        Set<String> allowed = Set.of("title", "publishedYear");

        BookForm form = new BookForm();
        Map<String, String> errors = new LinkedHashMap<>();
        for (var p : params.entrySet()) {
            if (!allowed.contains(p.getKey())) { System.out.println("ignored disallowed field " + p.getKey()); continue; }
            switch (p.getKey()) {
                case "title" -> form.title = p.getValue();
                case "publishedYear" -> {
                    try { form.publishedYear = Integer.valueOf(p.getValue()); }
                    catch (NumberFormatException e) { errors.put("publishedYear", "typeMismatch"); }
                }
            }
        }
        if (form.title == null || form.title.isBlank()) errors.put("title", "NotBlank");
        System.out.println(form);
        System.out.println("errors=" + errors);
        System.out.println(errors.isEmpty() ? "redirect:/books" : "book-form");
    }
}
```

## Exercise: render a form row

Implement `inputRow(path, value, error)` emitting what `form:input` + `form:errors` render:
`<input id="P" name="P" type="text" value="ESCAPED"/>` and, if `error != null`,
` <span id="P.errors" class="err">ERROR</span>` (that is `form:errors path="P" cssClass="err"`).
Spring's `InputTag` always writes `type="text"` unless you set another type, and `ErrorsTag` gives the
span the id `<path>.errors`.
Escape `<`, `>`, `"` and `&`.

```java exercise id=jsp-spring-form-row
public class Main {
    static String esc(String s) {
        return s.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;").replace("\"", "&quot;");
    }
    static String inputRow(String path, String value, String error) {
        // TODO
        return "";
    }
    public static void main(String[] args) {
        System.out.println(inputRow("title", "\"Dune\" <1>", null));
        System.out.println(inputRow("publishedYear", "19x5", "must be a number"));
    }
}
```

```text expect id=jsp-spring-form-row
<input id="title" name="title" type="text" value="&quot;Dune&quot; &lt;1&gt;"/>
<input id="publishedYear" name="publishedYear" type="text" value="19x5"/> <span id="publishedYear.errors" class="err">must be a number</span>
```

```java solution id=jsp-spring-form-row
public class Main {
    static String esc(String s) {
        return s.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;").replace("\"", "&quot;");
    }
    static String inputRow(String path, String value, String error) {
        String html = "<input id=\"" + path + "\" name=\"" + path + "\" type=\"text\" value=\"" + esc(value) + "\"/>";
        if (error != null) html += " <span id=\"" + path + ".errors\" class=\"err\">" + esc(error) + "</span>";
        return html;
    }
    public static void main(String[] args) {
        System.out.println(inputRow("title", "\"Dune\" <1>", null));
        System.out.println(inputRow("publishedYear", "19x5", "must be a number"));
    }
}
```

## Exercise: a CRUD controller with POST-redirect-GET

Put the pieces together: a controller behind `books.jsp` that lists, creates, updates and deletes,
with every successful POST answered by `redirect:/books` and a one-time flash message (what
`RedirectAttributes.addFlashAttribute` stores in the session). `render` is what `books.jsp` does
with `c:if`, `c:forEach` and `c:out`, and `show` plays the browser following the redirect.

Implement the four controller methods:

* `list` puts `books` (all books, by id) and `message` (the flash message, **removed** from the
  session so a refresh does not show it again) into the model and returns `books`.
* `create` with a blank title puts `error` = `title required` into the model and returns `book-form`
  (redisplay, no redirect). Otherwise it saves the book with the next id, flashes `Created <title>`
  and redirects.
* `update` and `delete` return `404` for an unknown id. Otherwise they flash `Updated <id>` or
  `Deleted <id>` and redirect.

Notice that the flash message is escaped as well. A message that echoes user input is an XSS hole
too.

```java exercise id=jsp-crud-prg
import java.util.*;

record Book(int id, String title) {}

/** Models one browser session: the flash map lives in the session for exactly one redirect. */
class Session { final Map<String, String> flash = new HashMap<>(); }

class BookController {
    private final Map<Integer, Book> books = new TreeMap<>();
    private int nextId = 1;

    /** GET /books: put "books" and the consumed flash message into the model, return view "books". */
    String list(Map<String, Object> model, Session s) {
        // TODO
        model.put("books", new ArrayList<Book>());
        return "books";
    }
    /** POST /books: blank title redisplays the form with 400; else save, flash, redirect. */
    String create(String title, Map<String, Object> model, Session s) {
        // TODO
        return "book-form";
    }
    /** POST /books/{id}: unknown id is 404, else update, flash, redirect. */
    String update(int id, String title, Session s) {
        // TODO
        return "404";
    }
    /** POST /books/{id}/delete */
    String delete(int id, Session s) {
        // TODO
        return "404";
    }
}

public class Main {
    static String esc(String s) {
        return s.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;").replace("\"", "&#034;").replace("'", "&#039;");
    }

    /** What books.jsp renders: c:if on message, then c:forEach over books with c:out on the title. */
    @SuppressWarnings("unchecked")
    static String render(Map<String, Object> model) {
        StringBuilder html = new StringBuilder();
        if (model.get("message") != null) html.append("[").append(esc((String) model.get("message"))).append("] ");
        List<Book> books = (List<Book>) model.get("books");
        if (books.isEmpty()) html.append("no books");
        for (Book b : books) html.append("<li>").append(b.id()).append(" ").append(esc(b.title())).append("</li>");
        return html.toString();
    }

    /** The browser: a redirect view triggers a follow-up GET /books. */
    static void show(String label, String view, BookController c, Session s) {
        if (view.startsWith("redirect:")) {
            Map<String, Object> model = new HashMap<>();
            c.list(model, s);
            System.out.println(label + " -> 302 " + view.substring(9) + " -> " + render(model));
        } else System.out.println(label + " -> " + view);
    }

    public static void main(String[] args) {
        BookController c = new BookController();
        Session s = new Session();
        Map<String, Object> m = new HashMap<>();
        c.list(m, s);
        System.out.println("GET /books -> " + render(m));
        show("POST /books Dune", c.create("Dune", new HashMap<>(), s), c, s);
        show("POST /books <i>Emma</i>", c.create("<i>Emma</i>", new HashMap<>(), s), c, s);
        Map<String, Object> formModel = new HashMap<>();
        show("POST /books blank", c.create(" ", formModel, s), c, s);
        System.out.println("  form error: " + formModel.get("error"));
        show("POST /books/2 Emma", c.update(2, "Emma", s), c, s);
        show("POST /books/9 X", c.update(9, "X", s), c, s);
        show("POST /books/1/delete", c.delete(1, s), c, s);
        m = new HashMap<>();
        c.list(m, s);
        System.out.println("F5 on /books -> " + render(m));
    }
}
```

```text expect id=jsp-crud-prg
GET /books -> no books
POST /books Dune -> 302 /books -> [Created Dune] <li>1 Dune</li>
POST /books <i>Emma</i> -> 302 /books -> [Created &lt;i&gt;Emma&lt;/i&gt;] <li>1 Dune</li><li>2 &lt;i&gt;Emma&lt;/i&gt;</li>
POST /books blank -> book-form
  form error: title required
POST /books/2 Emma -> 302 /books -> [Updated 2] <li>1 Dune</li><li>2 Emma</li>
POST /books/9 X -> 404
POST /books/1/delete -> 302 /books -> [Deleted 1] <li>2 Emma</li>
F5 on /books -> <li>2 Emma</li>
```

```java solution id=jsp-crud-prg
import java.util.*;

record Book(int id, String title) {}

/** Models one browser session: the flash map lives in the session for exactly one redirect. */
class Session { final Map<String, String> flash = new HashMap<>(); }

class BookController {
    private final Map<Integer, Book> books = new TreeMap<>();
    private int nextId = 1;

    /** GET /books: put "books" and the consumed flash message into the model, return view "books". */
    String list(Map<String, Object> model, Session s) {
        model.put("books", new ArrayList<>(books.values()));
        model.put("message", s.flash.remove("message"));
        return "books";
    }
    /** POST /books: blank title redisplays the form with 400; else save, flash, redirect. */
    String create(String title, Map<String, Object> model, Session s) {
        if (title == null || title.isBlank()) { model.put("error", "title required"); return "book-form"; }
        Book b = new Book(nextId++, title);
        books.put(b.id(), b);
        s.flash.put("message", "Created " + b.title());
        return "redirect:/books";
    }
    /** POST /books/{id}: unknown id is 404, else update, flash, redirect. */
    String update(int id, String title, Session s) {
        if (!books.containsKey(id)) return "404";
        books.put(id, new Book(id, title));
        s.flash.put("message", "Updated " + id);
        return "redirect:/books";
    }
    /** POST /books/{id}/delete */
    String delete(int id, Session s) {
        if (books.remove(id) == null) return "404";
        s.flash.put("message", "Deleted " + id);
        return "redirect:/books";
    }
}

public class Main {
    static String esc(String s) {
        return s.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;").replace("\"", "&#034;").replace("'", "&#039;");
    }

    /** What books.jsp renders: c:if on message, then c:forEach over books with c:out on the title. */
    @SuppressWarnings("unchecked")
    static String render(Map<String, Object> model) {
        StringBuilder html = new StringBuilder();
        if (model.get("message") != null) html.append("[").append(esc((String) model.get("message"))).append("] ");
        List<Book> books = (List<Book>) model.get("books");
        if (books.isEmpty()) html.append("no books");
        for (Book b : books) html.append("<li>").append(b.id()).append(" ").append(esc(b.title())).append("</li>");
        return html.toString();
    }

    /** The browser: a redirect view triggers a follow-up GET /books. */
    static void show(String label, String view, BookController c, Session s) {
        if (view.startsWith("redirect:")) {
            Map<String, Object> model = new HashMap<>();
            c.list(model, s);
            System.out.println(label + " -> 302 " + view.substring(9) + " -> " + render(model));
        } else System.out.println(label + " -> " + view);
    }

    public static void main(String[] args) {
        BookController c = new BookController();
        Session s = new Session();
        Map<String, Object> m = new HashMap<>();
        c.list(m, s);
        System.out.println("GET /books -> " + render(m));
        show("POST /books Dune", c.create("Dune", new HashMap<>(), s), c, s);
        show("POST /books <i>Emma</i>", c.create("<i>Emma</i>", new HashMap<>(), s), c, s);
        Map<String, Object> formModel = new HashMap<>();
        show("POST /books blank", c.create(" ", formModel, s), c, s);
        System.out.println("  form error: " + formModel.get("error"));
        show("POST /books/2 Emma", c.update(2, "Emma", s), c, s);
        show("POST /books/9 X", c.update(9, "X", s), c, s);
        show("POST /books/1/delete", c.delete(1, s), c, s);
        m = new HashMap<>();
        c.list(m, s);
        System.out.println("F5 on /books -> " + render(m));
    }
}
```

## Interview check

- **Why must `BindingResult` directly follow the `@ModelAttribute` parameter?**
  > Spring associates it positionally; without it binding/validation errors throw `BindException`/`MethodArgumentNotValidException` instead of letting you re-render the form.
- **What happens to `publishedYear=abc`?**
  > The binder records a `typeMismatch` field error, leaves the field null, and the form is redisplayed with the raw value.
- **How do you prevent mass assignment?**
  > Bind to a DTO with only editable fields, or `setAllowedFields`/`setDisallowedFields` in `@InitBinder`. Never bind directly to an entity with `role`/`admin` setters.
- **Why redirect after a successful POST?**
  > PRG: browser refresh repeats a GET instead of re-submitting the form.
