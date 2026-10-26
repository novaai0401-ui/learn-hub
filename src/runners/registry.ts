import type { Runner, RuntimeId } from "@/lib/types";

const cache = new Map<RuntimeId, Promise<Runner>>();

/** Lazily import a runner so heavy wasm bundles load only when needed. */
export function getRunner(id: RuntimeId): Promise<Runner> {
  let p = cache.get(id);
  if (!p) {
    p = load(id);
    cache.set(id, p);
  }
  return p;
}

async function load(id: RuntimeId): Promise<Runner> {
  switch (id) {
    case "python":
      return (await import("./python")).pythonRunner;
    case "javascript":
      return (await import("./javascript")).javascriptRunner;
    case "typescript":
      return (await import("./javascript")).typescriptRunner;
    case "java":
      return (await import("./java")).javaRunner;
    case "sqlite":
      return (await import("./sqlite")).sqliteRunner;
    case "mysql":
      return (await import("./sqlite")).mysqlRunner;
    case "postgres":
      return (await import("./postgres")).postgresRunner;
    case "mongo":
      return (await import("./mongo")).mongoRunner;
    case "redis":
      return (await import("./redis")).redisRunner;
  }
}

export const RUNTIME_LABELS: Record<RuntimeId, string> = {
  python: "Python",
  javascript: "JavaScript",
  typescript: "TypeScript",
  java: "Java",
  sqlite: "SQLite",
  mysql: "MySQL (SQLite engine)",
  postgres: "PostgreSQL",
  mongo: "MongoDB",
  redis: "Redis",
};

export const ALL_RUNTIMES: RuntimeId[] = [
  "python",
  "javascript",
  "typescript",
  "java",
  "sqlite",
  "mysql",
  "postgres",
  "mongo",
  "redis",
];

/** Map a fence language to the runtime that executes it. */
export function runtimeForLang(lang: string, fallback: RuntimeId): RuntimeId {
  switch (lang) {
    case "py":
    case "python":
      return "python";
    case "js":
    case "javascript":
      return "javascript";
    case "ts":
    case "typescript":
      return "typescript";
    case "java":
      return "java";
    case "sql":
      return fallback === "postgres" || fallback === "mysql" || fallback === "sqlite" ? fallback : "sqlite";
    case "mongo":
    case "mongodb":
      return "mongo";
    case "redis":
      return "redis";
    default:
      return fallback;
  }
}
