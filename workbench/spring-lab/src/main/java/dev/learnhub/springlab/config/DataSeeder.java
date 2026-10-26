package dev.learnhub.springlab.config;

import dev.learnhub.springlab.book.Book;
import dev.learnhub.springlab.book.BookRepository;
import org.springframework.boot.CommandLineRunner;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.Profile;

import java.math.BigDecimal;
import java.util.List;

@Configuration
public class DataSeeder {

    @Bean
    @Profile("!test")
    CommandLineRunner seed(BookRepository repo) {
        return args -> repo.saveAll(List.of(
                new Book("Effective Java", "Joshua Bloch", 2018, new BigDecimal("45.00")),
                new Book("Java Concurrency in Practice", "Brian Goetz", 2006, new BigDecimal("39.99")),
                new Book("Spring in Action", "Craig Walls", 2022, new BigDecimal("49.99")),
                new Book("Java Persistence with Hibernate", "Christian Bauer", 2015, new BigDecimal("59.99")),
                new Book("Clean Code", "Robert C. Martin", 2008, new BigDecimal("33.50"))
        ));
    }
}
