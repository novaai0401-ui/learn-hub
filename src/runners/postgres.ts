import { buildResult } from "@/lib/normalize";
import type { ResultTable, Runner } from "@/lib/types";
import { splitSql } from "./sqlite";
import type { PGlite } from "@electric-sql/pglite";

let db: PGlite | null = null;
let loading: Promise<void> | null = null;
let lastSetup: string | undefined;

async function create(onStatus?: (m: string) => void) {
  onStatus?.("Downloading PostgreSQL engine (PGlite, ~10 MB, cached after first load)…");
  const { PGlite } = await import("@electric-sql/pglite");
  db = await PGlite.create();
  onStatus?.("PostgreSQL ready");
}

async function init(onStatus?: (m: string) => void) {
  if (db) return;
  if (!loading) {
    loading = create(onStatus).catch((e) => {
      loading = null;
      throw e;
    });
  }
  await loading;
}

async function fresh() {
  if (!db) return;
  // Dropping and recreating the public schema is far faster than rebooting wasm Postgres,
  // but session and cluster-level state must be cleared too so lessons don't leak into each other.
  for (const stmt of ["ROLLBACK", "RESET ROLE", "RESET SESSION AUTHORIZATION", "DISCARD ALL"]) {
    await db.exec(stmt).catch(() => {});
  }
  const pubs = await db.query<{ pubname: string }>("SELECT pubname FROM pg_publication");
  for (const { pubname } of pubs.rows) await db.exec(`DROP PUBLICATION IF EXISTS "${pubname}"`);
  const schemas = await db.query<{ nspname: string }>(
    "SELECT nspname FROM pg_namespace WHERE nspname NOT IN ('public', 'information_schema') AND nspname NOT LIKE 'pg\\_%'",
  );
  for (const { nspname } of schemas.rows) await db.exec(`DROP SCHEMA IF EXISTS "${nspname}" CASCADE`);
  await db.exec("DROP SCHEMA public CASCADE; CREATE SCHEMA public; GRANT ALL ON SCHEMA public TO PUBLIC;");
  const roles = await db.query<{ rolname: string }>(
    "SELECT rolname FROM pg_roles WHERE rolname NOT LIKE 'pg\\_%' AND rolname <> current_user",
  );
  for (const { rolname } of roles.rows) {
    await db.exec(`DROP OWNED BY "${rolname}" CASCADE; DROP ROLE IF EXISTS "${rolname}"`).catch(() => {});
  }
}

function msg(e: unknown) {
  return e instanceof Error ? e.message : String(e);
}

export const postgresRunner: Runner = {
  id: "postgres",
  label: "PostgreSQL 17",
  note: "A real PostgreSQL server compiled to WebAssembly (PGlite) running inside your browser tab. Nothing leaves your machine.",
  init,
  async run(code, opts) {
    await init();
    if (opts?.setup && opts.setup !== lastSetup) {
      await fresh();
      lastSetup = opts.setup;
      try {
        await db!.exec(opts.setup);
      } catch (e) {
        return buildResult({ stdout: "", stderr: `Setup failed: ${msg(e)}`, tables: [], durationMs: 0 });
      }
    }
    const started = performance.now();
    const tables: ResultTable[] = [];
    const log: string[] = [];
    let stderr = "";
    for (const stmt of splitSql(code)) {
      try {
        const res = await db!.query(stmt);
        if (res.fields.length > 0) {
          const columns = res.fields.map((f) => f.name);
          tables.push({ columns, rows: res.rows.map((r) => columns.map((c) => (r as Record<string, unknown>)[c])) });
        } else {
          const n = res.affectedRows ?? 0;
          const verb = /^\s*(insert|update|delete)/i.test(stmt);
          log.push(verb ? `OK, ${n} row${n === 1 ? "" : "s"} affected` : "OK");
        }
      } catch (e) {
        stderr += `Error in statement: ${stmt.split("\n")[0].slice(0, 60)}…\n${msg(e)}\n`;
        break;
      }
    }
    return buildResult({ stdout: log.join("\n"), stderr: stderr.trim(), tables, durationMs: performance.now() - started });
  },
  async reset() {
    await init();
    await fresh();
    lastSetup = undefined;
  },
};
