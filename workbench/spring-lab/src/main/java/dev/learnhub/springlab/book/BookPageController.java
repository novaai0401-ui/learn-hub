package dev.learnhub.springlab.book;

import org.springframework.stereotype.Controller;
import org.springframework.ui.Model;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestParam;

/** Classic MVC controller: returns a logical view name that the JSP resolver maps to /WEB-INF/jsp/books.jsp */
@Controller
public class BookPageController {

    private final BookService service;

    public BookPageController(BookService service) {
        this.service = service;
    }

    @GetMapping("/books")
    public String books(@RequestParam(required = false) String highlight, Model model) {
        model.addAttribute("books", service.findAll());
        model.addAttribute("highlight", highlight);
        return "books";
    }
}
