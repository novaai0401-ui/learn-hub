package dev.learnhub.labs;

import org.junit.jupiter.api.Disabled;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

/**
 * LAB 06 - JSP MVC.
 * Add GET /books/{id} in BookPageController that puts "book" into the model and returns view "book-detail".
 * Create /WEB-INF/jsp/book-detail.jsp showing title, author, year with JSTL/EL and a link back to /books.
 * MockMvc cannot render JSP (no Jasper), so this test only checks view name and model; verify the HTML
 * manually with mvn spring-boot:run.
 */
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
@Disabled("Lab 06")
class Lab06_JspView {

    @Autowired MockMvc mvc;

    @Test
    void detailPageUsesJspView() throws Exception {
        mvc.perform(get("/books")).andExpect(status().isOk()).andExpect(view().name("books"));
        mvc.perform(get("/books/1")).andExpect(view().name("book-detail")).andExpect(model().attributeExists("book"));
    }
}
