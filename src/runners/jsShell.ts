/**
 * Split a JavaScript "shell script" into top-level statements so each one can be
 * evaluated and echoed like mongosh / a REPL does. Handles strings, template
 * literals, comments and bracket nesting; splits on `;` and on newlines at depth 0.
 */
export function splitStatements(src: string): string[] {
  const out: string[] = [];
  let cur = "";
  let depth = 0;
  let quote: string | null = null;
  const flush = () => {
    const t = cur.trim();
    if (t) out.push(t);
    cur = "";
  };
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    const n = src[i + 1];
    if (quote) {
      cur += c;
      if (c === "\\") {
        cur += n ?? "";
        i++;
      } else if (c === quote) quote = null;
      continue;
    }
    if (c === "/" && n === "/") {
      const end = src.indexOf("\n", i);
      i = end === -1 ? src.length : end - 1;
      continue;
    }
    if (c === "/" && n === "*") {
      const end = src.indexOf("*/", i + 2);
      i = end === -1 ? src.length : end + 1;
      continue;
    }
    if (c === '"' || c === "'" || c === "`") {
      quote = c;
      cur += c;
      continue;
    }
    if (c === "(" || c === "[" || c === "{") depth++;
    if (c === ")" || c === "]" || c === "}") depth--;
    if (depth === 0 && c === ";") {
      flush();
      continue;
    }
    if (depth === 0 && c === "\n") {
      // Keep chained method calls on the next line together: `.sort(...)`
      const rest = src.slice(i + 1).trimStart();
      if (rest.startsWith(".")) {
        cur += c;
        continue;
      }
      // Keep `} else {`, `catch`, `finally` with the preceding statement.
      if (/^(else|catch|finally)\b/.test(rest)) {
        cur += c;
        continue;
      }
      flush();
      continue;
    }
    cur += c;
  }
  flush();
  return out;
}

/** True when a statement is a declaration/control flow and must not be wrapped as an expression. */
export function isDeclaration(stmt: string): boolean {
  return /^(const|let|var|function|class|if|for|while|do|switch|try|return|throw|import|export|async\s+function)\b/.test(
    stmt
  );
}
