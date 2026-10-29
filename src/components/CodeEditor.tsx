"use client";
// The full CodeMirror editor. Loaded on demand (React.lazy in CodeCell) the first time someone edits a cell,
// so reading a lesson never downloads or parses it.
import CodeMirror from "@uiw/react-codemirror";
import { oneDark } from "@codemirror/theme-one-dark";
import { python } from "@codemirror/lang-python";
import { javascript } from "@codemirror/lang-javascript";
import { java } from "@codemirror/lang-java";
import { sql, PostgreSQL, MySQL, SQLite } from "@codemirror/lang-sql";
import type { Extension } from "@codemirror/state";
import { useMemo } from "react";
import type { RuntimeId } from "@/lib/types";

function langExtension(lang: string, runtime: RuntimeId): Extension[] {
  switch (runtime) {
    case "python":
      return [python()];
    case "javascript":
      return [javascript()];
    case "typescript":
      return [javascript({ typescript: true })];
    case "java":
      return [java()];
    case "sqlite":
      return [sql({ dialect: SQLite })];
    case "mysql":
      return [sql({ dialect: MySQL })];
    case "postgres":
      return [sql({ dialect: PostgreSQL })];
    case "mongo":
      return [javascript()];
    case "redis":
      return [];
    case "preview":
      return lang === "html" || lang === "css" ? [] : [javascript({ jsx: true, typescript: true })];
    case "shell":
      return [];
    default:
      return lang ? [javascript()] : [];
  }
}

export default function CodeEditor({
  value,
  onChange,
  lang,
  runtime,
  autoFocus,
}: {
  value: string;
  onChange: (v: string) => void;
  lang: string;
  runtime: RuntimeId;
  autoFocus?: boolean;
}) {
  const extensions = useMemo(() => langExtension(lang, runtime), [lang, runtime]);
  return (
    <CodeMirror
      value={value}
      onChange={onChange}
      theme={oneDark}
      extensions={extensions}
      autoFocus={autoFocus}
      basicSetup={{ lineNumbers: true, foldGutter: false, highlightActiveLine: true, autocompletion: true }}
      minHeight="80px"
    />
  );
}
