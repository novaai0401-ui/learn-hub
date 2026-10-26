package dev.learnhub.springlab.book;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.util.List;

@Service
@Transactional(readOnly = true)
public class BookService {

    private final BookRepository repository;

    public BookService(BookRepository repository) {   // constructor injection: no @Autowired needed
        this.repository = repository;
    }

    public List<Book> findAll() {
        return repository.findAll();
    }

    public Book get(Long id) {
        return repository.findById(id).orElseThrow(() -> new BookNotFoundException(id));
    }

    @Transactional
    public Book create(Book book) {
        return repository.save(book);
    }

    @Transactional
    public Book updatePrice(Long id, BigDecimal price) {
        Book book = get(id);          // managed entity inside the transaction...
        book.setPrice(price);         // ...so this dirty change is flushed automatically; no save() needed
        return book;
    }

    @Transactional
    public void delete(Long id) {
        if (!repository.existsById(id)) throw new BookNotFoundException(id);
        repository.deleteById(id);
    }

    @Transactional
    public int applyDiscount(String author, int percent) {
        // Lab 04: validate percent (1..90) and throw IllegalArgumentException otherwise,
        // then make sure the transaction rolls back when validation fails.
        BigDecimal factor = BigDecimal.valueOf(100 - percent).movePointLeft(2);
        return repository.repriceByAuthor(author, factor);
    }
}
