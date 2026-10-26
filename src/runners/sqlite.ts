import { buildResult } from "@/lib/normalize";
import type { ResultTable, Runner } from "@/lib/types";
import type { Database, SqlJsStatic } from "sql.js";


let SQL: SqlJsStatic | null = null;
let loading: Promise<void> | null = null;

async function init(onStatus?: (m: string) => void) {
  if (SQL) return;
  if (!loading) {
    loading = (async () => {
      onStatus?.("Loading SQLite engine (sql.js, ~1 MB)…");
      const initSqlJs = (await import("sql.js")).default;
      SQL = await initSqlJs(typeof window === "undefined" ? {} : { locateFile: () => "/sql-wasm.wasm" });
      onStatus?.("SQLite ready");
    })().catch((e) => {
      loading = null;
      throw e;
    });
  }
  await loading;
}

/** Split SQL on semicolons outside quotes/comments so each statement gets its own result. */
export function splitSql(sql: string): string[] {
  const out: string[] = [];
  let cur = "";
  let quote: string | null = null;
  for (let i = 0; i < sql.length; i++) {
    const c = sql[i];
    const next = sql[i + 1];
    if (quote) {
      cur += c;
      if (c === quote) quote = null;
      continue;
    }
    if (c === "-" && next === "-") {
      const end = sql.indexOf("\n", i);
      i = end === -1 ? sql.length : end;
      cur += "\n";
      continue;
    }
    if (c === "/" && next === "*") {
      const end = sql.indexOf("*/", i + 2);
      i = end === -1 ? sql.length : end + 1;
      continue;
    }
    // PostgreSQL dollar-quoted bodies ($$ ... $$ or $tag$ ... $tag$) may contain semicolons.
    if (c === "$") {
      const tag = /^\$[A-Za-z_]*\$/.exec(sql.slice(i))?.[0];
      if (tag) {
        const end = sql.indexOf(tag, i + tag.length);
        const stop = end === -1 ? sql.length : end + tag.length;
        cur += sql.slice(i, stop);
        i = stop - 1;
        continue;
      }
    }
    if (c === "'" || c === '"' || c === "`") quote = c;
    if (c === ";") {
      if (cur.trim()) out.push(cur.trim());
      cur = "";
      continue;
    }
    cur += c;
  }
  if (cur.trim()) out.push(cur.trim());
  return out;
}

function makeRunner(id: "sqlite" | "mysql", label: string, note: string): Runner {
  let db: Database | null = null;
  let lastSetup: string | undefined;

  function fresh() {
    db?.close();
    db = new SQL!.Database();
  }

  return {
    id,
    label,
    note,
    init,
    async run(code, opts) {
      await init();
      // Re-seed whenever the lesson's setup script changes or there is no db yet.
      if (!db || (opts?.setup && opts.setup !== lastSetup)) {
        fresh();
        lastSetup = opts?.setup;
        if (opts?.setup) {
          try {
            db!.exec(opts.setup);
          } catch (e) {
            return buildResult({ stdout: "", stderr: `Setup failed: ${msg(e)}`, tables: [], durationMs: 0 });
          }
        }
      }
      const started = performance.now();
      const tables: ResultTable[] = [];
      const log: string[] = [];
      let stderr = "";
      for (const stmt of splitSql(code)) {
        try {
          const res = db!.exec(stmt);
          if (res.length === 0) {
            const changes = db!.getRowsModified();
            const verb = /^\s*(insert|update|delete|replace)/i.test(stmt);
            log.push(verb ? `OK, ${changes} row${changes === 1 ? "" : "s"} affected` : "OK");
          } else {
            for (const r of res) tables.push({ columns: r.columns, rows: r.values as unknown[][] });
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
      fresh();
      lastSetup = undefined;
    },
  };
}

function msg(e: unknown) {
  return e instanceof Error ? e.message : String(e);
}

export const sqliteRunner = makeRunner(
  "sqlite",
  "SQLite 3",
  "Runs in your browser via sql.js (SQLite compiled to WebAssembly). Each lesson seeds its own tables; use Reset to start over."
);

export const mysqlRunner = makeRunner(
  "mysql",
  "MySQL (SQLite engine)",
  "No MySQL server can run in a browser, so this track executes on SQLite and calls out MySQL-only syntax in the text. Standard SQL behaves the same."
);
