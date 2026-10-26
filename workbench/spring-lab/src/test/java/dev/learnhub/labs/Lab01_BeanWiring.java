package dev.learnhub.labs;

import org.junit.jupiter.api.Disabled;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.ApplicationContext;
import org.springframework.test.context.ActiveProfiles;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * LAB 01 - Beans and dependency injection.
 * Create package dev.learnhub.springlab.greeting with:
 *   - interface Greeter { String greet(String name); }
 *   - @Component("politeGreeter")  -> "Good day, {name}."
 *   - @Component("casualGreeter") @Primary -> "Hey {name}!"
 *   - @Service GreetingService(Greeter greeter) that delegates to the injected (primary) greeter
 * Then remove @Disabled.
 */
@SpringBootTest
@ActiveProfiles("test")
@Disabled("Lab 01")
class Lab01_BeanWiring {

    @Autowired ApplicationContext ctx;

    @Test
    void primaryGreeterIsInjected() throws Exception {
        Object service = ctx.getBean("greetingService");
        String result = (String) service.getClass().getMethod("greet", String.class).invoke(service, "Ada");
        assertThat(result).isEqualTo("Hey Ada!");
        assertThat(ctx.getBeanNamesForType(Class.forName("dev.learnhub.springlab.greeting.Greeter"))).hasSize(2);
    }
}
