import "server-only";
import hljs from "highlight.js";

// Lesson fence names that highlight.js knows by another name.
const ALIASES: Record<string, string> = {
  mongo: "javascript",
  mongodb: "javascript",
  redis: "plaintext",
  ps1: "powershell",
  pwsh: "powershell",
  "gradle-kts": "kotlin",
  proto: "protobuf",
  sh: "bash",
  shell: "bash",
  text: "plaintext",
};

/**
 * Syntax-highlights code at build time, so pages arrive already coloured and the phone never loads
 * highlight.js. Returns HTML that is safe to inject: highlight.js escapes the source text.
 */
export function highlightCode(code: string, lang: string): string {
  const name = ALIASES[lang] ?? lang;
  if (name && name !== "plaintext" && hljs.getLanguage(name)) {
    return hljs.highlight(code, { language: name, ignoreIllegals: true }).value;
  }
  return code.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}
