package dev.learnhub.labs;

import dev.learnhub.springlab.book.Book;
import dev.learnhub.springlab.book.BookRepository;
import org.junit.jupiter.api.Disabled;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.orm.ObjectOptimisticLockingFailureException;
import org.springframework.test.context.ActiveProfiles;

import java.math.BigDecimal;

import static org.assertj.core.api.Assertions.assertThatThrownBy;

/**
 * LAB 05 - Optimistic locking with @Version.
 * Nothing to implement: read Book.version, run this test, then explain in your notes what the UPDATE
 * statement looks like (hint: "where id=? and version=?") and why the second save fails.
 * Remove @Disabled to run.
 */
@SpringBootTest
@ActiveProfiles("test")
@Disabled("Lab 05")
class Lab05_OptimisticLocking {

    @Autowired BookRepository repo;

    @Test
    void staleUpdateFails() {
        Book saved = repo.save(new Book("V", "Ver", 2000, new BigDecimal("1")));
        Book copy1 = repo.findById(saved.getId()).orElseThrow();
        Book copy2 = repo.findById(saved.getId()).orElseThrow();
        copy1.setPrice(new BigDecimal("2"));
        repo.saveAndFlush(copy1);
        copy2.setPrice(new BigDecimal("3"));
        assertThatThrownBy(() -> repo.saveAndFlush(copy2)).isInstanceOf(ObjectOptimisticLockingFailureException.class);
    }
}
