package dev.learnhub.labs;

import org.junit.jupiter.api.Disabled;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * LAB 02 - REST endpoint with a query parameter.
 * In BookController add:  GET /api/books/search?author=X  -> books by that author, oldest first.
 * Hint: the repository already has findByAuthorOrderByPublishedYearAsc; expose it through BookService.
 */
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
@Disabled("Lab 02")
class Lab02_SearchEndpoint {

    @Autowired MockMvc mvc;

    @Test
    void searchByAuthorOrdersByYear() throws Exception {
        mvc.perform(post("/api/books").contentType(MediaType.APPLICATION_JSON)
                .content("{\"title\":\"Later\",\"author\":\"Zed\",\"publishedYear\":2020,\"price\":1}"));
        mvc.perform(post("/api/books").contentType(MediaType.APPLICATION_JSON)
                .content("{\"title\":\"Earlier\",\"author\":\"Zed\",\"publishedYear\":1999,\"price\":1}"));
        mvc.perform(get("/api/books/search").param("author", "Zed"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].title").value("Earlier"))
                .andExpect(jsonPath("$[1].title").value("Later"));
    }
}
