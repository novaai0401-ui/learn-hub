import Link from "next/link";

export default function About() {
  return (
    <main className="container prose-lh about">
      <h1>How LearnHub works</h1>
      <p>
        LearnHub is a single environment for learning programming languages and databases. Every lesson is a Markdown file
        in the <code>content/</code> folder, so the repository is the complete source of truth: text, runnable examples,
        exercises, expected results and reference solutions live side by side and ship together.
      </p>

      <h2>Where code runs</h2>
      <table>
        <thead>
          <tr>
            <th>Track</th>
            <th>Engine</th>
            <th>Where</th>
          </tr>
        </thead>
        <tbody>
          <tr><td>Python</td><td>Pyodide (CPython → WebAssembly)</td><td>Browser</td></tr>
          <tr><td>JavaScript</td><td>Web Worker sandbox</td><td>Browser</td></tr>
          <tr><td>TypeScript</td><td>Sucrase transpile + Web Worker</td><td>Browser</td></tr>
          <tr><td>Java</td><td>Local JDK (javac + java) on the hosting machine, or a self-hosted Piston via <code>PISTON_URL</code></td><td>Server side via <code>/api/execute</code></td></tr>
          <tr><td>Spring Boot / Hibernate &amp; JPA / JSP</td><td>Plain-Java snippets via the same JDK; full apps in the local <code>workbench/spring-lab</code> Maven project (JDK 17 + Maven)</td><td>Remote + your machine</td></tr>
          <tr><td>SQLite</td><td>sql.js (SQLite → WebAssembly)</td><td>Browser</td></tr>
          <tr><td>MySQL</td><td>SQLite engine with dialect notes</td><td>Browser</td></tr>
          <tr><td>PostgreSQL</td><td>PGlite (real Postgres → WebAssembly)</td><td>Browser</td></tr>
          <tr><td>MongoDB</td><td>In-memory emulator powered by mingo</td><td>Browser</td></tr>
          <tr><td>Redis</td><td>In-memory command emulator</td><td>Browser</td></tr>
        </tbody>
      </table>
      <p>
        Java needs a JDK 21+ on the machine that runs <code>npm run dev</code> (set <code>JAVA_HOME</code> if it is not on PATH).
        For a shared deployment, run a self-hosted Piston (<code>docker run -p 2000:2000 ghcr.io/engineer-man/piston</code>)
        and set <code>PISTON_URL=http://localhost:2000/api/v2</code>. The public Piston API is whitelist-only since Feb 2026.
      </p>

      <h2>Authoring a lesson</h2>
      <p>Create <code>content/&lt;track&gt;/&lt;NN-module&gt;/&lt;NN-lesson&gt;.md</code> with front matter and tagged fences:</p>
      <pre>
        <code>{`---
title: Lists
description: Ordered, mutable sequences.
minutes: 12
objectives:
  - Create and index lists
  - Use slicing
---

Plain Markdown explains the concept.

\`\`\`python run
nums = [3, 1, 2]
print(sorted(nums))
\`\`\`

\`\`\`python exercise id=rev
# Print the list reversed
nums = [1, 2, 3]
\`\`\`

\`\`\`text expect id=rev
[3, 2, 1]
\`\`\`

\`\`\`python solution id=rev
nums = [1, 2, 3]
print(nums[::-1])
\`\`\``}</code>
      </pre>
      <ul>
        <li><code>run</code> — editable, runnable example.</li>
        <li><code>exercise id=X</code> — checked against the <code>expect id=X</code> block (whitespace-normalized).</li>
        <li><code>solution id=X</code> — hidden until the learner reveals it.</li>
        <li><code>setup</code> — runs before every cell in the lesson (seed tables, fixtures). Hidden from the page.</li>
        <li>No flag — static, read-only snippet.</li>
      </ul>
      <p>
        Progress and drafts are stored in your browser&apos;s localStorage. <Link href="/">Back to tracks</Link>.
      </p>
    </main>
  );
}
