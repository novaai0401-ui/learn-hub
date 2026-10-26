import Link from "next/link";
import { notFound } from "next/navigation";
import type { RuntimeId } from "@/lib/types";
import { ALL_RUNTIMES, RUNTIME_LABELS } from "@/runners/registry";
import Playground, { type Variant } from "@/components/Playground";

export function generateStaticParams() {
  return ALL_RUNTIMES.map((runtime) => ({ runtime }));
}

const HIBERNATE = `import jakarta.persistence.*;
import org.hibernate.SessionFactory;
import org.hibernate.cfg.Configuration;

@Entity
class Book {
    @Id @GeneratedValue Long id;
    String title;
    Book() {}
    Book(String title) { this.title = title; }
}

public class Main {
    public static void main(String[] args) {
        SessionFactory sf = new Configuration()
            .setProperty("hibernate.connection.url", "jdbc:h2:mem:sandbox")
            .setProperty("hibernate.hbm2ddl.auto", "create-drop")
            .setProperty("hibernate.show_sql", "true")
            .addAnnotatedClass(Book.class)
            .buildSessionFactory();
        sf.inTransaction(s -> { s.persist(new Book("Clean Code")); s.persist(new Book("Refactoring")); });
        sf.inSession(s -> s.createSelectionQuery("from Book order by title", Book.class)
            .getResultList().forEach(b -> System.out.println(b.id + " " + b.title)));
        sf.close();
    }
}
`;

const SPRING = `package sandbox; // Spring Boot needs a package to scan

import org.springframework.boot.CommandLineRunner;
import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.context.annotation.Bean;
import org.springframework.stereotype.Service;

@Service
class Greeter {
    String greet(String name) { return "Hello, " + name + " from a Spring bean"; }
}

@SpringBootApplication
public class Main {
    public static void main(String[] args) {
        SpringApplication app = new SpringApplication(Main.class);
        app.setWebApplicationType(org.springframework.boot.WebApplicationType.NONE); // no web server in the sandbox
        app.run(args).close();
    }

    @Bean
    CommandLineRunner demo(Greeter greeter) {
        return args -> System.out.println(greeter.greet("LearnHub"));
    }
}
`;

const GRADLE = `// gradle: hello dependencies --configuration runtimeClasspath
plugins {
    java
}

repositories {
    mavenCentral()
}

dependencies {
    implementation("com.google.guava:guava:33.3.1-jre")
}

tasks.register("hello") {
    doLast { println("Hello from Gradle " + gradle.gradleVersion) }
}
`;

const POWERSHELL = `Write-Output "Hello from PowerShell $($PSVersionTable.PSVersion)"
Get-ChildItem Env: | Where-Object Name -like "JAVA*" | Select-Object Name, Value
`;

const REACT = `import { useState } from "react";

export default function Counter() {
  const [count, setCount] = useState(0);
  return (
    <div style={{ fontFamily: "system-ui" }}>
      <h2>Count: {count}</h2>
      <button onClick={() => setCount((c) => c + 1)}>+1</button>{" "}
      <button onClick={() => setCount(0)}>Reset</button>
    </div>
  );
}
`;

const VARIANTS: Record<RuntimeId, Variant[]> = {
  python: [
    { label: "Python", lang: "python", code: 'print("Hello from Python")\n' },
    { label: "NumPy + pandas", lang: "python", code: 'import numpy as np\nimport pandas as pd\n\ndf = pd.DataFrame({"team": ["a", "b", "a", "b"], "score": np.array([3, 5, 4, 1])})\nprint(df.groupby("team")["score"].agg(["sum", "mean"]))\n' },
  ],
  javascript: [{ label: "JavaScript", lang: "js", code: 'console.log("Hello from JavaScript");\n' }],
  typescript: [{ label: "TypeScript", lang: "ts", code: 'const greet = (name: string): string => `Hello, ${name}`;\nconsole.log(greet("TypeScript"));\n' }],
  java: [
    { label: "Java", lang: "java", code: 'public class Main {\n    public static void main(String[] args) {\n        System.out.println("Hello from Java");\n    }\n}\n' },
    { label: "Hibernate + H2", lang: "java", code: HIBERNATE },
    { label: "Spring Boot", lang: "java", code: SPRING },
  ],
  sqlite: [{ label: "SQLite", lang: "sql", code: "CREATE TABLE t (id INTEGER PRIMARY KEY, name TEXT);\nINSERT INTO t (name) VALUES ('alpha'), ('beta');\nSELECT * FROM t;\n" }],
  mysql: [{ label: "MySQL", lang: "sql", code: "CREATE TABLE t (id INTEGER PRIMARY KEY, name TEXT);\nINSERT INTO t (name) VALUES ('alpha'), ('beta');\nSELECT * FROM t;\n" }],
  postgres: [{ label: "PostgreSQL", lang: "sql", code: "CREATE TABLE t (id serial PRIMARY KEY, name text);\nINSERT INTO t (name) VALUES ('alpha'), ('beta');\nSELECT * FROM t;\n" }],
  mongo: [{ label: "MongoDB", lang: "mongo", code: 'db.users.insertMany([{ name: "Ada", age: 36 }, { name: "Linus", age: 54 }]);\ndb.users.find({ age: { $gt: 40 } });\n' }],
  redis: [{ label: "Redis", lang: "redis", code: "SET greeting hello\nGET greeting\nINCR visits\nINCR visits\n" }],
  preview: [
    { label: "React (TSX)", lang: "tsx", code: REACT },
    { label: "HTML", lang: "html", code: '<h1>Hello</h1>\n<p>Edit this <strong>HTML</strong> and press Run.</p>\n<button onclick="this.textContent = \'Clicked!\'">Click me</button>\n' },
    { label: "CSS", lang: "css", code: ".card { border: 2px solid #60a5fa; border-radius: 12px; padding: 16px; }\n.btn { background: #60a5fa; color: white; border: 0; padding: 8px 14px; border-radius: 8px; }\n" },
  ],
  shell: [
    { label: "bash", lang: "bash", code: 'echo "Hello from $(uname -s)"\nnode --version\njava -version 2>&1 | head -1\ndocker --version\n' },
    { label: "Dockerfile", lang: "dockerfile", code: 'FROM alpine:3.20\nRUN echo "built by LearnHub" > /msg.txt\nCMD ["cat", "/msg.txt"]\n' },
    { label: "PowerShell", lang: "powershell", code: POWERSHELL },
    { label: "Gradle", lang: "gradle-kts", code: GRADLE },
    { label: "Kubernetes YAML", lang: "yaml", code: "apiVersion: v1\nkind: ConfigMap\nmetadata:\n  name: sandbox-demo\ndata:\n  greeting: hello\n" },
  ],
};

export default async function PlaygroundPage({ params }: { params: Promise<{ runtime: string }> }) {
  const { runtime } = await params;
  if (!ALL_RUNTIMES.includes(runtime as RuntimeId)) notFound();
  const rt = runtime as RuntimeId;
  return (
    <main className="container">
      <div className="crumbs">
        <Link href="/">Home</Link> / <span>Sandbox</span>
      </div>
      <h1>Sandbox</h1>
      <p className="lede">
        Write and run anything: every language, database and tool the tracks use. Edits are saved in this browser; state persists between
        runs until you press Reset.
      </p>
      <nav className="runtime-tabs">
        {ALL_RUNTIMES.map((r) => (
          <Link key={r} href={`/playground/${r}`} className={r === rt ? "active" : ""}>
            {RUNTIME_LABELS[r]}
          </Link>
        ))}
      </nav>
      <Playground runtime={rt} variants={VARIANTS[rt]} />
    </main>
  );
}
