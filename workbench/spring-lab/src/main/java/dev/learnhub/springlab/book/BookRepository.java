package dev.learnhub.springlab.book;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.math.BigDecimal;
import java.util.List;
import java.util.Optional;

public interface BookRepository extends JpaRepository<Book, Long> {

    // Derived query: Spring Data parses the method name into JPQL.
    List<Book> findByAuthorOrderByPublishedYearAsc(String author);

    Optional<Book> findByTitleIgnoreCase(String title);

    Page<Book> findByPublishedYearBetween(int from, int to, Pageable pageable);

    // JPQL: entity + field names, not table + column names.
    @Query("select b from Book b where b.price < :max order by b.price")
    List<Book> findCheaperThan(@Param("max") BigDecimal max);

    // Native SQL when you need DB-specific features.
    @Query(value = "select author, count(*) as n from books group by author order by n desc, author", nativeQuery = true)
    List<Object[]> countByAuthor();

    // Bulk update; requires @Modifying and a transaction.
    @Modifying
    @Query("update Book b set b.price = b.price * :factor where b.author = :author")
    int repriceByAuthor(@Param("author") String author, @Param("factor") BigDecimal factor);

    // Lab 03: implement a projection method `findTitleSummaries()` returning List<BookSummary>
}
