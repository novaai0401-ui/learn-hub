package dev.learnhub.springlab;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.boot.web.servlet.support.SpringBootServletInitializer;

/**
 * Entry point. Extending SpringBootServletInitializer lets the same app deploy as a WAR
 * to an external Tomcat, which JSP projects traditionally do.
 */
@SpringBootApplication
public class SpringLabApplication extends SpringBootServletInitializer {
    public static void main(String[] args) {
        SpringApplication.run(SpringLabApplication.class, args);
    }
}
