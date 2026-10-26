package dev.learnhub.labs;

import dev.learnhub.springlab.book.Book;
import dev.learnhub.springlab.book.BookRepository;
import dev.learnhub.springlab.book.BookService;
import org.junit.jupiter.api.Disabled;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.ActiveProfiles;

import java.math.BigDecimal;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

/**
 * LAB 04 - Transactions.
 * In BookService.applyDiscount: reject percent outside 1..90 with IllegalArgumentException
 * AFTER calling repository.repriceByAuthor (yes, deliberately after) and prove the update rolled back.
 * Question to answer in your notes: why does a RuntimeException roll back but a checked exception does not?
 */
@SpringBootTest
@ActiveProfiles("test")
@Disabled("Lab 04")
class Lab04_TransactionRollback {

    @Autowired BookService service;
    @Autowired BookRepository repo;

    @Test
    void invalidDiscountRollsBack() {
        Book b = repo.save(new Book("T", "Tx", 2000, new BigDecimal("100.00")));
        assertThatThrownBy(() -> service.applyDiscount("Tx", 95)).isInstanceOf(IllegalArgumentException.class);
        assertThat(repo.findById(b.getId()).orElseThrow().getPrice()).isEqualByComparingTo("100.00");
    }
}
