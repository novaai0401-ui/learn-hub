import Link from "next/link";
import { notFound } from "next/navigation";
import type { RuntimeId } from "@/lib/types";
import { ALL_RUNTIMES, RUNTIME_LABELS } from "@/runners/registry";
import Playground from "@/components/Playground";

export function generateStaticParams() {
  return ALL_RUNTIMES.map((runtime) => ({ runtime }));
}

const STARTERS: Record<RuntimeId, string> = {
  python: 'print("Hello from Python")\n',
  javascript: 'console.log("Hello from JavaScript");\n',
  typescript: 'const greet = (name: string): string => `Hello, ${name}`;\nconsole.log(greet("TypeScript"));\n',
  java: 'public class Main {\n    public static void main(String[] args) {\n        System.out.println("Hello from Java");\n    }\n}\n',
  sqlite: "CREATE TABLE t (id INTEGER PRIMARY KEY, name TEXT);\nINSERT INTO t (name) VALUES ('alpha'), ('beta');\nSELECT * FROM t;\n",
  mysql: "CREATE TABLE t (id INTEGER PRIMARY KEY, name TEXT);\nINSERT INTO t (name) VALUES ('alpha'), ('beta');\nSELECT * FROM t;\n",
  postgres: "CREATE TABLE t (id serial PRIMARY KEY, name text);\nINSERT INTO t (name) VALUES ('alpha'), ('beta');\nSELECT * FROM t;\n",
  mongo: 'db.users.insertMany([{ name: "Ada", age: 36 }, { name: "Linus", age: 54 }]);\ndb.users.find({ age: { $gt: 40 } });\n',
  redis: "SET greeting hello\nGET greeting\nINCR visits\nINCR visits\n",
};

export default async function PlaygroundPage({ params }: { params: Promise<{ runtime: string }> }) {
  const { runtime } = await params;
  if (!ALL_RUNTIMES.includes(runtime as RuntimeId)) notFound();
  const rt = runtime as RuntimeId;
  return (
    <main className="container">
      <div className="crumbs">
        <Link href="/">Home</Link> / <span>Playground</span>
      </div>
      <h1>Playground</h1>
      <p className="lede">A free scratchpad for every runtime. State persists between runs until you press Reset.</p>
      <nav className="runtime-tabs">
        {ALL_RUNTIMES.map((r) => (
          <Link key={r} href={`/playground/${r}`} className={r === rt ? "active" : ""}>
            {RUNTIME_LABELS[r]}
          </Link>
        ))}
      </nav>
      <Playground runtime={rt} starter={STARTERS[rt]} />
    </main>
  );
}
