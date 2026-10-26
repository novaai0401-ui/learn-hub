package dev.learnhub.labs;

import dev.learnhub.springlab.book.Book;
import dev.learnhub.springlab.book.BookRepository;
import dev.learnhub.springlab.book.BookSummary;
import org.junit.jupiter.api.Disabled;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.orm.jpa.DataJpaTest;
import org.springframework.test.context.ActiveProfiles;

import java.math.BigDecimal;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * LAB 03 - Projections.
 * Add to BookRepository:  List<BookSummary> findTitleSummaries();
 * using @Query("select b.title as title, b.author as author from Book b order by b.title").
 * Watch the generated SQL: only two columns are selected.
 */
@DataJpaTest
@ActiveProfiles("test")
@Disabled("Lab 03")
class Lab03_Projection {

    @Autowired BookRepository repo;

    @Test
    void projectionSelectsOnlyTwoColumns() throws Exception {
        repo.save(new Book("Zebra", "Q", 2000, new BigDecimal("1")));
        repo.save(new Book("Apple", "R", 2000, new BigDecimal("1")));
        @SuppressWarnings("unchecked")
        List<BookSummary> rows = (List<BookSummary>) repo.getClass().getMethod("findTitleSummaries").invoke(repo);
        assertThat(rows).extracting(BookSummary::getTitle).containsExactly("Apple", "Zebra");
    }
}
