# Spring Lab — hands-on workbench

The browser cannot run a Spring container, so the **Spring Boot**, **Hibernate / JPA** and **JSP** tracks
point here for real practice. This is a complete, runnable Spring Boot 3 application with:

* REST API (`/api/books`) built on Spring MVC + Bean Validation
* JPA entities, Spring Data repositories, JPQL, derived queries, transactions (H2 in-memory DB)
* A server-rendered **JSP** page (`/books`) with JSTL
* Actuator (`/actuator/health`), H2 console (`/h2-console`), SQL logging turned on so you can *see* Hibernate work
* `labs/` — graded exercises: each lab is a test class that fails until you implement the TODO

## Prerequisites

* JDK 17 or newer (`java -version`)
* Maven 3.9+ (`mvn -version`)

## Run

```bash
cd workbench/spring-lab
mvn spring-boot:run
```

Then open:

| URL | What |
|---|---|
| http://localhost:8080/books | JSP page listing books |
| http://localhost:8080/api/books | REST JSON |
| http://localhost:8080/h2-console | H2 console (JDBC URL `jdbc:h2:mem:lab`, user `sa`, no password) |
| http://localhost:8080/actuator/health | Actuator |

Watch the console: every SQL statement Hibernate issues is printed. The lessons tell you what to look for.

## Labs

```bash
mvn test                       # runs everything that is enabled
mvn -Dtest=Lab01* test         # one lab
```

Each lab lives in `src/test/java/dev/learnhub/labs/LabNN_*.java`, is annotated `@Disabled("Lab NN")`,
and names the production class to change. Remove `@Disabled`, make it green, move on.
The lessons in the app reference labs by number.

## Project map

```
src/main/java/dev/learnhub/springlab/
  SpringLabApplication.java      @SpringBootApplication entry point
  book/Book.java                 @Entity with validation annotations
  book/BookRepository.java       JpaRepository + derived + @Query methods
  book/BookService.java          @Transactional service layer
  book/BookController.java       @RestController  /api/books
  book/BookPageController.java   @Controller returning the JSP view
  book/BookNotFoundException.java + ApiExceptionHandler.java (@RestControllerAdvice)
  config/DataSeeder.java         CommandLineRunner seeding sample rows
src/main/webapp/WEB-INF/jsp/books.jsp
src/main/resources/application.properties
src/test/java/dev/learnhub/springlab/...   example tests (always on)
src/test/java/dev/learnhub/labs/...        graded labs (@Disabled until you start)
```
