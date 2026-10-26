package dev.learnhub.springlab.book;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.orm.jpa.DataJpaTest;
import org.springframework.test.context.ActiveProfiles;

import java.math.BigDecimal;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;

@DataJpaTest
@ActiveProfiles("test")
class BookRepositoryTest {

    @Autowired BookRepository repo;

    @Test
    void derivedQueryOrdersByYear() {
        repo.save(new Book("B", "Ann", 2010, new BigDecimal("10")));
        repo.save(new Book("A", "Ann", 2001, new BigDecimal("12")));
        List<Book> books = repo.findByAuthorOrderByPublishedYearAsc("Ann");
        assertThat(books).extracting(Book::getTitle).containsExactly("A", "B");
    }

    @Test
    void jpqlFindsCheaperBooks() {
        repo.save(new Book("Cheap", "X", 2000, new BigDecimal("5")));
        repo.save(new Book("Pricey", "X", 2000, new BigDecimal("50")));
        assertThat(repo.findCheaperThan(new BigDecimal("10"))).extracting(Book::getTitle).containsExactly("Cheap");
    }
}
