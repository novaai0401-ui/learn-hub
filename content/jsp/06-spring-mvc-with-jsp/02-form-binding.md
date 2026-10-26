---
title: Form binding with the Spring form tags
description: form:form, modelAttribute, data binding and conversion, BindingResult and form:errors, and protecting against mass assignment.
minutes: 13
objectives:
  - Bind a form to a command object with form:form and form:input
  - Explain how WebDataBinder converts and validates parameters
  - Render errors and redisplay submitted values
---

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
`<input id="P" name="P" value="ESCAPED"/>` and, if `error != null`, ` <span class="err">ERROR</span>`.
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
<input id="title" name="title" value="&quot;Dune&quot; &lt;1&gt;"/>
<input id="publishedYear" name="publishedYear" value="19x5"/> <span class="err">must be a number</span>
```

```java solution id=jsp-spring-form-row
public class Main {
    static String esc(String s) {
        return s.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;").replace("\"", "&quot;");
    }
    static String inputRow(String path, String value, String error) {
        String html = "<input id=\"" + path + "\" name=\"" + path + "\" value=\"" + esc(value) + "\"/>";
        if (error != null) html += " <span class=\"err\">" + esc(error) + "</span>";
        return html;
    }
    public static void main(String[] args) {
        System.out.println(inputRow("title", "\"Dune\" <1>", null));
        System.out.println(inputRow("publishedYear", "19x5", "must be a number"));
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
